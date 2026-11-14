"""GRACE / GRACE-FO monthly terrestrial water storage (TWS) anomaly for the field's region.

Product: JPL GRACE and GRACE-FO Mascon Ocean, Ice, and Hydrology Equivalent Water Height,
         Coastal Resolution Improvement (CRI) filtered, RL06.3 v04
         short name TELLUS_GRAC-GRFO_MASCON_CRI_GRID_RL06.3_V4, collection C3195527175-POCLOUD (PO.DAAC).
    Landing page: https://podaac.jpl.nasa.gov/dataset/TELLUS_GRAC-GRFO_MASCON_CRI_GRID_RL06.3_V4
    JPL page:     https://grace.jpl.nasa.gov/data/get-data/jpl_global_mascons/
    The collection is ONE netCDF granule (GRCTellus.JPL.200204_YYYYMM.GLO.RL06.3M.MSCNv04CRI.nc), replaced
    as new months are added. lwe_thickness(time, lat, lon) in cm, anomaly vs the 2004.0-2009.999 mean,
    0.25 deg grid (lat -89.875..89.875, lon 0.125..359.875).

RESOLUTION CAVEAT: the native mascons are 3 x 3 degree equal-area caps (~300 km); the 0.25 deg grid is a
    resampling, not real detail. Treat this as a REGIONAL water trend, never a field-level value.
    Gaps: no data 2017-07..2018-05 (GRACE -> GRACE-FO) and some single missing months; those months are None.
    We do not apply the separate CLM gain factors (land scaling) file.

Access path (simplest stdlib route, no netCDF library needed):
    1. CMR granule search (no auth) to find the current granule name.
       https://cmr.earthdata.nasa.gov/search/granules.umm_json?short_name=...&provider=POCLOUD
    2. Earthdata Cloud OPeNDAP (Hyrax) DAP2 binary subset of just the box around the field:
       https://opendap.earthdata.nasa.gov/collections/<concept-id>/granules/<granule>.dods?lwe_thickness[..][..][..]
       Requires Earthdata login: EARTHDATA_TOKEN (bearer) or EARTHDATA_USERNAME + EARTHDATA_PASSWORD.
       Also needs the PO.DAAC application authorised in your Earthdata profile (usually automatic on first use).
    UNVERIFIED (no credentials in the build sandbox): the OPeNDAP URL pattern and the DAP2 variable layout were
    checked against Earthdata Cloud OPeNDAP docs (https://opendap.github.io/documentation/) and the anonymous 302
    login redirect, but not with a real authenticated response. If OPeNDAP is unavailable for this collection,
    the fallback is to download the .nc file (~ hundreds of MB, protected archive URL from CMR) and read it with
    xarray + netCDF4/h5netcdf (not stdlib; see fetch_from_netcdf()).

Output TimeSeries vars (monthly, dates are YYYY-MM-01 for each calendar month, None where missing):
    lwe_thickness        cm   area-weighted mean over the box (default +/- 1 deg around the field)
    uncertainty          cm   box mean of the JPL 1-sigma uncertainty (if the variable is present)
    lwe_thickness_point  cm   the 0.25 deg cell containing the field
"""

from __future__ import annotations

import http.cookiejar
import math
import os
import re
import struct
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta

from pipeline.common import (CACHE_DIR, USER_AGENT, MissingCredential, _safe_cache_path, env, http_get, log,
                             source, write_cache)
from pipeline.config import END_DATE, FIELDS, START_DATE, Field, get_field

NAME = "grace"
NEEDS_CREDENTIALS: list[str] = ["EARTHDATA_TOKEN"]  # or EARTHDATA_USERNAME + EARTHDATA_PASSWORD

SHORT_NAME = "TELLUS_GRAC-GRFO_MASCON_CRI_GRID_RL06.3_V4"
COLLECTION_ID = "C3195527175-POCLOUD"  # verified via CMR collections search, 2026-11-14
# https://cmr.earthdata.nasa.gov/search/site/docs/search/api.html
CMR_GRANULES = "https://cmr.earthdata.nasa.gov/search/granules.umm_json"
# https://opendap.github.io/documentation/ (Earthdata Cloud Hyrax)
OPENDAP_BASE = "https://opendap.earthdata.nasa.gov/collections"
URS_HOST = "urs.earthdata.nasa.gov"
DOCS_URL = "https://podaac.jpl.nasa.gov/dataset/TELLUS_GRAC-GRFO_MASCON_CRI_GRID_RL06.3_V4"

BOX_HALF_DEG = 1.0   # box half-width around the field; mascons are ~3 deg anyway
FILL_ABS = 1e4       # |value| above this is treated as fill

