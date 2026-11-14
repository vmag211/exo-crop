"""Pipeline orchestrator. Standard library only.

    python -m pipeline.build [--fields union-corn rowan-soy ...] [--steps fetch,analyze,score,model,export]
                             [--skip-missing-credentials] [--list]

Steps:
    fetch    run fetch(field) of every pipeline/sources/*.py module (results cached under .cache/pipeline/)
    analyze  pipeline.analysis.findings.build_findings  -> findings (F2)
    score    pipeline.rotation.scoring.build_strategies -> strategies (F4)
    model    pipeline.model.planting.build_planting     -> planting (F5)
    export   write data/fields/<id>.json and data/fields/index.json

Steps not run keep the values from the previous build (.cache/pipeline/_build/<id>.json, else the existing
data/fields/<id>.json), so you can re-run one step at a time. When fetch is not run, source results are read
from the cache, so the whole build works offline after one fetch.

Downstream entry points are called with keyword arguments chosen by parameter name from this context:
    field (config.Field), sources (dict[source_name, result]), data (alias of sources),
    findings (list), strategies (list), crop_history (list[{year, crop}]), rotation ({label, sequence}),
    record (the field record built so far),
    series (dict[source_name, TimeSeries]: the source results that have dates + vars),
    static (dict[source_name, dict]: the other source results, e.g. ssurgo, srtm, cdl, gaez; plus "market"
            when a source carries a {"market": {...}} override), soil (the ssurgo result or None),
    forecast (the openmeteo result, else data/forecast/<id>.json, else None)
The model step gets `series` remapped to {"rain", "sm", "met"} roles (see planting_series) because
pipeline.model.planting.build_planting picks its inputs by role.
so e.g. `def build_findings(field, sources)` and `def build_strategies(field, sources, findings)` both work.
"""

from __future__ import annotations

import argparse
import importlib
import inspect
import pkgutil
import sys
import traceback
from collections import Counter
from typing import Any, Callable

from pipeline import config
from pipeline.common import MissingCredential, has_env, log, read_cache, write_cache, write_data
from pipeline.config import DATA_DIR, END_DATE, FIELDS, START_DATE, Field, get_field

ALL_STEPS = ("fetch", "analyze", "score", "model", "export")

# (step, module, function, record key)
DOWNSTREAM = {
    "analyze": ("pipeline.analysis.findings", "build_findings", "findings"),
    "score": ("pipeline.rotation.scoring", "build_strategies", "strategies"),
    "model": ("pipeline.model.planting", "build_planting", "planting"),
}

CROP_LABELS = {
    "corn": "Corn", "soybean": "Soybean", "soybeans": "Soybean", "wheat": "Wheat",
    "winter wheat": "Wheat", "hay": "Hay", "pasture": "Pasture", "sorghum": "Sorghum",
    "maize": "Maize", "cotton": "Cotton", "fallow": "Fallow",
}


# ---------------------------------------------------------------- source discovery

def discover_sources() -> dict[str, Any]:
    """Import every pipeline/sources/*.py module that exposes fetch(). Import failures are reported, not fatal."""
    import pipeline.sources as pkg

    modules: dict[str, Any] = {}
    for info in sorted(pkgutil.iter_modules(pkg.__path__), key=lambda i: i.name):
        if info.name.startswith("_"):
            continue
        try:
            mod = importlib.import_module(f"pipeline.sources.{info.name}")
        except Exception as e:  # missing optional library, syntax error, ...
            log(f"[sources] SKIP {info.name}: import failed ({type(e).__name__}: {e})")
            continue
        if not callable(getattr(mod, "fetch", None)):
            log(f"[sources] SKIP {info.name}: no fetch() function")
            continue
        modules[info.name] = mod
    return modules


def missing_credentials(mod: Any) -> list[str]:
    needs = list(getattr(mod, "NEEDS_CREDENTIALS", []) or [])
    missing = [n for n in needs if not has_env(n)]
    # Earthdata accepts either username+password or a bearer token.
    if has_env("EARTHDATA_TOKEN"):
        missing = [n for n in missing if n not in ("EARTHDATA_USERNAME", "EARTHDATA_PASSWORD")]
    elif "EARTHDATA_TOKEN" in missing and has_env("EARTHDATA_USERNAME", "EARTHDATA_PASSWORD"):
        missing.remove("EARTHDATA_TOKEN")
    return missing


