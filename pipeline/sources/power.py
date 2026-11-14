"""NASA POWER daily point data (Agroclimatology community). No key needed. Standard library only.

API docs:   https://power.larc.nasa.gov/docs/services/api/temporal/daily/
Parameters: https://power.larc.nasa.gov/api/system/manager/parameters?community=AG&temporal=daily

Variables written (TimeSeries "vars"):
    T2M, T2M_MAX, T2M_MIN, T2MDEW   degC     (MERRA-2, ~0.5 x 0.625 deg)
    PRECTOTCORR                      mm/day   (bias-corrected precipitation)
    RH2M                             %
    WS2M                             m/s
    ALLSKY_SFC_SW_DWN                MJ/m^2/day (CERES SYN1deg / FLASHFlux, ~1 deg)
    CLRSKY_SFC_SW_DWN                MJ/m^2/day
    GWETROOT                         0-1 fraction (root-zone soil wetness, NOT volumetric)
    EVLAND                           mm/day   (land evaporation, MERRA-2)
    et_actual_mm                     mm/day   (POWER EVPTRNS energy flux / 2.45 MJ/kg latent heat)
    et0_mm                           mm/day   (FAO-56 Penman-Monteith grass reference ET, computed here;
                                              POWER has no reference-ET parameter in the daily API)
    vpd_kpa                          kPa      (mean daily vapour pressure deficit, FAO-56 eq. 11-12 + RH2M)

Fill value -999 is converted to None. Dates are local solar time (time-standard=LST).
"""

from __future__ import annotations

import math
import sys
from datetime import date

from pipeline.common import http_get, log, source, write_cache
from pipeline.config import END_DATE, FIELDS, START_DATE, Field, get_field

NAME = "power"
NEEDS_CREDENTIALS: list[str] = []

# https://power.larc.nasa.gov/docs/services/api/temporal/daily/
API_URL = "https://power.larc.nasa.gov/api/temporal/daily/point"
DOCS_URL = "https://power.larc.nasa.gov/docs/"

PARAMETERS = [
    "T2M", "T2M_MAX", "T2M_MIN", "T2MDEW", "PRECTOTCORR", "RH2M", "WS2M",
    "ALLSKY_SFC_SW_DWN", "CLRSKY_SFC_SW_DWN", "GWETROOT", "EVLAND", "EVPTRNS",
]  # 12 of the 20-parameter limit per point request

FILL = -999.0
LATENT_HEAT_MJ_PER_KG = 2.45  # FAO-56, at ~20 degC

SOURCE = source(
    dataset="NASA POWER daily (Agroclimatology)",
    provider="NASA",
    url=DOCS_URL,
    years="2000-2025",
    resolution="0.5 x 0.625 deg (meteorology), 1 deg (solar)",
)


def _ymd(d: str) -> str:
    return d.replace("-", "")


def _num(v) -> float | None:
    if v is None:
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    if f <= FILL + 1e-6 or not math.isfinite(f):
        return None
    return f


# ------------------------------------------------------------------ FAO-56 helpers

def _es(t: float) -> float:
    """Saturation vapour pressure (kPa), FAO-56 eq. 11."""
    return 0.6108 * math.exp(17.27 * t / (t + 237.3))


def fao56_et0(tmax: float | None, tmin: float | None, rh: float | None, u2: float | None,
              rs: float | None, rso: float | None, tdew: float | None, elev_m: float,
              lat_deg: float, doy: int) -> float | None:
    """Daily FAO-56 Penman-Monteith grass reference ET (mm/day). Returns None if inputs are missing.

    ea from dew point (eq. 14) when available, else from mean RH (eq. 19). Rso is taken from POWER clear-sky
    radiation when present, else eq. 37 (0.75 + 2e-5 z) Ra. G = 0 for daily steps."""
    if None in (tmax, tmin, u2, rs) or (tdew is None and rh is None):
        return None
    tmean = (tmax + tmin) / 2.0
    p = 101.3 * ((293.0 - 0.0065 * elev_m) / 293.0) ** 5.26          # eq. 7, kPa
    gamma = 0.000665 * p                                               # eq. 8
    delta = 4098.0 * _es(tmean) / (tmean + 237.3) ** 2                 # eq. 13
    es = (_es(tmax) + _es(tmin)) / 2.0                                 # eq. 12
    ea = _es(tdew) if tdew is not None else rh / 100.0 * es            # eq. 14 / 19
    ea = min(ea, es)
    # Extraterrestrial radiation Ra (eq. 21-25)
    phi = math.radians(lat_deg)
    dr = 1 + 0.033 * math.cos(2 * math.pi * doy / 365)
    dec = 0.409 * math.sin(2 * math.pi * doy / 365 - 1.39)
    ws = math.acos(max(-1.0, min(1.0, -math.tan(phi) * math.tan(dec))))
    ra = (24 * 60 / math.pi) * 0.0820 * dr * (
        ws * math.sin(phi) * math.sin(dec) + math.cos(phi) * math.cos(dec) * math.sin(ws))
    if rso is None or rso <= 0:
        rso = (0.75 + 2e-5 * elev_m) * ra                              # eq. 37
    rns = (1 - 0.23) * rs                                              # eq. 38
    sigma = 4.903e-9
    tk4 = ((tmax + 273.16) ** 4 + (tmin + 273.16) ** 4) / 2.0
    ratio = min(rs / rso, 1.0) if rso > 0 else 0.5
    rnl = sigma * tk4 * (0.34 - 0.14 * math.sqrt(max(ea, 0.0))) * (1.35 * ratio - 0.35)  # eq. 39
    rn = rns - rnl
    et0 = (0.408 * delta * rn + gamma * (900.0 / (tmean + 273.0)) * u2 * (es - ea)) / (
        delta + gamma * (1 + 0.34 * u2))                               # eq. 6
    return round(max(et0, 0.0), 2)


