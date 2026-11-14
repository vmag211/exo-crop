"""F4 strategy scoring and F8 climate scenarios. Standard library only.

    build_strategies(field, rotation, findings, static=None, scenario=None, sources=None) -> list[Strategy]
    build_scenarios(fields_data, keys=SCENARIO_KEYS) -> data/scenarios.json structure

Contract: docs/prd-frontend.md section 6 (type Strategy, type Scenarios) and src/lib/types.ts.
Every Strategy has id, name, sequence, isCurrent, summary, scores (seven 0-100 numbers), why,
evidence [{text, source}], benefits, gaps, checkLocally. The current rotation is always included
(isCurrent true, id "current"). Overall fit is computed in the frontend (src/lib/ranking.ts).

METHOD (rule-based, transparent; every constant is named below so it can be cited and tuned)
1. Candidate rotations come from pipeline/rotation/catalog.py; crop traits from crop_facts.json
   (FAO water needs and rooting depths, SARE/NRCS cover-crop data, NC State Extension windows).
2. The field story (F2 findings from pipeline/analysis/findings.py) gives the field's numbers:
   bare months (MODIS NDVI), dry-spell frequency and heat days (IMERG, POWER), water trend
   (IMERG, SMAP, GRACE-FO), erosion level (SRTM slope, SSURGO K, heavy-rain days) and frost dates
   (POWER). Missing numbers fall back to regional defaults and are listed under "gaps".
3. Each rotation is laid out on a month-by-month calendar for one full cycle. From it we derive
   bare months, crop water need, residue, nitrogen fixed / needed, crop diversity and how the
   crops' heat, drought and frost tolerance match the field's climate.
   Bare months are anchored to what the satellite saw: alternative bare months =
   observed bare months x (modelled bare months of the alternative / modelled bare months of the
   current rotation).
4. Scores (0-100, higher is better for the farmer):
   water      less seasonal crop water need, drought-tolerant crops where dry spells are common,
              penalised when the scenario cuts the water supply (less rain, more evaporation).
   soil       residue / root biomass returned, months of living cover, perennial years.
   erosion    fewer bare months, especially Nov-Mar, scaled by the field's erosion level.
   nitrogen   legume N fixed + N scavenged minus the fertilizer N the crops need.
   pests      distinct crops and plant families, no repeats of the same crop, a perennial break,
              minus known pest interactions (vetch before soybean, corn residue before wheat, ...).
   climateFit crop heat / drought / frost tolerance against heat days, dry spells and frost dates.
   market     how easy the crops are to sell (crop_facts marketScore, or static["market"] from
              USDA NASS QuickStats NC prices), plus extra harvests per year, minus cover-crop costs.
5. Scenarios (F8) change the climate inputs only: heat days, dry-spell frequency and water supply
   (see apply_scenario). They are simple sensitivity rules, not a climate model.
"""

from __future__ import annotations

import math
import re
import statistics
import sys
from typing import Any

if __package__ in (None, ""):  # allow `python pipeline/rotation/scoring.py`
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from pipeline.rotation import catalog as C  # noqa: E402

try:  # the shared helper validates the provider enum
    from pipeline.common import source as _make_source  # noqa: E402
except Exception:  # pragma: no cover - keeps this module usable on its own
    def _make_source(dataset: str, provider: str, url: str, years: str | None = None,
                     resolution: str | None = None) -> dict:
        out = {"dataset": dataset, "provider": provider}
        if years:
            out["years"] = years
        if resolution:
            out["resolution"] = resolution
        out["url"] = url
        return out

SCORE_KEYS = ("water", "soil", "erosion", "nitrogen", "pests", "climateFit", "market")

# ---------------------------------------------------------------- scenarios (F8)

# All 9 F8 slider combinations (temperature +0/+1/+2 C x rainfall 0/-10/-20 %), as in data/scenarios.json.
SCENARIO_KEYS = tuple(f"t+{t}_r{r}" for t in (0, 1, 2) for r in ("+0", "-10", "-20"))
HEAT_DAYS_PCT_PER_C = 0.25      # heat days (Tmax >= 32 C) grow ~25% per +1 C, plus a flat addition:
HEAT_DAYS_ADD_PER_C = 8.0       # ... e.g. Charlotte 30 -> ~45 days at +1 C (sensitivity rule, not a model)
DRY_SPELL_PCT_PER_RAIN_PCT = 0.02   # each 1% less rain -> 2% more frequent 10+ day dry spells
DRY_SPELL_PCT_PER_C = 0.05          # each +1 C -> 5% more (faster drying)
ET_PCT_PER_C = 0.03                 # reference ET rises ~2-4% per +1 C (FAO-56 Penman-Monteith sensitivity)
FROST_FREE_DAYS_PER_C = 5.0         # longer frost-free season per +1 C

# ---------------------------------------------------------------- regional defaults (used only when F2 lacks a number)

DEFAULTS = {
    "charlotte": {"dryShare": 0.30, "heatDays": 30.0, "frostFreeDays": 205, "firstFallFrost": "10-30",
                  "firstFallFrostEarly": "10-18", "lastSpringFrost": "04-05", "erosion": "medium",
                  "rainMm": 1100.0},
    "honduras": {"dryShare": 0.45, "heatDays": 200.0, "frostFreeDays": 365, "firstFallFrost": None,
                 "firstFallFrostEarly": None, "lastSpringFrost": None, "erosion": "medium",
                 "rainMm": 1700.0},
}
GROWING_MONTHS = {"charlotte": range(4, 10), "honduras": range(5, 11)}
WINTER_MONTHS = (11, 12, 1, 2, 3)
DRY_REFERENCE = 0.30            # dry-spell share that counts as "normal pressure" (Charlotte-like)
HEAT_REFERENCE = 40.0           # heat days per year that count as "normal pressure"

TOL = {"low": 0.2, "medium": 0.5, "high": 0.85}
RESIDUE = {"low": 1.0, "medium": 2.0, "high": 3.0, "very-high": 4.0}
N_DEMAND = {"none": 0.0, "low": 0.25, "medium": 0.6, "high": 1.0}
EROSION_K = {"low": 3.5, "medium": 5.5, "high": 7.5}     # erosion points lost per bare month
COVER_COST = {"cereal-rye": 4.0, "crimson-clover": 2.0, "hairy-vetch": 5.0, "velvet-bean": 2.0}  # market points per year
MAX_EVIDENCE = 7                # evidence items per card (plus the CDL line on the current rotation)
COVER_WATER_BASE = 0.15        # share of a cover crop's water use counted against the rotation ...
COVER_WATER_PER_DRY = 0.15      # ... plus this much per unit of dry-spell pressure
LB_PER_KG_HA = 1 / 1.12
MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
               "October", "November", "December"]


# ---------------------------------------------------------------- small helpers

def _get(obj: Any, name: str, default: Any = None) -> Any:
    if isinstance(obj, dict):
        return obj.get(name, default)
    return getattr(obj, name, default)


def _region(field: Any) -> str:
    r = _get(field, "region") or "charlotte"
    return r if r in DEFAULTS else "charlotte"


def _num(v: Any) -> float | None:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if math.isfinite(f) else None