SOURCE = source(
    dataset="GRACE/GRACE-FO JPL Mascon RL06.3 v04 (CRI) water storage anomaly",
    provider="NASA",
    url=DOCS_URL,
    years="2002-2025",
    resolution="~300 km (3 deg mascons; 0.25 deg grid is resampled)",
)


# ------------------------------------------------------------------ auth + http

def _check_credentials() -> None:
    if os.environ.get("EARTHDATA_TOKEN", "").strip():
        return
    if os.environ.get("EARTHDATA_USERNAME", "").strip() and os.environ.get("EARTHDATA_PASSWORD", "").strip():
        return
    raise MissingCredential(
        "GRACE-FO via Earthdata OPeNDAP needs EARTHDATA_TOKEN, or EARTHDATA_USERNAME and EARTHDATA_PASSWORD. "
        "Get a token at https://urs.earthdata.nasa.gov/profile (Generate Token) and `export EARTHDATA_TOKEN=...`.")


def _earthdata_get(url: str, cache_key: str, timeout: int = 300) -> bytes:
    """GET an Earthdata-protected URL, caching the body under CACHE_DIR/http/<cache_key>.

    Bearer token if EARTHDATA_TOKEN is set (via common.http_get); otherwise username/password through the
    URS redirect flow (basic auth to urs.earthdata.nasa.gov + cookie jar), the standard NASA recipe:
    https://urs.earthdata.nasa.gov/documentation/for_users/data_access/python"""
    token = os.environ.get("EARTHDATA_TOKEN", "").strip()
    if token:
        return http_get(url, headers={"Authorization": f"Bearer {token}"}, cache_key=cache_key,
                        as_json=False, timeout=timeout)

    path = _safe_cache_path(CACHE_DIR / "http", cache_key)
    if path.exists():
        return path.read_bytes()
    user, pw = env("EARTHDATA_USERNAME"), env("EARTHDATA_PASSWORD")
    pm = urllib.request.HTTPPasswordMgrWithDefaultRealm()
    pm.add_password(None, f"https://{URS_HOST}", user, pw)
    opener = urllib.request.build_opener(
        urllib.request.HTTPBasicAuthHandler(pm),
        urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()),
    )
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with opener.open(req, timeout=timeout) as resp:
            body = resp.read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code} for {url} (check Earthdata login and that PO.DAAC is authorised "
                           f"in your Earthdata profile): {e.read(300)!r}") from e
    if body.lstrip()[:15].lower().startswith((b"<!doctype", b"<html")):
        raise RuntimeError(f"Got an HTML page instead of data from {url}: Earthdata login probably failed.")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(body)
    return body


# ------------------------------------------------------------------ DAP2 parsing (stdlib)

_DECL = re.compile(r"(Float32|Float64|Int32|UInt32|Int16|UInt16|Byte|Int8|UInt8)\s+(\w+)\s*((?:\[[^\]]*\])*)\s*;")
_DIM = re.compile(r"\[(?:\s*\w+\s*=)?\s*(\d+)\s*\]")
_FMT = {"Float32": (">f", 4), "Float64": (">d", 8), "Int32": (">i", 4), "UInt32": (">I", 4),
        "Int16": (">i", 4), "UInt16": (">I", 4)}  # DAP2/XDR widens 16-bit ints to 4 bytes


def parse_dods(body: bytes) -> dict[str, tuple[list[int], list[float]]]:
    """Parse a DAP2 .dods response of numeric arrays and Grids (array + maps, in DDS order).

    Returns {name: (shape, flat values)}; for Grids, the array is keyed by its own name and each map by
    its name (first occurrence wins). Byte arrays are not supported (not needed here)."""
    sep = body.find(b"\nData:\n")
    if sep < 0:
        raise ValueError("Not a DAP2 .dods response (no 'Data:' marker): " + body[:300].decode("utf-8", "replace"))
    dds = body[:sep].decode("utf-8", "replace")
    buf = memoryview(body)[sep + len(b"\nData:\n"):]
    off = 0
    out: dict[str, tuple[list[int], list[float]]] = {}
    for m in _DECL.finditer(dds):
        typ, name, dims = m.group(1), m.group(2), m.group(3)
        if typ not in _FMT:
            raise ValueError(f"Unsupported DAP2 type {typ} for {name}")
        fmt, width = _FMT[typ]
        shape = [int(x) for x in _DIM.findall(dims)]
        if shape:
            n1, n2 = struct.unpack_from(">II", buf, off)
            off += 8
            if n1 != n2 or n1 != math.prod(shape):
                raise ValueError(f"DAP2 length mismatch for {name}: {n1}/{n2} vs {shape}")
            vals = list(struct.unpack_from(">" + fmt[1] * n1, buf, off))
            off += width * n1
        else:
            vals = [struct.unpack_from(fmt, buf, off)[0]]
            off += width
        out.setdefault(name, (shape, vals))
    return out


