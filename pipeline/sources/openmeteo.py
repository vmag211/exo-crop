"""Open-Meteo 16-day forecast (no API key). Inputs for the F5 planting model, plus a frozen snapshot
for the offline demo (data/forecast/<field_id>.json).

API docs (variable names verified 2026-11-14): https://open-meteo.com/en/docs
Licence (verified 2026-11-14): https://open-meteo.com/en/licence
    API data are CC BY 4.0. Attribution: a link "Weather data by Open-Meteo.com" to https://open-meteo.com/
    wherever the data are shown.

Notes from a live test (union-corn, 2026-11-14):
    * daily variables cover all 16 days;
    * hourly soil moisture (best-match model, GFS/ICON-backed) only covers about the first 7.8 days and is
      null after that, so the daily soil-moisture means here are None for the later days. The model must
      treat soil moisture beyond day ~8 as missing (or roll the bucket forward with rain - ET0).
    * past_days (0-92) can prepend recent observed-model days; we request PAST_DAYS so the bucket starts
      from a known state.

Standard library only.
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone

from pipeline.common import http_get, log, read_cache, source, write_cache, write_data
from pipeline.config import DATA_DIR, END_DATE, FIELDS, START_DATE, Field, get_field

API_URL = "https://api.open-meteo.com/v1/forecast"  # https://open-meteo.com/en/docs
DOCS_URL = "https://open-meteo.com/en/docs"
LICENCE_URL = "https://open-meteo.com/en/licence"
ATTRIBUTION = "Weather data by Open-Meteo.com, CC BY 4.0"
ATTRIBUTION_URL = "https://open-meteo.com/"

SOURCE: dict = source(
    dataset="Open-Meteo weather forecast (16 days)",
    provider="Open-Meteo",
    url=DOCS_URL,
    years="forecast",
    resolution="best-match model, 1-25 km",
)
NEEDS_CREDENTIALS: list[str] = []

FORECAST_DAYS = 16  # API maximum (docs: forecast_days 0-16)
PAST_DAYS = 7       # docs: past_days 0-92

DAILY_VARS = [
    "precipitation_sum",               # mm, rain + showers + snowfall
    "precipitation_probability_max",   # %
    "et0_fao_evapotranspiration",      # mm, FAO-56 reference ET
    "temperature_2m_max",              # deg C
    "temperature_2m_min",              # deg C
]
# Hourly volumetric soil moisture layers (m3/m3). Root zone for field crops ~ top 81 cm.
SOIL_LAYERS: dict[str, tuple[float, float]] = {
    "soil_moisture_0_to_1cm": (0, 1),
    "soil_moisture_1_to_3cm": (1, 3),
    "soil_moisture_3_to_9cm": (3, 9),
    "soil_moisture_9_to_27cm": (9, 27),
    "soil_moisture_27_to_81cm": (27, 81),
}


def _request(field: Field, forecast_days: int, past_days: int) -> dict:
    params = {
        "latitude": f"{field.lat:.4f}",
        "longitude": f"{field.lon:.4f}",
        "daily": ",".join(DAILY_VARS),
        "hourly": ",".join(SOIL_LAYERS),
        "forecast_days": forecast_days,
        "past_days": past_days,
        "timezone": "auto",
    }
    # Cache per field per UTC day: re-runs on the same day are offline, a new day fetches a fresh forecast.
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    # Source: Open-Meteo Forecast API, https://api.open-meteo.com/v1/forecast (docs https://open-meteo.com/en/docs)
    return http_get(API_URL, params=params, cache_key=f"openmeteo/{field.id}/{today}.json", timeout=60)


def _daily_soil(hourly: dict) -> tuple[list[str], dict[str, list[float | None]]]:
    """Aggregate hourly soil moisture to daily means per layer, plus a thickness-weighted 0-81 cm root-zone
    mean. A day is None unless at least 12 hourly values exist."""
    times: list[str] = hourly.get("time") or []
    days: list[str] = []
    buckets: dict[str, dict[str, list[float]]] = {}
    for i, t in enumerate(times):
        d = t[:10]
        if d not in buckets:
            buckets[d] = {k: [] for k in SOIL_LAYERS}
            days.append(d)
        for k in SOIL_LAYERS:
            v = (hourly.get(k) or [None] * len(times))[i]
            if v is not None:
                buckets[d][k].append(float(v))

    out: dict[str, list[float | None]] = {k: [] for k in SOIL_LAYERS}
    out["soil_moisture_root_0_to_81cm"] = []
    total = sum(b - a for a, b in SOIL_LAYERS.values())
    for d in days:
        means: dict[str, float | None] = {}
        for k, vals in buckets[d].items():
            means[k] = round(sum(vals) / len(vals), 4) if len(vals) >= 12 else None
            out[k].append(means[k])
        if all(means[k] is not None for k in SOIL_LAYERS):
            root = sum(means[k] * (b - a) for k, (a, b) in SOIL_LAYERS.items()) / total  # type: ignore[operator]
            out["soil_moisture_root_0_to_81cm"].append(round(root, 4))
        else:
            out["soil_moisture_root_0_to_81cm"].append(None)
    return days, out


def fetch(field: Field, start: str = START_DATE, end: str = END_DATE,
          forecast_days: int = FORECAST_DAYS, past_days: int = PAST_DAYS) -> dict:
    """Fetch the current forecast as a TimeSeries (daily). start/end are ignored: a forecast always starts
    today (minus past_days). Extra keys: fetchedAt, timezone, attribution, attributionUrl, licenceUrl,
    forecastStart (first non-past date), soilMoistureLastDate.

    If the network call fails, falls back to the frozen snapshot in data/forecast/<id>.json (offline demo)."""
    fetched_at = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    try:
        raw = _request(field, forecast_days, past_days)
    except Exception as e:  # network down: use the frozen snapshot if we have one
        snap = load_snapshot(field.id)
        if snap is not None:
            log(f"[openmeteo] {field.id}: live fetch failed ({e}); using snapshot from {snap.get('fetchedAt')}")
            write_cache("openmeteo", field.id, snap)
            return snap
        raise

    if raw.get("error"):
        raise RuntimeError(f"Open-Meteo error for {field.id}: {raw.get('reason')}")

    daily = raw.get("daily") or {}
    dates: list[str] = list(daily.get("time") or [])
    vars_: dict[str, list[float | None]] = {v: list(daily.get(v) or [None] * len(dates)) for v in DAILY_VARS}
    units: dict[str, str] = {v: (raw.get("daily_units") or {}).get(v, "") for v in DAILY_VARS}

    soil_days, soil = _daily_soil(raw.get("hourly") or {})
    index = {d: i for i, d in enumerate(soil_days)}
    for k, series in soil.items():
        vars_[k] = [series[index[d]] if d in index else None for d in dates]
        units[k] = "m3/m3"

    forecast_start = dates[past_days] if len(dates) > past_days else (dates[0] if dates else None)
    sm_dates = [d for d, v in zip(dates, vars_["soil_moisture_root_0_to_81cm"]) if v is not None]

    result = {
        "source": SOURCE,
        "field_id": field.id,
        "dates": dates,
        "vars": vars_,
        "units": units,
        "fetchedAt": fetched_at,
        "timezone": raw.get("timezone"),
        "gridLat": raw.get("latitude"),
        "gridLon": raw.get("longitude"),
        "elevation": raw.get("elevation"),
        "pastDays": past_days,
        "forecastDays": forecast_days,
        "forecastStart": forecast_start,
        "soilMoistureLastDate": sm_dates[-1] if sm_dates else None,
        "attribution": ATTRIBUTION,
        "attributionUrl": ATTRIBUTION_URL,
        "licenceUrl": LICENCE_URL,
    }
    write_cache("openmeteo", field.id, result)
    return result


def snapshot_path(field_id: str):
    return DATA_DIR / "forecast" / f"{field_id}.json"


def load_snapshot(field_id: str) -> dict | None:
    """Frozen forecast from data/forecast/<id>.json, or None."""
    p = snapshot_path(field_id)
    if not p.exists():
        return None
    return json.loads(p.read_text(encoding="utf-8"))


def save_snapshot(field: Field | str, result: dict | None = None) -> str:
    """Freeze the forecast to data/forecast/<field_id>.json for the offline demo. Uses `result` if given,
    else the cached fetch from today, else fetches live. Returns the written path."""
    if isinstance(field, str):
        field = get_field(field)
    if result is None:
        cached = read_cache("openmeteo", field.id)
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        if cached and str(cached.get("fetchedAt", "")).startswith(today):
            result = cached
        else:
            result = fetch(field)
    return str(write_data(f"forecast/{field.id}.json", result))


def _summary(r: dict) -> str:
    v = r["vars"]
    fs = r.get("forecastStart")
    i0 = r["dates"].index(fs) if fs in r["dates"] else 0
    rain = sum(x for x in v["precipitation_sum"][i0:i0 + 7] if x is not None)
    rain16 = sum(x for x in v["precipitation_sum"][i0:] if x is not None)
    sm = [x for x in v["soil_moisture_root_0_to_81cm"][:i0 + 1] if x is not None]
    return (f"{r['field_id']}: {r['dates'][0]}..{r['dates'][-1]} ({len(r['dates'])} days, tz {r.get('timezone')}), "
            f"rain next 7d {rain:.1f} mm, next {len(r['dates']) - i0}d {rain16:.1f} mm, "
            f"root-zone SM today {sm[-1] if sm else 'n/a'} m3/m3, SM through {r.get('soilMoistureLastDate')}")


if __name__ == "__main__":
    # Usage: python -m pipeline.sources.openmeteo [field_id ...] [--snapshot]
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    do_snapshot = "--snapshot" in sys.argv
    targets = [get_field(a) for a in args] if args else FIELDS
    for f in targets:
        res = fetch(f)
        print(_summary(res))
        if do_snapshot:
            print(f"  snapshot -> {save_snapshot(f, res)}")