def _clamp(v: float, lo: float = 0.0, hi: float = 100.0) -> int:
    return int(round(max(lo, min(hi, v))))


def _mid(pair: Any) -> float:
    if isinstance(pair, (list, tuple)) and pair:
        return (float(pair[0]) + float(pair[-1])) / 2
    return float(pair or 0)


def _md_to_doy(md: str | None) -> int | None:
    if not md or not isinstance(md, str) or not re.match(r"^\d{2}-\d{2}$", md):
        return None
    m, d = (int(x) for x in md.split("-"))
    days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    return sum(days[: m - 1]) + min(d, days[m - 1])


def _fmt_md(md: str | None) -> str | None:
    doy = _md_to_doy(md)
    if doy is None:
        return None
    m, d = (int(x) for x in md.split("-"))  # type: ignore[union-attr]
    return f"{MONTH_LABELS[m - 1]} {d}"


def _month_span(months: list[int]) -> str:
    """[12, 1, 2, 3] -> 'December to March' (wraps the year); non-contiguous -> list."""
    ms = sorted(set(months))
    if not ms:
        return "no months"
    if len(ms) == 12:
        return "all year"
    # find a start such that the sequence is contiguous with wrap
    for start in ms:
        seq = [((start - 1 + i) % 12) + 1 for i in range(len(ms))]
        if sorted(seq) == ms:
            return MONTH_NAMES[seq[0] - 1] if len(seq) == 1 else f"{MONTH_NAMES[seq[0] - 1]} to {MONTH_NAMES[seq[-1] - 1]}"
    return ", ".join(MONTH_NAMES[m - 1] for m in ms)


def _mm(v: float, us: bool) -> str:
    return f"{v / 25.4:.0f} inches" if us else f"{v:.0f} mm"


def _n(v_kg_ha: float, us: bool) -> str:
    return f"{v_kg_ha * LB_PER_KG_HA:.0f} lb N per acre" if us else f"{v_kg_ha:.0f} kg N/ha"


def _ref_source(url: str) -> dict | None:
    """A crop_facts reference as a contract Source, or None when its publisher is outside the provider enum."""
    ref = C.load_facts()["references"].get(url)
    if not ref or not ref.get("provider"):
        return None
    return _make_source(ref["title"], ref["provider"], url)


def _crop_source(key: str, prefer: tuple[str, ...] = ("sare.org", "plants.sc.egov", "fao.org", "ams.usda")) -> dict | None:
    cites = C.crop(key).get("citations", [])
    for host in prefer:
        for url in cites:
            if host in url:
                s = _ref_source(url)
                if s:
                    return s
    for url in cites:
        s = _ref_source(url)
        if s:
            return s
    return None


FAO_WATER = "https://www.fao.org/4/s2022e/s2022e02.htm"
FAO_ROOTS = "https://www.fao.org/4/x0490e/x0490e0e.htm"
CDL_SOURCE = _make_source("USDA NASS Cropland Data Layer", "USDA", "https://nassgeodata.gmu.edu/CropScape/")


# ---------------------------------------------------------------- field metrics from F2 findings

def _finding(findings: list[dict] | None, fid: str) -> dict | None:
    for f in findings or []:
        if isinstance(f, dict) and f.get("id") == fid:
            return f
    return None


def _first_source(f: dict | None) -> dict | None:
    srcs = (f or {}).get("sources") or []
    for s in srcs:
        if isinstance(s, dict) and s.get("dataset") and s.get("provider") and s.get("url"):
            return s
    return None


def _series(data: dict, key: str) -> dict | None:
    for s in (data or {}).get("series") or []:
        if isinstance(s, dict) and s.get("key") == key:
            return s
    return None


def field_metrics(field: Any, findings: list[dict] | None, static: dict | None = None) -> dict:
    """Numbers the scores need, read from the five F2 findings (exact shapes of
    pipeline/analysis/findings.py). Every value records whether it came from data or a default."""
    region = _region(field)
    d = DEFAULTS[region]
    m: dict[str, Any] = {"region": region, "us": region != "honduras", "defaults": [], "sources": {}}

    # bare months (MODIS/VIIRS NDVI)
    f = _finding(findings, "bare-months")
    data = (f or {}).get("chart", {}).get("data") or {}
    months = data.get("months") or []
    known = [x for x in months if isinstance(x, dict) and x.get("state") in ("bare", "cover")]
    if known:
        m["bareMonths"] = sorted(int(x) for x in (data.get("bareMonths") or []))
        m["bareYears"] = data.get("years")
        m["sources"]["bare"] = _first_source(f)
    else:
        m["bareMonths"] = None
        m["defaults"].append("bare months (no NDVI record): we used the crop calendar instead")

    # risky seasons: dry spells (IMERG) and heat days (POWER)
    f = _finding(findings, "risky-seasons")
    data = (f or {}).get("chart", {}).get("data") or {}
    grow = list(GROWING_MONTHS[region])
    dry = _series(data, "drySpells")
    vals = [(_num(v) or 0) / 100 for i, v in enumerate((dry or {}).get("values") or []) if (i + 1) in grow and v is not None]
    if vals:
        m["dryShare"] = statistics.fmean(vals)
        hl = [int(x) for x in data.get("highlight") or [] if isinstance(x, (int, float))]
        hv = [(_num(dry["values"][x - 1]) or 0) / 100 for x in hl if 0 < x <= len(dry["values"]) and dry["values"][x - 1] is not None]
        m["dryPeakMonths"] = hl
        m["dryPeakShare"] = statistics.fmean(hv) if hv else max(vals)
        b = [_num(v) for i, v in enumerate(dry.get("before2010") or []) if (i + 1) in grow and v is not None]
        s = [_num(v) for i, v in enumerate(dry.get("since2010") or []) if (i + 1) in grow and v is not None]
        b = [x for x in b if x is not None]
        s = [x for x in s if x is not None]
        m["dryChange"] = (statistics.fmean(s) / statistics.fmean(b)) if b and s and statistics.fmean(b) > 0 else None
        m["sources"]["dry"] = _first_source(f)
    else:
        m["dryShare"], m["dryPeakMonths"], m["dryPeakShare"], m["dryChange"] = d["dryShare"], [], None, None
        m["defaults"].append("dry-spell frequency (no daily rain record): regional typical value used")
    heat = _series(data, "heatDays")
    hvals = [_num(v) for v in (heat or {}).get("values") or []]
    hvals = [v for v in hvals if v is not None]
    if hvals:
        m["heatDays"] = sum(hvals)
        m["sources"]["heat"] = next((s for s in (f or {}).get("sources") or [] if "POWER" in str(s.get("dataset", ""))),
                                    _first_source(f))
    else:
        m["heatDays"] = d["heatDays"]
        m["defaults"].append("heat days (no temperature record): regional typical value used")

    # water trend (IMERG rain, SMAP / NLDAS soil moisture, GRACE-FO)
    f = _finding(findings, "water-trend")
    data = (f or {}).get("chart", {}).get("data") or {}
    rain = _series(data, "rain")
    sm = _series(data, "rootZoneLong") or _series(data, "rootZone")
    pts = [_num(p.get("y")) for p in (rain or {}).get("points") or [] if isinstance(p, dict)]
    pts = [p for p in pts if p is not None]
    m["rainMm"] = statistics.fmean(pts) if pts else d["rainMm"]
    m["rainTrendPct"] = _num(((rain or {}).get("trend") or {}).get("pctPerDecade"))
    m["rainTrendDir"] = ((rain or {}).get("trend") or {}).get("direction")
    m["smTrendPct"] = _num(((sm or {}).get("trend") or {}).get("pctPerDecade"))
    m["smTrendDir"] = ((sm or {}).get("trend") or {}).get("direction")
    m["drying"] = (m["rainTrendDir"] == "down") or (m["smTrendDir"] == "down")
    if rain or sm:
        m["sources"]["water"] = _first_source(f)
    else:
        m["defaults"].append("water trend (no rain or soil-moisture record)")

    # erosion (SRTM slope, SSURGO K, heavy-rain days)
    f = _finding(findings, "erosion")
    data = (f or {}).get("chart", {}).get("data") or {}
    lvl = (f or {}).get("level") or data.get("level")
    m["erosionLevel"] = lvl if lvl in EROSION_K else d["erosion"]
    if lvl not in EROSION_K:
        m["defaults"].append("erosion level (no slope/soil data): medium assumed")
    reasons = {r.get("key"): r for r in data.get("reasons") or [] if isinstance(r, dict)}
    m["slopePct"] = _num((reasons.get("slope") or {}).get("value"))
    m["heavyRainDays"] = _num((reasons.get("heavyRain") or {}).get("value"))
    m["erosionIndex"] = _num(data.get("index"))
    m["sources"]["erosion"] = _first_source(f)
    for name in data.get("defaultsUsed") or []:
        m["defaults"].append(f"{name} in the erosion estimate (typical value)")

    # frost (POWER Tmin)
    f = _finding(findings, "frost")
    data = (f or {}).get("chart", {}).get("data") or {}
    ffd = _num(data.get("frostFreeDays"))
    if ffd is not None:
        m["frostFreeDays"] = ffd
        m["firstFallFrost"] = data.get("firstFallFrost")
        m["firstFallFrostEarly"] = data.get("firstFallFrostEarly") or data.get("firstFallFrost")
        m["lastSpringFrost"] = data.get("lastSpringFrost")
        m["sources"]["frost"] = _first_source(f)
    else:
        for k in ("frostFreeDays", "firstFallFrost", "firstFallFrostEarly", "lastSpringFrost"):
            m[k] = d[k]
        if region != "honduras":
            m["defaults"].append("frost dates (no temperature record): regional typical dates used")
    m["frostLevel"] = (f or {}).get("level") or ("low" if (m["frostFreeDays"] or 0) >= 300 else "medium")

    # optional market override, e.g. {"market": {"corn": 70, "sorghum": 50}} from USDA NASS QuickStats prices
    mk = _get(static or {}, "market") if isinstance(static, dict) else None
    m["market"] = {k: float(v) for k, v in (mk or {}).items() if _num(v) is not None}
    return m


