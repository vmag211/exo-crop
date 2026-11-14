"""CoCoRaHS daily precipitation from volunteer gauges near each Charlotte-area field, for checking GPM IMERG.

Access path: the Regional Climate Centers' ACIS web services (no key), which ingest CoCoRaHS daily reports.
    Docs:       https://www.rcc-acis.org/docs_webservices.html
    StnMeta:    https://data.rcc-acis.org/StnMeta   (stations in a bbox, with ids and valid date range)
    StnData:    https://data.rcc-acis.org/StnData   (daily series for one station)
In ACIS, station-id type 10 is the CoCoRaHS id: "NCUN0001 10" is CoCoRaHS station NC-UN-1 (its GHCN-D twin
is "US1NCUN0001 6"). Verified live on 2026-11-14 with
    StnMeta?bbox=-80.7,34.9,-80.4,35.1&elems=pcpn&meta=name,sids,ll,valid_daterange
    StnData?sid=NCUN0001 10&sdate=2024-07-01&edate=2024-07-10&elems=pcpn
Values are inches as strings: "T" trace, "M" missing, "S" included in a later accumulated total, and a
trailing "A" marks a multi-day accumulated total. For IMERG validation only single-day reports are kept
(trace -> 0.0; S and A -> None). The CoCoRaHS morning report (~7 am local) covers the previous 24 h; ACIS
dates it on the observation day, so it lines up with IMERG of the PREVIOUS calendar day (shift when comparing).

Human-facing per-station pages (for source chips): https://dex.cocorahs.org/stations/<ID>/obs-tables
CoCoRaHS home: https://www.cocorahs.org/ViewData/  (no documented bulk-export API there, hence ACIS).

Standard library only.
"""

from __future__ import annotations

import math
import sys
from datetime import date

from pipeline.common import http_get, source, write_cache
from pipeline.config import END_DATE, FIELDS, START_DATE, Field, get_field

ACIS_BASE = "https://data.rcc-acis.org"  # https://www.rcc-acis.org/docs_webservices.html
DEX_STATION_URL = "https://dex.cocorahs.org/stations/{sid}/obs-tables"

SOURCE: dict = source(
    dataset="CoCoRaHS daily precipitation (via RCC-ACIS)",
    provider="CoCoRaHS",
    url="https://www.cocorahs.org/",
    years="1998-present",
    resolution="point gauges",
)
NEEDS_CREDENTIALS: list[str] = []
REGIONS: list[str] = ["charlotte"]  # CoCoRaHS covers the US/Canada/Bahamas; not Honduras

MM_PER_INCH = 25.4
RADIUS_KM = 20.0
MAX_STATIONS = 5
MIN_YEARS = 2.0  # skip stations with under ~2 years of record


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def acis_to_cocorahs_id(acis_id: str) -> str:
    """'NCUN0001' -> 'NC-UN-1' (state, county code, station number)."""
    st, co, num = acis_id[:2], acis_id[2:4], acis_id[4:]
    return f"{st}-{co}-{int(num)}" if num.isdigit() else acis_id


def parse_value(raw: str) -> float | None:
    """ACIS pcpn string (inches) -> mm, or None for missing / accumulated."""
    s = (raw or "").strip()
    if s in ("", "M", "S") or s.endswith("A"):
        return None
    if s == "T":
        return 0.0
    try:
        return round(float(s) * MM_PER_INCH, 2)
    except ValueError:
        return None


def find_stations(field: Field, start: str, end: str, radius_km: float = RADIUS_KM,
                  max_stations: int = MAX_STATIONS) -> list[dict]:
    """Nearest CoCoRaHS stations to the field whose precipitation record overlaps start..end."""
    dlat = radius_km / 111.0
    dlon = radius_km / (111.0 * math.cos(math.radians(field.lat)))
    bbox = f"{field.lon - dlon:.4f},{field.lat - dlat:.4f},{field.lon + dlon:.4f},{field.lat + dlat:.4f}"
    params = {"bbox": bbox, "elems": "pcpn", "meta": "name,sids,ll,valid_daterange", "output": "json"}
    # Source: RCC-ACIS StnMeta, https://data.rcc-acis.org/StnMeta (docs https://www.rcc-acis.org/docs_webservices.html)
    meta = http_get(f"{ACIS_BASE}/StnMeta", params=params,
                    cache_key=f"cocorahs/stnmeta_{field.id}_{radius_km:g}km.json")
    span_years = (date.fromisoformat(end) - date.fromisoformat(start)).days / 365.25
    min_years = min(MIN_YEARS, 0.5 * span_years)  # short test windows still find stations
    out: list[dict] = []
    for m in meta.get("meta", []):
        acis_id = next((s.split()[0] for s in m.get("sids", []) if s.endswith(" 10")), None)
        if not acis_id or not m.get("ll"):
            continue
        rng = (m.get("valid_daterange") or [[]])[0]
        if len(rng) != 2:
            continue
        rs, re_ = rng
        if re_ < start or rs > end:
            continue
        years = (date.fromisoformat(min(re_, end)) - date.fromisoformat(max(rs, start))).days / 365.25
        if years < min_years:
            continue
        lon, lat = m["ll"]
        dist = _haversine_km(field.lat, field.lon, lat, lon)
        if dist > radius_km:  # bbox corners reach further than the radius
            continue
        sid = acis_to_cocorahs_id(acis_id)
        out.append({
            "id": sid, "acisId": acis_id, "name": m.get("name"), "lat": lat, "lon": lon,
            "distanceKm": round(dist, 2),
            "validFrom": rs, "validTo": re_, "url": DEX_STATION_URL.format(sid=sid),
        })
    out.sort(key=lambda s: s["distanceKm"])
    return out[:max_stations]