def vpd_kpa(tmax: float | None, tmin: float | None, rh: float | None) -> float | None:
    if None in (tmax, tmin, rh):
        return None
    es = (_es(tmax) + _es(tmin)) / 2.0
    return round(max(es * (1 - rh / 100.0), 0.0), 3)


# ------------------------------------------------------------------ fetch

def fetch(field: Field, start: str = START_DATE, end: str = END_DATE) -> dict:
    params = {
        "parameters": ",".join(PARAMETERS),
        "community": "AG",
        "longitude": f"{field.lon:.4f}",
        "latitude": f"{field.lat:.4f}",
        "start": _ymd(start),
        "end": _ymd(end),
        "format": "JSON",
        "time-standard": "LST",
    }
    # NASA POWER Daily API: https://power.larc.nasa.gov/docs/services/api/temporal/daily/
    resp = http_get(API_URL, params=params, timeout=180,
                    cache_key=f"power/{field.id}_{_ymd(start)}_{_ymd(end)}.json")
    props = resp.get("properties", {}).get("parameter", {})
    if not props:
        raise RuntimeError(f"POWER returned no data for {field.id}: {resp.get('messages') or resp}")
    coords = resp.get("geometry", {}).get("coordinates", [field.lon, field.lat, 0.0])
    elev = float(coords[2]) if len(coords) > 2 and coords[2] is not None else 0.0
    units_meta = resp.get("parameters", {})

    keys = sorted(next(iter(props.values())).keys())  # "YYYYMMDD"
    dates = [f"{k[:4]}-{k[4:6]}-{k[6:]}" for k in keys]
    raw = {p: [_num(props.get(p, {}).get(k)) for k in keys] for p in PARAMETERS}

    out_vars: dict[str, list] = {p: raw[p] for p in PARAMETERS if p != "EVPTRNS"}
    units = {p: units_meta.get(p, {}).get("units", "") for p in PARAMETERS if p != "EVPTRNS"}
    units["GWETROOT"] = "fraction (0-1)"

    out_vars["et_actual_mm"] = [None if v is None else round(v / LATENT_HEAT_MJ_PER_KG, 2)
                                for v in raw["EVPTRNS"]]
    units["et_actual_mm"] = "mm/day"

    et0, vpd = [], []
    for i, d in enumerate(dates):
        doy = date.fromisoformat(d).timetuple().tm_yday
        et0.append(fao56_et0(raw["T2M_MAX"][i], raw["T2M_MIN"][i], raw["RH2M"][i], raw["WS2M"][i],
                             raw["ALLSKY_SFC_SW_DWN"][i], raw["CLRSKY_SFC_SW_DWN"][i], raw["T2MDEW"][i],
                             elev, field.lat, doy))
        vpd.append(vpd_kpa(raw["T2M_MAX"][i], raw["T2M_MIN"][i], raw["RH2M"][i]))
    out_vars["et0_mm"] = et0
    units["et0_mm"] = "mm/day"
    out_vars["vpd_kpa"] = vpd
    units["vpd_kpa"] = "kPa"

    result = {
        "source": {**SOURCE, "years": f"{dates[0][:4]}-{dates[-1][:4]}"} if dates else SOURCE,
        "field_id": field.id,
        "dates": dates,
        "vars": out_vars,
        "units": units,
        "meta": {
            "api_version": resp.get("header", {}).get("api", {}).get("version"),
            "time_standard": "LST",
            "grid_elevation_m": elev,
            "notes": "et0_mm is FAO-56 Penman-Monteith computed from POWER inputs; "
                     "et_actual_mm = EVPTRNS / 2.45. GWETROOT is relative wetness, not volumetric.",
        },
    }
    write_cache(NAME, field.id, result)
    return result


def _summary(ts: dict) -> str:
    n = len(ts["dates"])
    parts = [f"{ts['field_id']}: {n} days {ts['dates'][0] if n else '-'}..{ts['dates'][-1] if n else '-'}"]
    for v in ("T2M_MAX", "T2M_MIN", "PRECTOTCORR", "et0_mm"):
        vals = [x for x in ts["vars"].get(v, []) if x is not None]
        if vals:
            parts.append(f"{v} mean {sum(vals) / len(vals):.2f} ({len(vals)} valid)")
    return "; ".join(parts)


if __name__ == "__main__":
    # Usage: python -m pipeline.sources.power [field_id] [start YYYY-MM-DD] [end YYYY-MM-DD]
    args = sys.argv[1:]
    fields = [get_field(args[0])] if args else FIELDS
    s = args[1] if len(args) > 1 else START_DATE
    e = args[2] if len(args) > 2 else END_DATE
    for f in fields:
        log(f"[power] fetching {f.id} {s}..{e}")
        print(_summary(fetch(f, s, e)))