def apply_scenario(metrics: dict, scenario: Any) -> dict:
    """Shift the climate inputs for a scenario {"tempDelta": +C, "rainPct": %} or a key "t+2_r-10"."""
    dt, rp = parse_scenario(scenario)
    out = dict(metrics)
    out["tempDelta"], out["rainPct"] = dt, rp
    out["heatDays"] = min(365.0, metrics["heatDays"] * (1 + HEAT_DAYS_PCT_PER_C * dt) + HEAT_DAYS_ADD_PER_C * dt)
    factor = (1 + DRY_SPELL_PCT_PER_RAIN_PCT * max(0.0, -rp)) * (1 + DRY_SPELL_PCT_PER_C * dt)
    out["dryShare"] = min(1.0, metrics["dryShare"] * factor)
    if metrics.get("dryPeakShare") is not None:
        out["dryPeakShare"] = min(1.0, metrics["dryPeakShare"] * factor)
    out["waterSupply"] = (1 + rp / 100) / (1 + ET_PCT_PER_C * dt)
    out["frostFreeDays"] = min(365.0, (metrics.get("frostFreeDays") or 365) + FROST_FREE_DAYS_PER_C * dt)
    return out


def parse_scenario(scenario: Any) -> tuple[float, float]:
    if scenario is None:
        return 0.0, 0.0
    if isinstance(scenario, str):
        mt = re.match(r"^t([+-]?\d+(?:\.\d+)?)_r([+-]?\d+(?:\.\d+)?)$", scenario.strip())
        if not mt:
            raise ValueError(f"Bad scenario key {scenario!r}; expected like 't+2_r-10'")
        return float(mt.group(1)), float(mt.group(2))
    if isinstance(scenario, dict):
        return float(scenario.get("tempDelta", 0) or 0), float(scenario.get("rainPct", 0) or 0)
    raise TypeError("scenario must be None, a key like 't+2_r-10' or {'tempDelta', 'rainPct'}")


# ---------------------------------------------------------------- rotation profile (calendar)

def _cover_months(key: str, region: str) -> list[int]:
    cm = C.crop(key).get("coverMonths") or {}
    return list(cm.get(region) or next(iter(cm.values()), []))