def _time_units(das: str) -> date:
    """Origin date from the DAS 'time' units, e.g. 'days since 2002-01-01T00:00:00Z'."""
    m = re.search(r"time\s*\{[^}]*?units\s+\"days since (\d{4}-\d{2}-\d{2})", das, re.S)
    return date.fromisoformat(m.group(1)) if m else date(2002, 1, 1)


def _dds_sizes(dds: str) -> dict[str, int]:
    return {m.group(1): int(m.group(2)) for m in re.finditer(r"(?:Float32|Float64|Int32)\s+(\w+)\[\s*\w+\s*=\s*(\d+)\s*\]\s*;", dds)}


# ------------------------------------------------------------------ fetch

def latest_granule() -> str:
    params = {"short_name": SHORT_NAME, "provider": "POCLOUD", "sort_key": "-start_date", "page_size": 1}
    # CMR granule search: https://cmr.earthdata.nasa.gov/search/site/docs/search/api.html
    resp = http_get(CMR_GRANULES, params=params, timeout=60)  # not cached: the granule name changes monthly
    items = resp.get("items") or []
    if not items:
        raise RuntimeError(f"No granules found in CMR for {SHORT_NAME}")
    ur = items[0]["umm"]["GranuleUR"]
    return ur[:-3] if ur.endswith(".nc") else ur


def _nearest(values: list[float], x: float) -> int:
    return min(range(len(values)), key=lambda i: abs(values[i] - x))


def _mean_box(vals: list[float], weights: list[float]) -> float | None:
    num = den = 0.0
    for v, w in zip(vals, weights):
        if v is None or not math.isfinite(v) or abs(v) > FILL_ABS:
            continue
        num += v * w
        den += w
    return round(num / den, 3) if den else None


def fetch(field: Field, start: str = START_DATE, end: str = END_DATE, box_half_deg: float = BOX_HALF_DEG) -> dict:
    _check_credentials()
    granule = latest_granule()
    base = f"{OPENDAP_BASE}/{COLLECTION_ID}/granules/{urllib.parse.quote(granule)}"
    log(f"[grace] granule {granule}")

    # Earthdata Cloud OPeNDAP metadata: https://opendap.github.io/documentation/
    dds = _earthdata_get(f"{base}.dds", f"grace/{granule}.dds").decode("utf-8", "replace")
    das = _earthdata_get(f"{base}.das", f"grace/{granule}.das").decode("utf-8", "replace")
    sizes = _dds_sizes(dds)
    nt = sizes.get("time")
    if not nt:
        raise RuntimeError(f"Could not read the time dimension from {base}.dds")
    coords = parse_dods(_earthdata_get(f"{base}.dods?lat,lon", f"grace/{granule}_latlon.dods"))
    lats, lons = coords["lat"][1], coords["lon"][1]

    lon360 = field.lon % 360.0
    i_c, j_c = _nearest(lats, field.lat), _nearest(lons, lon360)
    step = abs(lats[1] - lats[0]) if len(lats) > 1 else 0.25
    k = max(0, int(round(box_half_deg / step)))
    i0, i1 = max(0, i_c - k), min(len(lats) - 1, i_c + k)
    j0, j1 = max(0, j_c - k), min(len(lons) - 1, j_c + k)  # no wrap needed for our fields (lon ~272-280)

    sel = f"[0:1:{nt - 1}][{i0}:1:{i1}][{j0}:1:{j1}]"
    has_unc = re.search(r"\buncertainty\b", dds) is not None
    ce = f"lwe_thickness{sel}" + (f",uncertainty{sel}" if has_unc else "")
    # Earthdata Cloud OPeNDAP DAP2 binary subset: https://opendap.github.io/documentation/
    data = parse_dods(_earthdata_get(f"{base}.dods?{ce}", f"grace/{granule}_{field.id}_{i0}_{i1}_{j0}_{j1}.dods"))

    origin = _time_units(das)
    times = data["time"][1]
    sub_lats = data["lat"][1] if "lat" in data else lats[i0:i1 + 1]
    ny, nx = i1 - i0 + 1, j1 - j0 + 1
    w = [math.cos(math.radians(la)) for la in sub_lats for _ in range(nx)]
    lwe = data["lwe_thickness"][1]
    unc = data["uncertainty"][1] if has_unc and "uncertainty" in data else None
    cell = ny * nx
    pi, pj = i_c - i0, j_c - j0

    by_month: dict[str, tuple[float | None, float | None, float | None]] = {}
    for t, tv in enumerate(times):
        d = origin + timedelta(days=float(tv))
        key = f"{d.year:04d}-{d.month:02d}-01"
        block = lwe[t * cell:(t + 1) * cell]
        point = block[pi * nx + pj]
        point = round(point, 3) if math.isfinite(point) and abs(point) <= FILL_ABS else None
        u = _mean_box(unc[t * cell:(t + 1) * cell], w) if unc else None
        by_month[key] = (_mean_box(block, w), u, point)  # rare duplicate months: later one wins

    # Continuous monthly axis, clipped to [start, end], with None for gaps.
    months = sorted(by_month)
    dates: list[str] = []
    if months:
        y, m = int(months[0][:4]), int(months[0][5:7])
        last = months[-1]
        while True:
            key = f"{y:04d}-{m:02d}-01"
            if key > last:
                break
            if start[:7] <= key[:7] <= end[:7]:
                dates.append(key)
            m += 1
            if m > 12:
                y, m = y + 1, 1
    empty = (None, None, None)
    vars_ = {
        "lwe_thickness": [by_month.get(d, empty)[0] for d in dates],
        "lwe_thickness_point": [by_month.get(d, empty)[2] for d in dates],
    }
    units = {"lwe_thickness": "cm (anomaly vs 2004-2009 mean)", "lwe_thickness_point": "cm (anomaly vs 2004-2009 mean)"}
    if unc:
        vars_["uncertainty"] = [by_month.get(d, empty)[1] for d in dates]
        units["uncertainty"] = "cm (1-sigma)"

    result = {
        "source": {**SOURCE, "years": f"{dates[0][:4]}-{dates[-1][:4]}"} if dates else SOURCE,
        "field_id": field.id,
        "dates": dates,
        "vars": vars_,
        "units": units,
        "meta": {
            "granule": granule,
            "box": {"lat": [sub_lats[0], sub_lats[-1]], "lon360": [lons[j0], lons[j1]], "cells": cell},
            "date_convention": "YYYY-MM-01 month key; JPL time stamps are mid-month",
            "caveat": "Native resolution ~300 km (3 deg mascons). Regional signal, not field-level.",
            "missing_months": sum(v is None for v in vars_["lwe_thickness"]),
        },
    }
    write_cache(NAME, field.id, result)
    return result


