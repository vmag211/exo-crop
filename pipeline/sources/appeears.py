"""Small NASA AppEEARS API client (standard library only).

API docs: https://appeears.earthdatacloud.nasa.gov/api/
Flow: POST /login (Earthdata username/password, HTTP Basic) -> Bearer token (~48 h)
      POST /task (point request, JSON)  -> task_id
      GET  /task/{task_id}              -> poll until status == "done"
      GET  /bundle/{task_id}            -> file list
      GET  /bundle/{task_id}/{file_id}  -> 302 to a signed S3 URL (Authorization must NOT be forwarded)

Everything is cached under CACHE_DIR/appeears/ so a crashed or repeated run never resubmits:
  token.json                 the bearer token and its expiry
  tasks/<key>.json           task_id for a request (key = hash of product, layers, points, dates)
  files/<task_id>/<name>     downloaded bundle files (CSV results, request JSON)
  parsed/<key>.json          parsed rows per point id

This module is a helper, not a data source: smap.py, ecostress.py and srtm.py call it.
"""

from __future__ import annotations

import base64
import csv
import hashlib
import io
import json
import math
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

from pipeline.common import USER_AGENT, MissingCredential, env, log
from pipeline.config import CACHE_DIR

API = "https://appeears.earthdatacloud.nasa.gov/api"  # https://appeears.earthdatacloud.nasa.gov/api/
APPEEARS_URL = "https://appeears.earthdatacloud.nasa.gov/"
NEEDS_CREDENTIALS = ["EARTHDATA_USERNAME", "EARTHDATA_PASSWORD"]

ROOT = CACHE_DIR / "appeears"
POLL_SECONDS = 30
MAX_WAIT_SECONDS = 6 * 3600  # large SMAP requests can queue for hours


class AppEEARSError(RuntimeError):
    pass


# --------------------------------------------------------------------------- HTTP


def _request(method: str, url: str, token: str | None = None, body: Any = None,
             basic: tuple[str, str] | None = None, timeout: int = 120, retries: int = 3,
             as_json: bool = True) -> Any:
    """One HTTP call with retries on 429/5xx/connection errors. Auth headers are added with
    add_unredirected_header so they are dropped if AppEEARS redirects to S3."""
    data = None
    headers = {"User-Agent": USER_AGENT}
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    elif method == "POST":
        data = b""
        headers["Content-Length"] = "0"
    last: Exception | None = None
    for attempt in range(retries + 1):
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        if token:
            req.add_unredirected_header("Authorization", f"Bearer {token}")
        if basic:
            raw = base64.b64encode(f"{basic[0]}:{basic[1]}".encode()).decode()
            req.add_unredirected_header("Authorization", f"Basic {raw}")
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                payload = resp.read()
            if not as_json:
                return payload
            return json.loads(payload) if payload else None
        except urllib.error.HTTPError as e:
            last = e
            detail = ""
            try:
                detail = e.read(800).decode("utf-8", "replace")
            except Exception:
                pass
            if e.code in (401, 403):
                raise _AuthError(f"HTTP {e.code} for {url}: {detail}") from e
            if e.code not in (429, 500, 502, 503, 504) or attempt == retries:
                raise AppEEARSError(f"HTTP {e.code} for {method} {url}: {detail}") from e
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            last = e
            if attempt == retries:
                raise AppEEARSError(f"{method} {url} failed: {e}") from e
        time.sleep(min(2 ** attempt * 2, 60))
    raise AppEEARSError(f"{method} {url} failed: {last}")


class _AuthError(AppEEARSError):
    pass


# --------------------------------------------------------------------------- auth


def _token_path() -> Path:
    return ROOT / "token.json"