def applies_to(mod: Any, field: Field) -> bool:
    regions = getattr(mod, "REGIONS", None)
    return not regions or field.region in regions


# ---------------------------------------------------------------- helpers

def call_with_context(fn: Callable, ctx: dict[str, Any]) -> Any:
    """Call fn passing only the context entries its signature asks for (by name)."""
    sig = inspect.signature(fn)
    params = sig.parameters
    if any(p.kind is inspect.Parameter.VAR_KEYWORD for p in params.values()):
        return fn(**ctx)
    kwargs = {name: ctx[name] for name in params if name in ctx}
    return fn(**kwargs)


def load_downstream(module_name: str, func_name: str) -> Callable | None:
    try:
        mod = importlib.import_module(module_name)
    except ModuleNotFoundError as e:
        if e.name and (e.name == module_name or module_name.startswith(e.name + ".")):
            log(f"[build] {module_name} not written yet; skipping {func_name}")
        else:
            log(f"[build] {module_name} needs a missing library ({e.name}); skipping {func_name}")
        return None
    except Exception as e:
        log(f"[build] {module_name} failed to import ({type(e).__name__}: {e}); skipping {func_name}")
        return None
    fn = getattr(mod, func_name, None)
    if not callable(fn):
        log(f"[build] {module_name}.{func_name} not found; skipping")
        return None
    return fn


def find_crop_history(sources: dict[str, Any]) -> list[dict] | None:
    """Look for a crop history in any source result: a list of {year, crop} under cropHistory/crop_history/history."""
    for result in sources.values():
        if not isinstance(result, dict):
            continue
        for key in ("cropHistory", "crop_history", "history"):
            hist = result.get(key)
            if isinstance(hist, list) and hist and all(isinstance(h, dict) and "year" in h and "crop" in h for h in hist):
                return sorted(({"year": int(h["year"]), "crop": str(h["crop"])} for h in hist), key=lambda h: h["year"])
    return None


def find_rotation(sources: dict[str, Any]) -> dict | None:
    for result in sources.values():
        if isinstance(result, dict) and isinstance(result.get("rotation"), dict):
            rot = result["rotation"]
            if "label" in rot and "sequence" in rot:
                return {"label": rot["label"], "sequence": list(rot["sequence"])}
    return None


def detect_rotation(history: list[dict], field: Field) -> dict:
    """Fallback rotation detector: the shortest repeating cycle (1-4 years) that best explains the last 8 years."""
    if not history:
        crop = "maize" if field.region == "honduras" else "unknown"
        return {"label": CROP_LABELS.get(crop, crop.title()), "sequence": [crop]}
    crops = [h["crop"].lower() for h in history][-8:]
    best: tuple[float, list[str]] = (-1.0, [crops[-1]])
    for period in range(1, min(4, len(crops)) + 1):
        cycle = crops[-period:]
        # Align the cycle to the end of the history and score agreement.
        hits = sum(1 for i, c in enumerate(reversed(crops)) if c == cycle[::-1][i % period])
        score = hits / len(crops) - 0.03 * period  # prefer shorter cycles on ties
        if score > best[0]:
            best = (score, cycle)
    seq = best[1]
    if len(set(seq)) == 1:
        seq = [seq[0]]
    else:
        # Start the cycle at the most common "lead" crop (corn if present) for a stable label.
        lead = "corn" if "corn" in seq else Counter(seq).most_common(1)[0][0]
        i = seq.index(lead)
        seq = seq[i:] + seq[:i]
    label = " → ".join(CROP_LABELS.get(c, c.title()) for c in seq)
    if len(seq) == 1:
        label = f"Continuous {label.lower()}" if field.region != "honduras" else label
    return {"label": label, "sequence": seq}


FORECAST_SOURCES = ("openmeteo",)


def is_timeseries(obj: Any) -> bool:
    return isinstance(obj, dict) and isinstance(obj.get("dates"), list) and isinstance(obj.get("vars"), dict)