def fetch_from_netcdf(nc_path: str, field: Field, box_half_deg: float = BOX_HALF_DEG) -> dict:
    """Fallback when OPeNDAP is unavailable: read a downloaded granule with xarray (needs xarray + netCDF4 or
    h5netcdf, not stdlib). Download URL comes from CMR (RelatedUrls 'GET DATA', protected PO.DAAC archive):
    https://archive.podaac.earthdata.nasa.gov/podaac-ops-cumulus-protected/TELLUS_GRAC-GRFO_MASCON_CRI_GRID_RL06.3_V4/"""
    import numpy as np  # noqa: PLC0415  (optional dependency)
    import xarray as xr  # noqa: PLC0415  (optional dependency)

    ds = xr.open_dataset(nc_path)
    lon360 = field.lon % 360.0
    box = ds["lwe_thickness"].sel(lat=slice(field.lat - box_half_deg, field.lat + box_half_deg),
                                  lon=slice(lon360 - box_half_deg, lon360 + box_half_deg))
    weights = np.cos(np.deg2rad(box.lat))
    series = box.weighted(weights).mean(("lat", "lon"))
    dates = [f"{str(t)[:7]}-01" for t in series.time.values]
    result = {"source": SOURCE, "field_id": field.id, "dates": dates,
              "vars": {"lwe_thickness": [None if v != v else round(float(v), 3) for v in series.values]},
              "units": {"lwe_thickness": "cm (anomaly vs 2004-2009 mean)"},
              "meta": {"granule": os.path.basename(nc_path), "caveat": "~300 km mascons; regional signal only"}}
    write_cache(NAME, field.id, result)
    return result


if __name__ == "__main__":
    # Usage: python -m pipeline.sources.grace [field_id]
    args = sys.argv[1:]
    fields = [get_field(args[0])] if args else FIELDS
    for f in fields:
        ts = fetch(f)
        vals = [v for v in ts["vars"]["lwe_thickness"] if v is not None]
        print(f"{f.id}: {len(ts['dates'])} months {ts['dates'][0]}..{ts['dates'][-1]}, {len(vals)} with data, "
              f"latest {vals[-1] if vals else None} cm; box {ts['meta']['box']}")