def profile(rot: dict, region: str) -> dict:
    """Per-year averages over one cycle of the rotation."""
    years = rot["years"]
    n = max(1, len(years))
    covered: set[int] = set()  # month index on a 12*n cyclic timeline
    entries: list[tuple[int, str]] = [(i, k) for i, yr in enumerate(years) for k in yr]
    for i, k in entries:
        months = _cover_months(k, region)
        wrapped = 0
        prev = None
        for mo in months:
            if prev is not None and mo < prev:
                wrapped = 1
            covered.add((i * 12 + (mo - 1) + 12 * wrapped) % (12 * n))
            prev = mo
    bare_idx = [t for t in range(12 * n) if t not in covered]
    bare_per_year = len(bare_idx) / n
    winter_bare = sum(1 for t in bare_idx if (t % 12) + 1 in WINTER_MONTHS) / n
    bare_month_set = sorted({(t % 12) + 1 for t in bare_idx if sum(1 for u in bare_idx if u % 12 == t % 12) * 2 >= n})

    crops = [C.crop(k) for _i, k in entries]
    cash = [(k, C.crop(k)) for _i, k in entries if C.crop(k)["kind"] in C.SUMMER_KINDS]
    covers = [(k, C.crop(k)) for _i, k in entries if C.crop(k)["kind"] == "cover"]
    perennial_years = sum(1 for yr in years if any(C.crop(k)["lifecycle"] == "perennial" for k in yr))

    cash_need = sum(_mid(c["waterNeedMm"]) for _k, c in cash) / n
    cover_need = sum(_mid(c["waterNeedMm"]) for _k, c in covers) / n
    residue = sum(RESIDUE.get(c["residue"], 1.0) + (1.5 if c["lifecycle"] == "perennial" else 0.0) for c in crops) / n
    n_fixed = sum(_mid(c.get("nitrogenFixedKgHa")) for c in crops) / n
    n_scav = sum(_mid(c.get("nitrogenScavengedKgHa")) for c in crops) / n
    n_demand = sum(N_DEMAND.get(c.get("nitrogenDemand", "none"), 0.0) for _k, c in cash) / n

    # tolerance averages over crops growing in the warm season, weighted by water need
    warm = [(k, c) for k, c in cash if not c["lifecycle"].startswith("winter")] + \
           [(k, c) for k, c in covers if not c["lifecycle"].startswith("winter")]
    w = [max(1.0, _mid(c["waterNeedMm"])) for _k, c in warm] or [1.0]
    heat_tol = sum(TOL[c["heatTolerance"]] * wi for (_k, c), wi in zip(warm, w)) / sum(w) if warm else 0.5
    drought_tol = sum(TOL[c["droughtTolerance"]] * wi for (_k, c), wi in zip(warm, w)) / sum(w) if warm else 0.5

    cash_keys = [k for k, _c in cash]
    families = {c["family"] for c in crops}
    distinct_cash = len(set(cash_keys))
    # longest run of the same cash crop in consecutive years (cyclic)
    yearly_main = [next((k for k in yr if C.crop(k)["kind"] in C.SUMMER_KINDS and not C.crop(k)["lifecycle"].startswith("winter")),
                        next((k for k in yr if C.crop(k)["kind"] in C.SUMMER_KINDS), None)) for yr in years]
    if len(set(yearly_main)) == 1:
        max_run = 3 if C.crop(yearly_main[0] or "corn")["lifecycle"] != "perennial" else 1
    else:
        max_run, run = 1, 1
        seq = yearly_main + yearly_main
        for a, b in zip(seq, seq[1:]):
            run = run + 1 if (a == b and C.crop(a or "corn")["lifecycle"] != "perennial") else 1
            max_run = max(max_run, min(run, len(yearly_main)))

    return {
        "years": n, "barePerYear": bare_per_year, "winterBarePerYear": winter_bare, "bareMonths": bare_month_set,
        "coveredPerYear": 12 - bare_per_year, "cashNeedMm": cash_need, "coverNeedMm": cover_need,
        "residue": residue, "nFixed": n_fixed, "nScavenged": n_scav, "nDemand": n_demand,
        "heatTol": heat_tol, "droughtTol": drought_tol, "distinctCash": distinct_cash,
        "families": len(families), "coverKeys": [k for k, _c in covers], "cashKeys": cash_keys,
        "perennialYears": perennial_years, "maxRun": max_run,
        "cashPerYear": len(cash) / n, "allKeys": [k for _i, k in entries],
    }


def _follows(rot: dict, first: str, then: str) -> bool:
    """True when crop `first` (planted in year i) is followed by `then` (the next cash crop)."""
    years = rot["years"]
    n = len(years)
    for i, yr in enumerate(years):
        if first in yr:
            nxt = years[(i + 1) % n]
            if then in nxt:
                return True
    return False


# ---------------------------------------------------------------- scores

def score_rotation(rot: dict, prof: dict, cur_prof: dict, m: dict) -> tuple[dict, dict]:
    """Seven 0-100 scores plus a dict of intermediate values used for the text."""
    region = m["region"]
    dry_pressure = min(2.0, (m["dryShare"] + (0.05 if m.get("drying") else 0.0)) / DRY_REFERENCE)
    heat_pressure = min(1.5, m["heatDays"] / HEAT_REFERENCE)
    supply = m.get("waterSupply", 1.0)

    # bare months anchored to the satellite record
    if m.get("bareMonths") is not None:
        obs = len(m["bareMonths"])
        bare = obs * (prof["barePerYear"] / cur_prof["barePerYear"]) if cur_prof["barePerYear"] > 0 else prof["barePerYear"]
        winter_share = (prof["winterBarePerYear"] / prof["barePerYear"]) if prof["barePerYear"] else 0.0
        winter_bare = bare * winter_share
    else:
        bare, winter_bare = prof["barePerYear"], prof["winterBarePerYear"]
    bare = max(0.0, min(12.0, bare))

    # water
    # Cover crops mostly use off-season rain the cash crop cannot; their use counts more when dry spells are common.
    need = prof["cashNeedMm"] + prof["coverNeedMm"] * (COVER_WATER_BASE + COVER_WATER_PER_DRY * dry_pressure)
    water = 100 - 0.1 * (need - 350)
    water += 25 * (prof["droughtTol"] - 0.5) * (0.5 + 0.5 * dry_pressure)
    water += min(6.0, 3.0 * len(prof["coverKeys"]) / prof["years"])  # infiltration / mulch under covers
    if supply < 1:
        water -= (1 / supply - 1) * need * 0.08

    # soil
    covered_frac = (12 - bare) / 12
    soil = 70 * (1 - math.exp(-prof["residue"] / 4)) + 30 * covered_frac + 25 * prof["perennialYears"] / prof["years"]

    # erosion
    k = EROSION_K[m["erosionLevel"]]
    erosion = 100 - k * bare - 2.5 * winter_bare + 5 * prof["perennialYears"] / prof["years"]

    # nitrogen
    nitrogen = 50 + 0.35 * prof["nFixed"] + 0.15 * prof["nScavenged"] - 30 * prof["nDemand"]

    # pests
    keys = prof["allKeys"]
    pests = 30 + 14 * (prof["distinctCash"] - 1) + 8 * (prof["families"] - 1) \
        + 6 * min(2, len(set(prof["coverKeys"]))) + (20 if prof["perennialYears"] else 0) - 12 * (prof["maxRun"] - 1)
    pest_flags: list[str] = []
    if "hairy-vetch" in keys and (_follows(rot, "hairy-vetch", "soybean") or _follows(rot, "hairy-vetch", "soybean-dc")):
        pests -= 10
        pest_flags.append("vetch-soy")
    if "crimson-clover" in keys and "corn" in keys:
        pests -= 3
        pest_flags.append("clover-earworm")
    if "cereal-rye" in keys and _follows(rot, "cereal-rye", "corn"):
        pests -= 3
        pest_flags.append("rye-armyworm")
    if "wheat" in keys and any("corn" in yr and "wheat" in yr for yr in rot["years"]):
        pests -= 4
        pest_flags.append("scab")
    if "wheat" in keys and "soybean-dc" in keys:
        pests -= 3
        pest_flags.append("hessian")
    if "cereal-rye" in keys and ("soybean" in keys or "soybean-dc" in keys):
        pests += 3
        pest_flags.append("rye-scn")

    # climate fit
    warm = [(k2, C.crop(k2)) for k2 in keys
            if C.crop(k2)["kind"] in C.SUMMER_KINDS + ("cover",) and not C.crop(k2)["lifecycle"].startswith("winter")]
    heat_pen = statistics.fmean([heat_pressure * (1 - TOL[c["heatTolerance"]]) * 20 for _k, c in warm]) if warm else 0
    dry_pen = statistics.fmean([dry_pressure * (1 - TOL[c["droughtTolerance"]]) * 30 for _k, c in warm]) if warm else 0
    climate = 100 - heat_pen - dry_pen
    climate_flags: list[str] = []
    frosty = (m.get("frostFreeDays") or 365) < 300
    if frosty:
        lvl = {"low": 0.3, "medium": 0.6, "high": 1.0}.get(m.get("frostLevel", "medium"), 0.6)
        winter = [C.crop(k2) for k2 in keys if C.crop(k2)["lifecycle"].startswith("winter")]
        if winter:
            climate -= statistics.fmean([(1 - TOL[c["frostTolerance"]]) * 10 * lvl for c in winter])
        if "soybean-dc" in keys:
            early = _md_to_doy(m.get("firstFallFrostEarly")) or 300
            climate -= 10 if early < _md_to_doy("10-20") else 3  # type: ignore[operator]
            climate_flags.append("dc-frost")
        if "soybean-dc" in keys:
            climate -= 5 * dry_pressure  # June dry spells hit double-crop emergence
            climate_flags.append("dc-june-dry")
        if _follows(rot, "soybean", "corn") and any("crimson-clover" in yr and "soybean" in yr for yr in rot["years"]):
            climate -= 6
            climate_flags.append("clover-late")
    if region == "honduras" and "velvet-bean" in keys:
        climate -= 6 * max(0.0, dry_pressure - 1)  # long dry season may stunt mucuna (system documented in the humid north)
        climate_flags.append("mucuna-dry")

    # market
    def mscore(key: str) -> float:
        c = C.crop(key)
        if key in m["market"]:
            return m["market"][key]
        return float((c.get("marketScoreByRegion") or {}).get(region, c.get("marketScore", 50)))
    cash_keys = prof["cashKeys"]
    market = statistics.fmean(mscore(k2) for k2 in cash_keys) if cash_keys else 20.0
    market += 8 * max(0.0, prof["cashPerYear"] - 1)
    market -= sum(COVER_COST.get(k2, 3.0) for k2 in prof["coverKeys"]) / prof["years"]

    scores = {"water": water, "soil": soil, "erosion": erosion, "nitrogen": nitrogen, "pests": pests,
              "climateFit": climate, "market": market}
    scores = {k2: _clamp(v) for k2, v in scores.items()}
    detail = {"bare": bare, "winterBare": winter_bare, "need": need, "nFixed": prof["nFixed"], "dryPressure": dry_pressure,
              "heatPressure": heat_pressure, "pestFlags": pest_flags, "climateFlags": climate_flags}
    return scores, detail