def station_series(acis_id: str, start: str, end: str) -> dict[str, float | None]:
    """{date: mm or None} for one station."""
    params = {"sid": f"{acis_id} 10", "sdate": start, "edate": end, "elems": "pcpn", "output": "json"}
    # Source: RCC-ACIS StnData, https://data.rcc-acis.org/StnData (docs https://www.rcc-acis.org/docs_webservices.html)
    resp = http_get(f"{ACIS_BASE}/StnData", params=params, timeout=120,
                    cache_key=f"cocorahs/stndata_{acis_id}_{start}_{end}.json")
    if "error" in resp:
        raise RuntimeError(f"ACIS StnData error for {acis_id}: {resp['error']}")
    return {row[0]: parse_value(row[1]) for row in resp.get("data", [])}


def fetch(field: Field, start: str = START_DATE, end: str = END_DATE) -> dict:
    """TimeSeries of daily gauge precipitation (mm) for the nearest CoCoRaHS stations.

    vars: "<station id>" per station, "nearest" (closest station reporting that day) and "mean" (mean of
    reporting stations). Extra keys: stations (metadata incl. distance), coverage (share of days reported)."""
    stations = find_stations(field, start, end)
    if not stations:
        result = {"source": SOURCE, "field_id": field.id, "dates": [], "vars": {}, "units": {},
                  "stations": [], "note": f"No CoCoRaHS stations within {RADIUS_KM:g} km"}
        write_cache("cocorahs", field.id, result)
        return result

    series = {s["id"]: station_series(s["acisId"], start, end) for s in stations}
    dates = sorted({d for ser in series.values() for d in ser})
    vars_: dict[str, list[float | None]] = {sid: [ser.get(d) for d in dates] for sid, ser in series.items()}

    order = [s["id"] for s in stations]  # nearest first
    nearest, mean = [], []
    for i in range(len(dates)):
        vals = [vars_[sid][i] for sid in order if vars_[sid][i] is not None]
        nearest.append(vals[0] if vals else None)
        mean.append(round(sum(vals) / len(vals), 2) if vals else None)
    vars_["nearest"], vars_["mean"] = nearest, mean

    for s in stations:
        col = vars_[s["id"]]
        s["coverage"] = round(sum(v is not None for v in col) / len(col), 3) if col else 0.0

    result = {
        "source": SOURCE,
        "field_id": field.id,
        "dates": dates,
        "vars": vars_,
        "units": {k: "mm/day" for k in vars_},
        "stations": stations,
        "note": "CoCoRaHS ~7 am report covers the previous 24 h; compare with IMERG of the previous day.",
    }
    write_cache("cocorahs", field.id, result)
    return result


if __name__ == "__main__":
    # Usage: python -m pipeline.sources.cocorahs [field_id] [start] [end]
    args = sys.argv[1:]
    targets = [get_field(args[0])] if args else [f for f in FIELDS if f.region in REGIONS]
    s_, e_ = (args[1] if len(args) > 1 else START_DATE), (args[2] if len(args) > 2 else END_DATE)
    for f in targets:
        r = fetch(f, s_, e_)
        reported = sum(v is not None for v in r["vars"].get("mean", []))
        print(f"{f.id}: {len(r['stations'])} stations, {len(r['dates'])} days, {reported} with a report")
        for s in r["stations"]:
            print(f"  {s['id']:<10} {s['name']:<28} {s['distanceKm']:>6} km  {s['validFrom']}..{s['validTo']}"
                  f"  coverage {s['coverage']:.0%}")