def login(force: bool = False) -> str:
    """Return a valid AppEEARS bearer token, reusing the cached one until 1 h before expiry."""
    path = _token_path()
    if not force and path.exists():
        try:
            cached = json.loads(path.read_text())
            exp = datetime.fromisoformat(cached["expiration"].replace("Z", "+00:00"))
            if (exp - datetime.now(timezone.utc)).total_seconds() > 3600:
                return cached["token"]
        except (KeyError, ValueError, json.JSONDecodeError):
            pass
    user = os.environ.get("EARTHDATA_USERNAME", "").strip()
    pwd = os.environ.get("EARTHDATA_PASSWORD", "").strip()
    if not (user and pwd):
        # AppEEARS issues its own token from /login; an Earthdata EDL token is not documented as
        # accepted by AppEEARS, so we require username/password and say so clearly.
        env("EARTHDATA_USERNAME")
        env("EARTHDATA_PASSWORD")
        raise MissingCredential("EARTHDATA_USERNAME and EARTHDATA_PASSWORD are required for AppEEARS.")
    # POST https://appeears.earthdatacloud.nasa.gov/api/login  (HTTP Basic, empty body)
    try:
        resp = _request("POST", f"{API}/login", basic=(user, pwd))
    except _AuthError as e:
        raise MissingCredential(
            "AppEEARS rejected the Earthdata login. Check EARTHDATA_USERNAME/EARTHDATA_PASSWORD and that "
            "you have signed in to https://appeears.earthdatacloud.nasa.gov/ once to approve the app."
        ) from e
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"token": resp["token"], "expiration": resp["expiration"]}))
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass
    return resp["token"]


def _authed(method: str, url: str, **kw) -> Any:
    """Call with the cached token; on 401/403 log in again once (token expiry per the docs)."""
    try:
        return _request(method, url, token=login(), **kw)
    except _AuthError:
        return _request(method, url, token=login(force=True), **kw)


# --------------------------------------------------------------------------- tasks


def _mdy(iso: str) -> str:
    """'2015-03-31' -> '03-31-2015' (AppEEARS non-recurring date format MM-DD-YYYY)."""
    y, m, d = iso[:10].split("-")
    return f"{m}-{d}-{y}"


def _task_key(product: str, layers: list[str], points: list[dict], start: str, end: str) -> str:
    blob = json.dumps({"p": product, "l": sorted(layers),
                       "c": sorted((p["id"], round(p["latitude"], 6), round(p["longitude"], 6)) for p in points),
                       "s": start, "e": end}, sort_keys=True)
    return f"{product.replace('.', '_')}-{hashlib.sha256(blob.encode()).hexdigest()[:16]}"


def submit_point_task(task_name: str, product: str, layers: list[str], points: list[dict],
                      start: str, end: str) -> str:
    """Submit (or reuse) a point task. points: [{"id", "latitude", "longitude", "category"?}]."""
    key = _task_key(product, layers, points, start, end)
    tpath = ROOT / "tasks" / f"{key}.json"
    if tpath.exists():
        return json.loads(tpath.read_text())["task_id"]
    task = {
        "task_type": "point",
        "task_name": task_name[:60],
        "params": {
            "dates": [{"startDate": _mdy(start), "endDate": _mdy(end)}],
            "layers": [{"product": product, "layer": layer} for layer in layers],
            "coordinates": [{"id": p["id"], "category": p.get("category", "exo-crop"),
                             "latitude": p["latitude"], "longitude": p["longitude"]} for p in points],
        },
    }
    # POST https://appeears.earthdatacloud.nasa.gov/api/task
    resp = _authed("POST", f"{API}/task", body=task)
    task_id = resp["task_id"]
    tpath.parent.mkdir(parents=True, exist_ok=True)
    tpath.write_text(json.dumps({"task_id": task_id, "key": key, "request": task}, indent=2))
    log(f"[appeears] submitted {product} task {task_id} ({len(points)} points, {start}..{end})")
    return task_id


def wait_for_task(task_id: str, poll: int = POLL_SECONDS, max_wait: int = MAX_WAIT_SECONDS) -> dict:
    """Poll GET /task/{task_id} until status is done. (/status/{id} 303-redirects when done, so we
    poll /task directly to keep the Authorization header.)"""
    t0 = time.time()
    last = None
    while True:
        # GET https://appeears.earthdatacloud.nasa.gov/api/task/{task_id}
        info = _authed("GET", f"{API}/task/{task_id}")
        status = (info or {}).get("status")
        if status != last:
            log(f"[appeears] task {task_id}: {status}")
            last = status
        if status == "done":
            return info
        if status in ("error", "expired", "deleted"):
            raise AppEEARSError(f"AppEEARS task {task_id} ended with status {status!r}: {info.get('error')}")
        if time.time() - t0 > max_wait:
            raise AppEEARSError(f"AppEEARS task {task_id} still {status!r} after {max_wait}s; re-run later "
                                "(the task id is cached, so it will not be resubmitted).")
        time.sleep(poll)