# ---------------------------------------------------------------- text

def _field_evidence(m: dict, rot: dict, prof: dict, det: dict, cur_det: dict) -> list[dict]:
    us = m["us"]
    ev: list[dict] = []
    src = m["sources"]
    if m.get("bareMonths") is not None and src.get("bare"):
        n_bare = len(m["bareMonths"])
        txt = (f"The field is bare about {n_bare} months a year now ({_month_span(m['bareMonths'])})"
               if n_bare else "The field shows green cover in every month now")
        if not rot["isCurrent"] and abs(det["bare"] - cur_det["bare"]) >= 0.5:
            txt += f"; this rotation is estimated at about {det['bare']:.0f}"
        ev.append({"text": txt + ".", "source": src["bare"]})
    if src.get("dry") and m.get("dryPeakMonths"):
        share = m.get("dryPeakShare") or m["dryShare"]
        txt = f"10+ day dry spells hit {_month_span(m['dryPeakMonths'])} in about {share * 100:.0f}% of years"
        if m.get("dryChange") and m["dryChange"] >= 1.2:
            txt += f", {m['dryChange']:.1f}x as often since 2010 as before"
        ev.append({"text": txt + ".", "source": src["dry"]})
    if src.get("heat") and m["heatDays"] >= 1:
        thr = "90 °F" if us else "32 °C"
        ev.append({"text": f"About {m['heatDays']:.0f} days a year reach {thr} or hotter.", "source": src["heat"]})
    if src.get("water") and (m.get("rainTrendDir") in ("up", "down") or m.get("smTrendDir") in ("up", "down")):
        bits = []
        if m.get("rainTrendDir") in ("up", "down") and m.get("rainTrendPct") is not None:
            bits.append(f"yearly rain {'up' if m['rainTrendDir'] == 'up' else 'down'} about {abs(m['rainTrendPct']):.0f}% per decade")
        if m.get("smTrendDir") in ("up", "down") and m.get("smTrendPct") is not None:
            bits.append(f"root-zone soil moisture {'up' if m['smTrendDir'] == 'up' else 'down'} about {abs(m['smTrendPct']):.0f}% per decade")
        if bits:
            ev.append({"text": "Water trend: " + ", ".join(bits) + ".", "source": src["water"]})
    if src.get("erosion"):
        txt = f"Erosion risk on bare soil is {m['erosionLevel']}"
        if m.get("slopePct") is not None:
            txt += f" (slope about {m['slopePct']:.0f}%"
            txt += f", {m['heavyRainDays']:.0f} heavy-rain days a year)" if m.get("heavyRainDays") is not None else ")"
        ev.append({"text": txt + ".", "source": src["erosion"]})
    if src.get("frost") and m.get("firstFallFrost") and ("soybean-dc" in prof["allKeys"] or "crimson-clover" in prof["allKeys"]):
        ev.append({"text": f"First fall frost usually comes around {_fmt_md(m['firstFallFrost'])}.", "source": src["frost"]})
    return ev


def _crop_evidence(rot: dict, prof: dict, m: dict) -> list[dict]:
    us = m["us"]
    ev: list[dict] = []
    seen: set[str] = set()
    for k in prof["allKeys"]:
        if k in seen:
            continue
        seen.add(k)
        c = C.crop(k)
        if c["kind"] == "cover":
            # Only cite a page that actually states the number (SARE / NRCS cover-crop guides). Covers whose
            # evidence comes from publishers outside the Source provider enum (mucuna: IDRC/CIMMYT) get no
            # evidence chip here; their facts still appear in benefits and gaps.
            s = _crop_source(k, prefer=("sare.org", "plants.sc.egov"))
            if not s or not any(h in s["url"] for h in ("sare.org", "plants.sc.egov")):
                continue
            short = c["name"].split(" (")[0]
            if c["nitrogenFixing"]:
                lo, hi = c["nitrogenFixedKgHa"]
                txt = f"{short} can supply about {_n(lo, us).split(' ')[0]}-{_n(hi, us)} to the next crop."
            elif _mid(c.get("nitrogenScavengedKgHa")) > 0:
                lo, hi = c["nitrogenScavengedKgHa"]
                amount = (f"{lo * LB_PER_KG_HA:.0f}-{hi * LB_PER_KG_HA:.0f} lb per acre" if us else f"{lo:.0f}-{hi:.0f} kg/ha")
                txt = (f"{short} covers the soil {_month_span(_cover_months(k, m['region']))} and typically holds "
                       f"{amount} of leftover nitrogen over winter.")
            else:
                txt = f"{short} covers the soil {_month_span(_cover_months(k, m['region']))}."
            ev.append({"text": txt, "source": s})
    # water need of the cash crops (FAO Table 5)
    fao = _ref_source(FAO_WATER)
    cash = [k for k in dict.fromkeys(prof["cashKeys"]) if FAO_WATER in C.crop(k).get("citations", [])
            and "waterNeedMm" not in " ".join(C.crop(k).get("estimates", []))]
    if fao and cash:
        parts = []
        for k in cash[:3]:
            lo, hi = C.crop(k)["waterNeedMm"]
            parts.append(f"{C.crop(k)['label']} {_mm(lo, us).split(' ')[0]}-{_mm(hi, us)}" if us else f"{C.crop(k)['label']} {lo}-{hi} mm")
        ev.append({"text": "Seasonal crop water need (FAO): " + "; ".join(parts) + ".", "source": fao})
    roots = _ref_source(FAO_ROOTS)
    if roots and "sorghum" in prof["cashKeys"]:
        ev.append({"text": "Grain sorghum roots reach 1.0-2.0 m (3-6 ft) deep, versus 1.0-1.7 m for maize (FAO-56).", "source": roots})
    return ev