def split_sources(sources: dict[str, Any]) -> tuple[dict[str, dict], dict[str, dict]]:
    """Source results -> (series, static). Forecast sources are left out of both."""
    series: dict[str, dict] = {}
    static: dict[str, dict] = {}
    for name, result in sources.items():
        if name in FORECAST_SOURCES or not isinstance(result, dict):
            continue
        if is_timeseries(result):
            series[name] = result
        else:
            static[name] = result
            if isinstance(result.get("market"), dict):
                static.setdefault("market", result["market"])
    return series, static


def load_forecast(field: Field, sources: dict[str, Any]) -> dict | None:
    for name in FORECAST_SOURCES:
        if is_timeseries(sources.get(name)):
            return sources[name]
    path = DATA_DIR / "forecast" / f"{field.id}.json"  # snapshot from `python -m pipeline.sources.openmeteo --snapshot`
    if path.exists():
        import json
        return json.loads(path.read_text(encoding="utf-8"))
    return None


def _has_var(ts: dict | None, names: tuple[str, ...]) -> bool:
    return bool(ts) and any(n in ts.get("vars", {}) for n in names)


def planting_series(series: dict[str, dict]) -> dict[str, dict]:
    """Role mapping for build_planting: rain (IMERG, else NLDAS/GLDAS, else POWER), root-zone soil moisture
    (SMAP, else NLDAS/GLDAS, else POWER GWETROOT) and met (POWER)."""
    power = series.get("power")
    ldas = series.get("ldas")
    out: dict[str, dict] = {}
    rain = series.get("imerg") or (ldas if _has_var(ldas, ("precip",)) else None) or power
    if rain:
        out["rain"] = rain
    sm = series.get("smap") or (ldas if _has_var(ldas, ("sm_rootzone",)) else None) or power
    if sm:
        out["sm"] = sm
    if power:
        out["met"] = power
    return out


def base_record(field: Field) -> dict:
    """Previous build for this field (build cache, then data file), else an empty record in the TS Field shape."""
    prev = read_cache("_build", field.id)
    if prev is None:
        path = DATA_DIR / "fields" / f"{field.id}.json"
        if path.exists():
            import json
            prev = json.loads(path.read_text(encoding="utf-8"))
    rec = {
        "id": field.id, "name": field.name, "county": field.county, "lat": field.lat, "lon": field.lon,
        "cropHistory": [], "rotation": {"label": "", "sequence": []},
        "findings": [], "strategies": [], "planting": None, "savedAnswers": [],
    }
    if isinstance(prev, dict):
        rec.update({k: v for k, v in prev.items() if k in rec or k == "acres"})
    # Identity always comes from config.
    rec.update({"id": field.id, "name": field.name, "county": field.county, "lat": field.lat, "lon": field.lon})
    return rec


def load_saved_answers(field: Field) -> list | None:
    """Optional offline answers (F7) from data/answers/<id>.json, written by the Ask workstream."""
    path = DATA_DIR / "answers" / f"{field.id}.json"
    if not path.exists():
        return None
    import json
    obj = json.loads(path.read_text(encoding="utf-8"))
    return obj.get("savedAnswers", obj) if isinstance(obj, dict) else obj


# ---------------------------------------------------------------- steps

def run_fetch(field: Field, modules: dict[str, Any], skip_missing: bool, start: str, end: str,
              problems: list[str]) -> dict[str, Any]:
    results: dict[str, Any] = {}
    for name, mod in modules.items():
        if not applies_to(mod, field):
            continue
        missing = missing_credentials(mod)
        if missing:
            msg = f"[fetch] {field.id}/{name}: missing credentials {', '.join(missing)}"
            if not skip_missing:
                problems.append(msg)
                log(msg + " (use --skip-missing-credentials to continue without it)")
            else:
                log(msg + "; skipped")
            cached = read_cache(name, field.id)
            if cached is not None:
                log(f"[fetch] {field.id}/{name}: using cached result instead")
                results[name] = cached
            continue
        log(f"[fetch] {field.id}/{name} ...")
        try:
            result = mod.fetch(field, start=start, end=end)
            write_cache(name, field.id, result)  # modules should do this too; harmless if repeated
            results[name] = result
        except MissingCredential as e:
            problems.append(f"[fetch] {field.id}/{name}: {e}")
            log(f"[fetch] {field.id}/{name}: {e}")
        except Exception as e:
            problems.append(f"[fetch] {field.id}/{name}: {type(e).__name__}: {e}")
            log(f"[fetch] {field.id}/{name} FAILED: {type(e).__name__}: {e}")
            log(traceback.format_exc(limit=3))
            cached = read_cache(name, field.id)
            if cached is not None:
                log(f"[fetch] {field.id}/{name}: using previous cached result")
                results[name] = cached
    return results