def download_bundle(task_id: str, suffixes: Iterable[str] = (".csv", ".json")) -> list[Path]:
    """Download bundle files with the given suffixes to ROOT/files/<task_id>/ (skips existing)."""
    out_dir = ROOT / "files" / task_id
    # GET https://appeears.earthdatacloud.nasa.gov/api/bundle/{task_id}
    bundle = _authed("GET", f"{API}/bundle/{task_id}")
    paths: list[Path] = []
    for f in bundle.get("files", []):
        name = os.path.basename(f["file_name"])
        if not name.endswith(tuple(suffixes)):
            continue
        dest = out_dir / name
        if not dest.exists():
            # GET https://appeears.earthdatacloud.nasa.gov/api/bundle/{task_id}/{file_id} -> 302 S3
            payload = _authed("GET", f"{API}/bundle/{task_id}/{f['file_id']}", as_json=False, timeout=600)
            dest.parent.mkdir(parents=True, exist_ok=True)
            tmp = dest.with_suffix(dest.suffix + ".tmp")
            tmp.write_bytes(payload)
            tmp.replace(dest)
        paths.append(dest)
    return paths


# --------------------------------------------------------------------------- parsing


def _num(raw: str | None, fill: float | None) -> float | None:
    if raw is None:
        return None
    raw = raw.strip()
    if raw == "" or raw.lower() in ("nan", "none", "null"):
        return None
    try:
        v = float(raw)
    except ValueError:
        return None
    if not math.isfinite(v):
        return None
    if fill is not None and v == fill:
        return None
    return v


def _layer_column(header: list[str], product: str, layer: str) -> str | None:
    """Find the CSV column for a layer. AppEEARS point CSVs name value columns
    <Product>_<Version>_<Layer> (e.g. SPL4SMGP_008_Geophysical_Data_sm_rootzone); we match the
    exact name first, then any column ending with the layer name (unverified edge cases)."""
    prefix = product.replace(".", "_")
    exact = f"{prefix}_{layer}"
    if exact in header:
        return exact
    cands = [h for h in header if h.endswith(layer) and h.startswith(prefix.split("_")[0])]
    if not cands:
        cands = [h for h in header if h.endswith("_" + layer) or h == layer]
    return min(cands, key=len) if cands else None


def parse_point_csv(path: Path, product: str, layers: list[str],
                    fills: dict[str, float] | None = None) -> dict[str, list[dict]]:
    """Return {point_id: [{"date": "YYYY-MM-DD", "time": "HH:MM:SS" | "", "<layer>": value}, ...]}."""
    fills = fills or {}
    text = path.read_text(encoding="utf-8-sig")
    reader = csv.DictReader(io.StringIO(text))
    header = reader.fieldnames or []
    cols = {layer: _layer_column(header, product, layer) for layer in layers}
    missing = [layer for layer, c in cols.items() if c is None]
    if missing:
        raise AppEEARSError(f"{path.name}: no column for layers {missing}. Header: {header[:20]}")
    id_col = "ID" if "ID" in header else next((h for h in header if h.lower() == "id"), None)
    date_col = "Date" if "Date" in header else next((h for h in header if h.lower() == "date"), None)
    if not (id_col and date_col):
        raise AppEEARSError(f"{path.name}: missing ID/Date column. Header: {header[:20]}")
    time_col = next((h for h in header if h.lower() in ("time", "date_time", "datetime")), None)
    out: dict[str, list[dict]] = {}
    for row in reader:
        raw_date = (row.get(date_col) or "").strip()
        if len(raw_date) < 10:
            continue
        rec: dict[str, Any] = {"date": raw_date[:10], "time": raw_date[11:19] if len(raw_date) > 10 else ""}
        if time_col and not rec["time"]:
            rec["time"] = (row.get(time_col) or "").strip()
        for layer, col in cols.items():
            rec[layer] = _num(row.get(col), fills.get(layer))
        out.setdefault(row[id_col], []).append(rec)
    for recs in out.values():
        recs.sort(key=lambda r: (r["date"], r["time"]))
    return out