def _why(rot: dict, scores: dict, cur_scores: dict, m: dict, det: dict, cur_det: dict, label: str) -> str:
    if rot["isCurrent"]:
        weak = sorted(((scores[k], k) for k in ("water", "soil", "erosion", "nitrogen", "pests", "climateFit")))[:2]
        names = {"water": "water use", "soil": "soil building", "erosion": "erosion cover", "nitrogen": "nitrogen",
                 "pests": "pest-cycle break", "climateFit": "heat and frost fit"}
        src = "the USDA Cropland Data Layer" if m["region"] != "honduras" else "local information"
        return (f"This is what the field grows now ({label}, from {src}). We score it the same way as the options, "
                f"so you can compare. Its weakest points here are {names[weak[0][1]]} and {names[weak[1][1]]}.")
    us = m["us"]
    reasons: list[tuple[float, str]] = []
    d_bare = cur_det["bare"] - det["bare"]
    if d_bare >= 1 and (scores["erosion"] - cur_scores["erosion"]) > 0:
        now = len(m["bareMonths"]) if m.get("bareMonths") is not None else cur_det["bare"]
        span = f" ({_month_span(m['bareMonths'])})" if m.get("bareMonths") else ""
        reasons.append((scores["erosion"] - cur_scores["erosion"] + 5,
                        f"Your field is bare about {now:.0f} months a year{span}; this rotation cuts that to about {det['bare']:.0f}."))
    if scores["water"] - cur_scores["water"] >= 4:
        dry = m.get("dryPeakShare") or m["dryShare"]
        when = f" in {_month_span(m['dryPeakMonths'])}" if m.get("dryPeakMonths") else ""
        reasons.append((scores["water"] - cur_scores["water"],
                        f"Long dry spells come{when} in about {dry * 100:.0f}% of years; it needs about "
                        f"{_mm(cur_det['need'] - det['need'], us)} less water a year." if cur_det["need"] - det["need"] > 10
                        else f"Long dry spells come{when} in about {dry * 100:.0f}% of years, and its crops handle them better."))
    if scores["nitrogen"] - cur_scores["nitrogen"] >= 5 and "nitrogen" not in rot["hypothesis"].lower():
        legume = det.get("nFixed", 0) - cur_det.get("nFixed", 0) >= 15
        reasons.append((scores["nitrogen"] - cur_scores["nitrogen"],
                        "A legume adds nitrogen, so the next crop needs less fertilizer." if legume
                        else "The cover holds leftover nitrogen over winter, so less of it washes away."))
    if scores["climateFit"] - cur_scores["climateFit"] >= 4:
        thr = "90 °F" if us else "32 °C"
        reasons.append((scores["climateFit"] - cur_scores["climateFit"],
                        f"About {m['heatDays']:.0f} days a year pass {thr}; these crops tolerate heat and drought better."))
    if scores["soil"] - cur_scores["soil"] >= 6 and not any("bare" in r for _s, r in reasons):
        reasons.append((scores["soil"] - cur_scores["soil"], "More roots and residue go back into the soil, building organic matter."))
    if scores["pests"] - cur_scores["pests"] >= 8:
        reasons.append((scores["pests"] - cur_scores["pests"], "More different crops break pest, disease and weed cycles."))
    if scores["market"] - cur_scores["market"] >= 4:
        reasons.append((scores["market"] - cur_scores["market"], "It adds harvests you can sell."))
    reasons.sort(key=lambda x: -x[0])
    text = " ".join(r for _s, r in reasons[:2])
    return (text + " " + rot["hypothesis"]).strip() if text else rot["hypothesis"]


def _benefits(rot: dict, scores: dict, cur_scores: dict, prof: dict, cur_prof: dict, det: dict, cur_det: dict, m: dict) -> list[str]:
    us = m["us"]
    out: list[str] = []
    if rot["isCurrent"]:
        out.append("No new equipment, seed or markets needed: you already know how to grow it.")
        best = max(("water", "soil", "erosion", "nitrogen", "pests", "climateFit", "market"), key=lambda k: scores[k])
        names = {"water": "water use", "soil": "soil building", "erosion": "erosion cover", "nitrogen": "nitrogen",
                 "pests": "pest-cycle break", "climateFit": "heat and frost fit", "market": "market"}
        out.append(f"Its strongest score here is {names[best]} ({scores[best]}/100).")
        return out
    d_bare = cur_det["bare"] - det["bare"]
    if d_bare >= 0.5:
        out.append(f"About {d_bare:.0f} fewer bare months a year than now." if d_bare >= 1.5 else "About one fewer bare month a year than now.")
    d_need = cur_det["need"] - det["need"]
    if d_need >= 25:
        out.append(f"Uses roughly {_mm(d_need, us)} less water a year.")
    d_n = prof["nFixed"] - cur_prof["nFixed"]
    if d_n >= 15:
        out.append(f"Adds about {_n(d_n, us)} a year from legumes.")
    if prof["cashPerYear"] > cur_prof["cashPerYear"] + 0.2:
        out.append("More harvests per year to sell.")
    out.extend(b for b in rot.get("benefits", []) if b not in out)
    return out[:5]


def _gaps(rot: dict, prof: dict, m: dict) -> list[str]:
    out = list(rot.get("gaps", []))
    for k in dict.fromkeys(prof["allKeys"]):
        est = C.crop(k).get("estimates") or []
        if any("waterNeedMm" in e for e in est) and C.crop(k)["kind"] == "cover":
            out.append(f"Water use of {C.crop(k)['label'].replace(' (cover)', '')} is a rough estimate, not a measured value.")
    for d in m["defaults"][:2]:
        out.append(f"Missing field data: {d}.")
    if m["region"] == "honduras":
        out.append("Coarser estimate: there is no field-level crop map for Honduras.")
    out.append("Scores come from a crop facts table and this field's NASA record, not from trials on this field.")
    if not m["market"]:
        out.append("Market scores are general judgements here: NC prices from USDA NASS QuickStats were not available for this run.")
    return list(dict.fromkeys(out))[:5]