def load_cached_sources(field: Field, modules: dict[str, Any]) -> dict[str, Any]:
    results = {}
    for name, mod in modules.items():
        if applies_to(mod, field):
            cached = read_cache(name, field.id)
            if cached is not None:
                results[name] = cached
    return results


def build_field(field: Field, steps: set[str], modules: dict[str, Any], args: argparse.Namespace,
                problems: list[str]) -> dict:
    if "fetch" in steps:
        sources = run_fetch(field, modules, args.skip_missing_credentials, args.start, args.end, problems)
        # Fill gaps (sources that were skipped) from cache.
        for k, v in load_cached_sources(field, modules).items():
            sources.setdefault(k, v)
    else:
        sources = load_cached_sources(field, modules)
    log(f"[build] {field.id}: {len(sources)} source result(s): {', '.join(sorted(sources)) or 'none'}")

    rec = base_record(field)
    history = find_crop_history(sources)
    if history is not None:
        rec["cropHistory"] = history
    rotation = find_rotation(sources) or (
        detect_rotation(rec["cropHistory"], field) if (rec["cropHistory"] or not rec["rotation"]["sequence"]) else None
    )
    if rotation is not None:
        rec["rotation"] = rotation

    ctx: dict[str, Any] = {
        "field": field, "sources": sources, "data": sources, "crop_history": rec["cropHistory"],
        "rotation": rec["rotation"], "findings": rec["findings"], "strategies": rec["strategies"], "record": rec,
    }
    series, static = split_sources(sources)
    ctx.update({"series": series, "static": static, "soil": static.get("ssurgo"),
                "forecast": load_forecast(field, sources)})
    for step in ("analyze", "score", "model"):
        if step not in steps:
            continue
        module_name, func_name, key = DOWNSTREAM[step]
        fn = load_downstream(module_name, func_name)
        if fn is None:
            continue
        log(f"[{step}] {field.id}: {module_name}.{func_name}")
        step_ctx = dict(ctx, series=planting_series(series)) if step == "model" else ctx
        try:
            value = call_with_context(fn, step_ctx)
        except Exception as e:
            problems.append(f"[{step}] {field.id}: {type(e).__name__}: {e}")
            log(f"[{step}] {field.id} FAILED: {type(e).__name__}: {e}")
            log(traceback.format_exc(limit=5))
            continue
        rec[key] = value
        ctx[key] = value

    answers = load_saved_answers(field)
    if answers is not None:
        rec["savedAnswers"] = answers

    write_cache("_build", field.id, rec)
    return rec


def validate_record(rec: dict) -> list[str]:
    """Light checks against the frontend contract (docs/prd-frontend.md section 6)."""
    warn = []
    if len(rec.get("findings") or []) != 5:
        warn.append(f"findings: expected 5, got {len(rec.get('findings') or [])}")
    strategies = rec.get("strategies") or []
    if len(strategies) < 3:
        warn.append(f"strategies: expected 3+, got {len(strategies)}")
    if strategies and sum(1 for s in strategies if isinstance(s, dict) and s.get("isCurrent")) != 1:
        warn.append("strategies: expected exactly one with isCurrent=true")
    planting = rec.get("planting")
    if not planting:
        warn.append("planting: missing")
    elif isinstance(planting, dict) and len(planting.get("days") or []) != 14:
        warn.append(f"planting.days: expected 14, got {len(planting.get('days') or [])}")
    if not rec.get("cropHistory"):
        warn.append("cropHistory: empty")
    return warn