def point_samples(task_name: str, product: str, layers: list[str], points: list[dict],
                  start: str, end: str, fills: dict[str, float] | None = None,
                  wait: bool = True) -> dict[str, list[dict]]:
    """High-level: submit/reuse, wait, download, parse. Returns rows per point id (cached)."""
    key = _task_key(product, layers, points, start, end)
    ppath = ROOT / "parsed" / f"{key}.json"
    if ppath.exists():
        return json.loads(ppath.read_text())
    task_id = submit_point_task(task_name, product, layers, points, start, end)
    if not wait:
        raise AppEEARSError(f"Task {task_id} submitted; re-run with wait=True to collect results.")
    wait_for_task(task_id)
    files = [p for p in download_bundle(task_id) if p.suffix == ".csv" and "results" in p.name]
    prod_tag = product.replace(".", "-")
    files = [p for p in files if prod_tag in p.name] or files
    if not files:
        raise AppEEARSError(f"Task {task_id}: no results CSV in bundle.")
    merged: dict[str, list[dict]] = {}
    for f in files:
        for pid, recs in parse_point_csv(f, product, layers, fills).items():
            merged.setdefault(pid, []).extend(recs)
    ppath.parent.mkdir(parents=True, exist_ok=True)
    ppath.write_text(json.dumps(merged))
    return merged


def field_points(fields) -> list[dict]:
    """Turn Field objects into AppEEARS coordinate dicts keyed by field id."""
    return [{"id": f.id, "latitude": f.lat, "longitude": f.lon, "category": f.region} for f in fields]


def daily_mean(rows: list[dict], layers: list[str], start: str, end: str,
               keep=lambda r: True, transform=None) -> tuple[list[str], dict[str, list[float | None]], dict[str, int]]:
    """Average sub-daily rows to one value per calendar date present (UTC dates as given by AppEEARS).
    Returns (dates, {layer: values}, {date: n_obs})."""
    acc: dict[str, dict[str, list[float]]] = {}
    for r in rows:
        if not (start <= r["date"] <= end) or not keep(r):
            continue
        day = acc.setdefault(r["date"], {layer: [] for layer in layers})
        for layer in layers:
            v = r.get(layer)
            if v is not None and transform:
                v = transform(layer, v)  # may return None to reject a value
            if v is not None:
                day[layer].append(v)
    dates = sorted(acc)
    vals = {layer: [(round(sum(acc[d][layer]) / len(acc[d][layer]), 5) if acc[d][layer] else None)
                    for d in dates] for layer in layers}
    counts = {d: max((len(v) for v in acc[d].values()), default=0) for d in dates}
    return dates, vals, counts


def products() -> list[dict]:
    """Public product list (no auth). GET https://appeears.earthdatacloud.nasa.gov/api/product"""
    return _request("GET", f"{API}/product")


def product_layers(product: str) -> dict:
    """Public layer list (no auth). GET https://appeears.earthdatacloud.nasa.gov/api/product/{product}"""
    return _request("GET", f"{API}/product/{product}")


if __name__ == "__main__":
    # Quick check that product/layer names used by smap/ecostress/srtm still exist (no auth needed).
    wanted = {
        "SPL4SMGP.008": ["Geophysical_Data_sm_rootzone", "Geophysical_Data_sm_surface"],
        "ECO_L2T_LSTE.002": ["LST", "cloud"],
        "ECO_L3T_JET.002": ["ETdaily", "cloud"],
        "SRTMGL1_NC.003": ["SRTMGL1_DEM"],
    }
    ok = True
    for prod, lyrs in wanted.items():
        try:
            have = product_layers(prod)
        except AppEEARSError as e:
            print(f"{prod}: ERROR {e}")
            ok = False
            continue
        miss = [layer for layer in lyrs if layer not in have]
        print(f"{prod}: {'ok' if not miss else 'MISSING ' + ', '.join(miss)}")
        ok = ok and not miss
    sys.exit(0 if ok else 1)