def _check_locally(rot: dict, prof: dict, det: dict, m: dict) -> list[str]:
    out = list(rot.get("checkLocally", []))
    flags = set(det["pestFlags"]) | set(det["climateFlags"])
    if "vetch-soy" in flags:
        out.append("Hairy vetch can raise soybean cyst and root-knot nematodes: test soil before using it ahead of soybean.")
    if "dc-june-dry" in flags or "dc-frost" in flags:
        out.append("Double-crop soybean needs June rain to emerge and a late enough first frost; ask about the latest safe planting date.")
    if "mucuna-dry" in flags and not any("dry season" in x for x in out):
        out.append("Check whether mucuna survives the long Choluteca dry season.")
    if rot["isCurrent"]:
        out.append("Ask your extension agent which single change would help this field most.")
    if "soybean" in prof["allKeys"] or "soybean-dc" in prof["allKeys"]:
        out.append("A soil nematode assay is the only way to track soybean cyst nematode.")
    return list(dict.fromkeys(out))[:5]


# ---------------------------------------------------------------- entry points

def _sources_static(sources: dict | None) -> dict:
    """Pick static inputs (market overrides) from build-context sources if present."""
    out: dict = {}
    for name, val in (sources or {}).items():
        if isinstance(val, dict) and isinstance(val.get("market"), dict):
            out["market"] = val["market"]
    return out


def build_strategies(field: Any, rotation: dict | None = None, findings: list[dict] | None = None,
                     static: dict | None = None, scenario: Any = None, sources: dict | None = None) -> list[dict]:
    """Strategy cards (contract section 6) for one field: the current rotation (id "current", isCurrent
    true) plus the catalog alternatives. `scenario` shifts the climate inputs (see apply_scenario).
    `static` may carry {"market": {cropKey: 0-100}} from USDA NASS QuickStats prices. Never raises on missing data."""
    if static is None:
        static = _sources_static(sources)
    region = _region(field)
    metrics = apply_scenario(field_metrics(field, findings, static), scenario)
    rots = C.candidates(field if not isinstance(field, dict) else {"region": region}, rotation)
    profs = [profile(r, region) for r in rots]
    cur_prof = profs[0]
    results = [score_rotation(r, p, cur_prof, metrics) for r, p in zip(rots, profs)]
    cur_scores, cur_det = results[0]
    label = rots[0].get("sourceLabel") or rots[0]["name"]

    out: list[dict] = []
    for rot, prof, (scores, det) in zip(rots, profs, results):
        field_ev = _field_evidence(metrics, rot, prof, det, cur_det)
        crop_ev = _crop_evidence(rot, prof, metrics)
        evidence = field_ev[:4] + crop_ev[:3]
        evidence += [e for e in field_ev[4:] + crop_ev[3:]][: max(0, MAX_EVIDENCE - len(evidence))]
        if rot["isCurrent"] and region != "honduras":
            evidence.insert(0, {"text": f"Crop history on this field: {label}.", "source": CDL_SOURCE})
        out.append({
            "id": rot["id"],
            "name": rot["name"],
            "sequence": rot["sequence"],
            "isCurrent": bool(rot["isCurrent"]),
            "summary": rot["summary"],
            "scores": scores,
            "why": _why(rot, scores, cur_scores, metrics, det, cur_det, label),
            "evidence": evidence[:MAX_EVIDENCE + 1],
            "benefits": _benefits(rot, scores, cur_scores, prof, cur_prof, det, cur_det, metrics),
            "gaps": _gaps(rot, prof, metrics),
            "checkLocally": _check_locally(rot, prof, det, metrics),
        })
    return out


def _fields_iter(fields_data: Any):
    """Yield (field, rotation, findings, static) from a mapping {fieldId: ctx} or a list of ctx/records.
    A ctx is {"field": Field, "rotation", "findings", "static"?}; a record is a data/fields/<id>.json dict."""
    items = fields_data.items() if isinstance(fields_data, dict) else ((None, v) for v in fields_data)
    for fid, ctx in items:
        if not isinstance(ctx, dict):
            continue
        field = ctx.get("field")
        if field is None:
            fid = fid or ctx.get("id")
            try:
                from pipeline.config import get_field
                field = get_field(fid)
            except Exception:
                field = {"id": fid, "region": ctx.get("region", "charlotte")}
        yield field, ctx.get("rotation"), ctx.get("findings"), ctx.get("static")


def build_scenarios(fields_data: Any, keys: tuple[str, ...] | list[str] = SCENARIO_KEYS) -> dict:
    """data/scenarios.json: {scenarioKey: {fieldId: {strategyId: scores}}} for each key, e.g.
    "t+0_r+0" (today's climate), "t+1_r+0", "t+2_r-10", "t+2_r-20"."""
    out: dict[str, dict] = {k: {} for k in keys}
    for field, rotation, findings, static in _fields_iter(fields_data):
        fid = _get(field, "id")
        for key in keys:
            strategies = build_strategies(field, rotation, findings, static, scenario=key)
            out[key][fid] = {s["id"]: s["scores"] for s in strategies}
    return out


def write_scenarios() -> None:
    """Rebuild data/scenarios.json from data/fields/*.json (run after `python -m pipeline.build`)."""
    import json
    from pipeline.common import write_data
    from pipeline.config import DATA_DIR, FIELDS
    records = {}
    for f in FIELDS:
        path = DATA_DIR / "fields" / f"{f.id}.json"
        if path.exists():
            rec = json.loads(path.read_text(encoding="utf-8"))
            records[f.id] = {"field": f, "rotation": rec.get("rotation"), "findings": rec.get("findings")}
    if not records:
        print("No data/fields/<id>.json files yet; run `python -m pipeline.build` first.", file=sys.stderr)
        return
    path = write_data("scenarios.json", build_scenarios(records))
    print(f"wrote {path}")


# ---------------------------------------------------------------- self-test

def _check_strategy(s: dict) -> None:
    keys = {"id", "name", "sequence", "isCurrent", "summary", "scores", "why", "evidence", "benefits", "gaps", "checkLocally"}
    assert set(s) == keys, set(s) ^ keys
    assert isinstance(s["id"], str) and s["id"] and isinstance(s["name"], str) and s["name"]
    assert isinstance(s["sequence"], list) and all(isinstance(x, str) for x in s["sequence"]) and s["sequence"]
    assert set(s["scores"]) == set(SCORE_KEYS)
    assert all(isinstance(v, int) and 0 <= v <= 100 for v in s["scores"].values()), s["scores"]
    for e in s["evidence"]:
        assert set(e) == {"text", "source"} and isinstance(e["text"], str)
        src = e["source"]
        assert src["provider"] in ("NASA", "USDA", "Open-Meteo", "FAO", "CoCoRaHS"), src
        assert src.get("dataset") and src.get("url"), src
    for k in ("benefits", "gaps", "checkLocally"):
        assert isinstance(s[k], list) and all(isinstance(x, str) and x for x in s[k]), (k, s[k])
    assert isinstance(s["why"], str) and s["why"] and isinstance(s["summary"], str)