def export(records: list[dict]) -> None:
    import json

    for rec in records:
        path = write_data(f"fields/{rec['id']}.json", rec)
        log(f"[export] wrote {path.relative_to(config.REPO_ROOT)}")
    # Rebuild the index from every Charlotte-region field file on disk, so partial --fields runs keep the others.
    # The Honduras field has its own page (/honduras) and is not listed on Home.
    index = []
    for f in FIELDS:
        if f.region != "charlotte":
            continue
        path = DATA_DIR / "fields" / f"{f.id}.json"
        if not path.exists():
            continue
        rec = json.loads(path.read_text(encoding="utf-8"))
        index.append({
            "id": f.id, "name": f.name, "county": f.county, "lat": f.lat, "lon": f.lon,
            "rotationLabel": (rec.get("rotation") or {}).get("label", ""),
        })
    path = write_data("fields/index.json", index)
    log(f"[export] wrote {path.relative_to(config.REPO_ROOT)} ({len(index)} fields)")
    # F8 scenarios.json is rebuilt from the field files just written.
    write_scenarios = load_downstream("pipeline.rotation.scoring", "write_scenarios")
    if write_scenarios is not None:
        try:
            write_scenarios()
        except Exception as e:
            log(f"[export] scenarios.json FAILED: {type(e).__name__}: {e}")


# ---------------------------------------------------------------- CLI

def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(prog="python -m pipeline.build", description="Build Exo Crop data/ JSON.")
    p.add_argument("--fields", nargs="+", metavar="ID",
                   help=f"field ids (default: all). Choices: {', '.join(f.id for f in FIELDS)}")
    p.add_argument("--steps", default=",".join(ALL_STEPS),
                   help=f"comma-separated subset of {','.join(ALL_STEPS)} (default: all)")
    p.add_argument("--skip-missing-credentials", action="store_true",
                   help="skip sources whose credentials are not set instead of failing")
    p.add_argument("--start", default=START_DATE, help=f"start date (default {START_DATE})")
    p.add_argument("--end", default=END_DATE, help=f"end date (default {END_DATE})")
    p.add_argument("--list", action="store_true", help="list discovered sources and credential status, then exit")
    args = p.parse_args(argv)
    steps = [s.strip() for s in args.steps.split(",") if s.strip()]
    bad = [s for s in steps if s not in ALL_STEPS]
    if bad:
        p.error(f"unknown step(s): {', '.join(bad)}")
    args.steps = set(steps)
    ids: list[str] = []
    for item in args.fields or [f.id for f in FIELDS]:
        ids.extend(x for x in item.split(",") if x)
    try:
        args.field_objs = [get_field(i) for i in ids]
    except KeyError as e:
        p.error(str(e.args[0]))
    return args


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    modules = discover_sources()

    if args.list:
        for name, mod in modules.items():
            missing = missing_credentials(mod)
            regions = getattr(mod, "REGIONS", None) or ["all"]
            status = "ready" if not missing else f"missing {', '.join(missing)}"
            ds = (getattr(mod, "SOURCE", None) or {}).get("dataset", "")
            print(f"{name:<16} {status:<40} regions={','.join(regions):<20} {ds}")
        return 0

    problems: list[str] = []
    if "fetch" in args.steps and not args.skip_missing_credentials:
        blocked = {n: missing_credentials(m) for n, m in modules.items() if missing_credentials(m)}
        if blocked:
            for n, miss in blocked.items():
                log(f"[fetch] {n}: missing {', '.join(miss)}")
            log("Set those environment variables, or re-run with --skip-missing-credentials.")
            return 2

    records = [build_field(f, args.steps, modules, args, problems) for f in args.field_objs]

    if "export" in args.steps:
        export(records)

    print("\nSummary")
    for rec in records:
        warn = validate_record(rec)
        print(f"  {rec['id']:<14} rotation={rec['rotation'].get('label') or '?':<24} "
              f"findings={len(rec.get('findings') or [])} strategies={len(rec.get('strategies') or [])} "
              f"planting={'yes' if rec.get('planting') else 'no'}")
        for w in warn:
            print(f"      warn: {w}")
    if problems:
        print(f"\n{len(problems)} problem(s):")
        for msg in problems:
            print(f"  - {msg}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