def _synthetic_findings(region: str) -> list[dict]:
    """Findings in the exact shapes of pipeline/analysis/findings.py (used if that module can't run)."""
    nasa = lambda ds: {"dataset": ds, "provider": "NASA", "url": "https://example.invalid/" + ds.replace(" ", "-")}  # noqa: E731
    bare = [12, 1, 2, 3, 4] if region == "charlotte" else [1, 2, 3, 4, 5, 12]
    months = [{"month": i, "label": MONTH_LABELS[i - 1], "state": "bare" if i in bare else "cover", "ndvi": 0.2 if i in bare else 0.6}
              for i in range(1, 13)]
    dry = [10, 10, 15, 20, 30, 55, 60, 35, 25, 20, 10, 10] if region == "charlotte" else [90, 95, 90, 70, 20, 25, 60, 65, 20, 15, 40, 85]
    heat = [0, 0, 0, 0.5, 3, 9, 13, 10, 3, 0, 0, 0] if region == "charlotte" else [20, 22, 27, 28, 25, 18, 20, 21, 17, 15, 16, 18]
    return [
        {"id": "bare-months", "headline": "", "level": "high", "confidence": "high", "glossaryKey": "ndvi",
         "chart": {"kind": "months", "data": {"threshold": 0.3, "months": months, "years": "2000-2025", "bareMonths": bare}},
         "sources": [nasa("MODIS MOD13Q1 NDVI")]},
        {"id": "risky-seasons", "headline": "", "level": "high", "confidence": "high",
         "chart": {"kind": "monthlyBars", "data": {"months": MONTH_LABELS, "highlight": [6, 7] if region == "charlotte" else [7, 8],
                   "series": [{"key": "drySpells", "values": dry, "before2010": [max(0, v - 15) for v in dry], "since2010": [v + 10 for v in dry]},
                              {"key": "heatDays", "values": heat}]}},
         "sources": [nasa("GPM IMERG Final daily"), nasa("NASA POWER daily")]},
        {"id": "water-trend", "headline": "", "level": "medium", "confidence": "high",
         "chart": {"kind": "line", "data": {"series": [
             {"key": "rain", "points": [{"x": 2000 + i, "y": 1150 - 4 * i} for i in range(26)], "trend": {"direction": "down", "pctPerDecade": -3.5}},
             {"key": "rootZone", "points": [], "trend": {"direction": "down", "pctPerDecade": -6.0}}], "context": None}},
         "sources": [nasa("GPM IMERG Final daily"), nasa("SMAP L4 root zone")]},
        {"id": "erosion", "headline": "", "level": "high" if region == "charlotte" else "medium", "confidence": "high",
         "chart": {"kind": "level", "data": {"level": "high" if region == "charlotte" else "medium", "index": 80.0,
                   "reasons": [{"key": "slope", "value": 6.0}, {"key": "soil", "value": 0.32}, {"key": "heavyRain", "value": 9.0}],
                   "defaultsUsed": []}},
         "sources": [{"dataset": "SRTM GL1", "provider": "NASA", "url": "https://example.invalid/srtm"}]},
        {"id": "frost", "headline": "", "level": "low" if region == "charlotte" else "low", "confidence": "high",
         "chart": {"kind": "dateRange", "data": ({"lastSpringFrost": "04-02", "firstFallFrost": "10-28", "firstFallFrostEarly": "10-15",
                                                  "lastSpringFrostLate": "04-18", "frostFreeDays": 208, "years": 25}
                                                 if region == "charlotte" else
                                                 {"lastSpringFrost": None, "firstFallFrost": None, "frostFreeDays": 365, "years": 25})},
         "sources": [nasa("NASA POWER daily")]},
    ]


def _selftest() -> None:
    from pipeline.config import FIELDS, get_field

    # Prefer real findings built from the findings module's own synthetic series.
    try:
        from pipeline.analysis import findings as F
        series, static = F._synthetic()
        real = {f.id: F.build_findings(f, series, static) for f in FIELDS}
        how = "pipeline.analysis.findings (synthetic series)"
    except Exception as e:  # noqa: BLE001
        real = {}
        how = f"built-in synthetic findings ({type(e).__name__}: {e})"
    print(f"findings source: {how}")

    cases = [
        ("union-corn", {"label": "Corn → Soybean", "sequence": ["corn", "soybean"]}),
        ("rowan-soy", {"label": "Soybean → Wheat/DC soybean → Corn", "sequence": ["soybean", "Dbl Crop WinWht/Soybeans", "corn"]}),
        ("iredell-wheat", {"label": "Corn → Wheat/DC soybean", "sequence": ["corn", "Dbl Crop WinWht/Soybeans"]}),
        ("choluteca", {"label": "Maize", "sequence": ["maize"]}),
    ]
    fields_data = {}
    for fid, rot in cases:
        field = get_field(fid)
        fnd = real.get(fid) or _synthetic_findings(field.region)
        fields_data[fid] = {"field": field, "rotation": rot, "findings": fnd}
        strategies = build_strategies(field, rot, fnd)
        assert len(strategies) >= 3, len(strategies)
        assert sum(1 for s in strategies if s["isCurrent"]) == 1 and strategies[0]["isCurrent"]
        assert len({s["id"] for s in strategies}) == len(strategies)
        for s in strategies:
            _check_strategy(s)
        print(f"\n{fid} ({rot['label']}):")
        print(f"  {'id':<20} " + " ".join(f"{k[:7]:>7}" for k in SCORE_KEYS))
        for s in strategies:
            print(f"  {s['id']:<20} " + " ".join(f"{s['scores'][k]:>7}" for k in SCORE_KEYS) + f"   {s['name']}")
        alt = strategies[1]
        print(f"  why[{alt['id']}]: {alt['why']}")
        print(f"  evidence[{alt['id']}]: {len(alt['evidence'])} items, e.g. {alt['evidence'][0]['text'] if alt['evidence'] else '-'}")

    # Missing data must not crash and must flag gaps.
    bare = build_strategies(get_field("union-corn"), None, [], None)
    assert len(bare) >= 3 and any("Missing field data" in g for g in bare[0]["gaps"])
    for s in bare:
        _check_strategy(s)

    # Scenario sanity: a hotter, drier climate never improves water or climateFit.
    sc = build_scenarios(fields_data)
    assert list(sc) == list(SCENARIO_KEYS)
    for fid in fields_data:
        base, hot = sc["t+0_r+0"][fid], sc["t+2_r-20"][fid]
        assert set(base) == set(hot)
        for sid in base:
            assert hot[sid]["water"] <= base[sid]["water"], (fid, sid)
            assert hot[sid]["climateFit"] <= base[sid]["climateFit"] + 1, (fid, sid)
        # base scenario equals the strategy cards
        cards = {s["id"]: s["scores"] for s in build_strategies(fields_data[fid]["field"], fields_data[fid]["rotation"], fields_data[fid]["findings"])}
        assert cards == base, fid
    print("\nscenarios (union-corn, water / climateFit):")
    for key in SCENARIO_KEYS:
        row = sc[key]["union-corn"]
        print(f"  {key:<10} " + "  ".join(f"{sid}={v['water']}/{v['climateFit']}" for sid, v in row.items()))
    print("\nself-test OK")


if __name__ == "__main__":
    if "--write-scenarios" in sys.argv:
        write_scenarios()
    else:
        _selftest()
