"""Planting calendar (F5): build the `Planting` object of docs/prd-frontend.md section 6.

Runs with the standard library only. Uses the trained model (train.py) when scikit-learn and
pipeline/model/artifacts/planting_model.joblib are both available, else the analog baseline.

    build_planting(field, series, forecast, start_date=None, crop=None, soil=None) -> dict

series   : {"rain": TimeSeries, "sm": TimeSeries, "met": TimeSeries | None, "soil": dict | None}
           (aliases "precip", "soil_moisture", "power", "ssurgo" also accepted), or one
           merged TimeSeries that carries every variable.
forecast : Open-Meteo daily response, e.g. from
           https://api.open-meteo.com/v1/forecast?latitude=..&longitude=..&daily=
           precipitation_sum,temperature_2m_max,et0_fao_evapotranspiration,
           vapour_pressure_deficit_max&forecast_days=16  (docs: https://open-meteo.com/en/docs)
           or a TimeSeries with the same variables, or None.
soil     : SSURGO static dict with available water storage, e.g. aws0100wta (cm, 0-100 cm)
           from Soil Data Access (https://sdmdataaccess.nrcs.usda.gov/). Default 150 mm.

How the daily risk is made (every constant below is a tunable default):
  1. History risk: P(dry spell >= 10 d, < 1 mm/d, starting within 30 d) from the model on the
     last 60 days, or the analog baseline (share of past years whose sowing triggers within
     +/- 7 days of this date were false starts).
  2. Forecast risk: the forecast covers part of the 30-day window. A complete >= 10-day dry
     run in it -> FC_DRY_SPELL_P; a dry run still going at the forecast's end raises risk in
     proportion to its length; otherwise only the unseen part of the window keeps the
     history risk (history * unseen_days / 30).
  3. Blend: risk = (1 - a) * history + a * forecast, a = FORECAST_WEIGHT, fading linearly to
     FORECAST_WEIGHT_MIN as fewer forecast days follow the sowing day (rain skill decays
     with lead time). This blend is a heuristic, not trained.
  4. Dry seedbed: if the projected root-zone water is under the plant line, the seed may not
     sprout before the dry spell, so risk is floored at DRY_SEEDBED_FLOOR.
Levels: low < 0.20 <= medium < 0.35 <= high. The base rate of false starts in our data is
roughly 0.1-0.3, so "low" means clearly below the usual risk and "high" means clearly above.
"""

from __future__ import annotations

import json
import math
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from pipeline.model.baseline import AnalogBaseline
from pipeline.model.dataset import (DEFAULT_PARAMS, ET0_ALIASES, RAIN_ALIASES, SM_ALIASES,
                                    TMAX_ALIASES, VPD_ALIASES, Frame, Params, align,
                                    build_samples, climatological_onset_doy, feature_vector,
                                    features, find_var, is_trigger, percentile, rain_sum)

# ---------------------------------------------------------------- tunable defaults
DAYS = 14                      # calendar length (frontend contract)
LEVEL_MEDIUM = 0.20            # risk >= 0.20 -> medium
LEVEL_HIGH = 0.35              # risk >= 0.35 -> high
FORECAST_WEIGHT = 0.6          # weight on the forecast when >= 10 forecast days follow sowing
FORECAST_WEIGHT_MIN = 0.2      # weight when only 1 forecast day follows sowing
FC_DRY_SPELL_P = 0.85          # a full 10-day dry run in the forecast is not certain
DRY_SEEDBED_FLOOR = 0.25       # minimum risk when soil is below the plant line
DEFAULT_CAPACITY_MM = 150.0    # used when SSURGO is missing (typical Piedmont loam, 0-100 cm)
INFILTRATION = 0.8             # share of daily rain that enters the root zone (bucket model)
STALE_DAYS = 10                # observations older than this are replaced by an analog year
HOT_VPD_KPA = 2.0              # "hot, drying air" reason
HOT_TMAX_C = 33.0
# Monthly reference ET (mm/day) when the forecast has no et0. Rough values for the NC Piedmont
# (State Climate Office of NC, https://climate.ncsu.edu/) and a hot tropical lowland.
ET_DEFAULT = {"charlotte": [1.0, 1.5, 2.5, 3.5, 4.5, 5.0, 5.0, 4.5, 3.5, 2.5, 1.5, 1.0],
              "honduras": [5.0, 5.5, 6.0, 6.0, 5.0, 4.5, 4.5, 4.5, 4.0, 4.0, 4.5, 4.5]}
CROP_BY_SUFFIX = {"corn": "corn", "soy": "soybean", "wheat": "wheat"}

MODEL_DIR = Path(__file__).resolve().parent / "artifacts"


def level_for(risk: float) -> str:
    return "high" if risk >= LEVEL_HIGH else "medium" if risk >= LEVEL_MEDIUM else "low"


# ---------------------------------------------------------------- inputs

def _pick(series: dict, *keys: str):
    for k in keys:
        if series.get(k) is not None:
            return series[k]
    return None


def _split_series(series: dict) -> tuple[dict, dict | None, dict | None, dict | None]:
    if "vars" in series and "dates" in series:  # one merged TimeSeries
        return series, series, series, None
    rain = _pick(series, "rain", "precip", "imerg", "precipitation")
    sm = _pick(series, "sm", "soil_moisture", "smap", "rootzone")
    met = _pick(series, "met", "power", "weather")
    soil = _pick(series, "soil", "ssurgo")
    if rain is None:
        raise ValueError("series needs a 'rain' TimeSeries (or one merged TimeSeries)")
    return rain, sm, met, soil


def parse_forecast(forecast: dict | None) -> dict[date, dict[str, float | None]]:
    """Open-Meteo daily JSON or TimeSeries -> {date: {rain, tmax, vpd, et0}}."""
    if not forecast:
        return {}
    if "daily" in forecast:
        d = forecast["daily"]
        ts = {"dates": d.get("time", []), "vars": {k: v for k, v in d.items() if k != "time"}}
    else:
        ts = forecast
    out: dict[date, dict[str, float | None]] = {}
    cols = {k: find_var(ts, a) for k, a in (("rain", RAIN_ALIASES), ("tmax", TMAX_ALIASES),
                                             ("vpd", VPD_ALIASES), ("et0", ET0_ALIASES))}
    for i, ds in enumerate(ts.get("dates", [])):
        row = {k: (float(v[i]) if v is not None and i < len(v) and v[i] is not None else None)
               for k, v in cols.items()}
        out[date.fromisoformat(ds[:10])] = row
    return out


def capacity_mm(soil: dict | None) -> tuple[float, bool]:
    """SSURGO available water storage in mm, and whether it came from data."""
    if soil:
        flat = dict(soil)
        for k in ("properties", "ssurgo", "water"):
            if isinstance(soil.get(k), dict):
                flat.update(soil[k])
        for k in ("aws_mm", "awc_mm", "aws0100_mm", "aws0_100_mm", "water_holding_capacity_mm",
                  "capacity_mm", "awsMm"):
            if isinstance(flat.get(k), (int, float)) and flat[k] > 0:
                return float(flat[k]), True
        for k in ("aws0100wta", "aws0150wta", "aws_cm", "aws0100_cm"):  # SSURGO muaggatt, cm
            if isinstance(flat.get(k), (int, float)) and flat[k] > 0:
                return float(flat[k]) * 10.0, True
    return DEFAULT_CAPACITY_MM, False


# ---------------------------------------------------------------- extended frame

class _Scale:
    """Maps root-zone moisture (any units) to 0-1 of the site's range (5th-95th pct)."""

    def __init__(self, sm: list[float | None]):
        vals = [v for v in sm if v is not None]
        self.ok = len(vals) >= 30
        self.lo = percentile(vals, 5) if self.ok else 0.0
        self.hi = percentile(vals, 95) if self.ok else 1.0
        if self.hi <= self.lo:
            self.hi = self.lo + 1e-6

    def frac(self, v: float) -> float:
        return min(max((v - self.lo) / (self.hi - self.lo), 0.0), 1.0)

    def value(self, frac: float) -> float:
        return self.lo + min(max(frac, 0.0), 1.0) * (self.hi - self.lo)


def _shift_year(d: date, years: int) -> date:
    try:
        return d.replace(year=d.year - years)
    except ValueError:  # 29 Feb
        return d.replace(year=d.year - years, day=28)


def _extend(frame: Frame, fc: dict[date, dict], end: date, scale: _Scale,
            cap: float) -> tuple[Frame, dict[str, Any]]:
    """Extend the observed frame to `end`: forecast where available, else the same calendar
    day of the latest observed year (persistence analog); soil moisture is projected with a
    one-layer bucket across forecast days."""
    info = {"lastObs": frame.dates[-1], "analogDays": 0, "forecastDays": 0, "stale": False}
    last_sm = max((d for d, v in zip(frame.dates, frame.sm) if v is not None), default=None)
    dates, rain, sm = list(frame.dates), list(frame.rain), list(frame.sm)
    tmax, vpd = list(frame.tmax), list(frame.vpd)
    d = frame.dates[-1] + timedelta(days=1)
    while d <= end:
        dates.append(d)
        f = fc.get(d)
        shift = d.year - frame.dates[-1].year
        while _shift_year(d, shift) > frame.dates[-1]:
            shift += 1
        ana_i = frame.index_of(_shift_year(d, shift))
        if f is not None and f.get("rain") is not None:
            rain.append(f["rain"])
            tmax.append(f.get("tmax"))
            vpd.append(f.get("vpd"))
            info["forecastDays"] += 1
            prev = sm[-1]
            if prev is None:
                prev = frame.sm[ana_i] if ana_i is not None else scale.value(0.5)
            et = f.get("et0")
            if et is None:
                et = ET_DEFAULT.get(frame.region, ET_DEFAULT["charlotte"])[d.month - 1]
            w = scale.frac(prev) * cap
            w += f["rain"] * INFILTRATION - et * min(1.0, scale.frac(prev) / 0.5)  # FAO-56-like stress
            sm.append(scale.value(max(0.0, min(cap, w)) / cap))
        else:
            info["analogDays"] += 1
            if ana_i is None:
                rain.append(None); tmax.append(None); vpd.append(None); sm.append(None)
            else:
                rain.append(frame.rain[ana_i]); tmax.append(frame.tmax[ana_i])
                vpd.append(frame.vpd[ana_i]); sm.append(frame.sm[ana_i])
        d += timedelta(days=1)
    first_fc = min((x for x in fc if x > frame.dates[-1]), default=None)
    if last_sm is None or (first_fc and (first_fc - last_sm).days > STALE_DAYS) \
            or (not first_fc and (end - last_sm).days > STALE_DAYS + DAYS):
        info["stale"] = True
    return Frame(frame.point_id, frame.region, dates, rain, sm, tmax, vpd), info


# ---------------------------------------------------------------- model

def _load_model(model_dir: Path):
    path = model_dir / "planting_model.joblib"
    if not path.exists():
        return None, None
    try:
        import joblib  # needs scikit-learn installed to unpickle
        bundle = joblib.load(path)
    except Exception:
        return None, None
    card = None
    try:
        card = json.loads((model_dir / "model_card.json").read_text(encoding="utf-8"))
    except Exception:
        pass
    return bundle, card


def _model_risk(bundle, f: dict) -> float:
    import numpy as np
    x = np.array([[np.nan if v is None else v for v in feature_vector(f)]], dtype=float)
    return float(bundle["model"].predict_proba(x)[0, 1])


# ---------------------------------------------------------------- forecast component

def _forecast_component(rain_fc: list[float | None], hist: float, p: Params) -> tuple[float | None, str | None, int]:
    """rain_fc: forecast rain for the days after sowing. Returns (risk, reason, days seen)."""
    seen = []
    for v in rain_fc:
        if v is None:
            break
        seen.append(v)
    seen = seen[:p.horizon_days + p.dry_spell_days - 1]
    if not seen:
        return None, None, 0
    run = best = 0
    for j, v in enumerate(seen):
        run = run + 1 if v < p.dry_day_mm else 0
        if run >= p.dry_spell_days and j - run + 1 < p.horizon_days:
            return FC_DRY_SPELL_P, f"Forecast shows {run}+ dry days in a row after sowing", len(seen)
        best = max(best, run)
    tail = run  # dry run still going when the forecast ends
    unseen = max(0, p.horizon_days - len(seen))
    clear = hist * unseen / p.horizon_days
    if tail >= 3:
        boost = (FC_DRY_SPELL_P - clear) * min(tail, p.dry_spell_days) / p.dry_spell_days * 0.7
        return clear + max(0.0, boost), f"Forecast ends with {tail} dry days in a row", len(seen)
    wet = sum(seen[:7])
    reason = f"{wet:.0f} mm of rain forecast in the week after" if wet >= 10 else None
    return clear, reason, len(seen)


# ---------------------------------------------------------------- main entry

def default_crop(field) -> str:
    suffix = field.id.rsplit("-", 1)[-1]
    if suffix in CROP_BY_SUFFIX:
        return CROP_BY_SUFFIX[suffix]
    return "maize" if getattr(field, "region", "") == "honduras" else "corn"


def build_planting(field, series: dict, forecast: dict | None, start_date: str | date | None = None,
                   crop: str | None = None, soil: dict | None = None, model_dir: Path | None = None,
                   params: Params = DEFAULT_PARAMS, use_model: bool = True) -> dict[str, Any]:
    p = params
    rain_ts, sm_ts, met_ts, soil_in = _split_series(series)
    soil = soil or soil_in
    frame = align(field.id, field.region, rain_ts, sm_ts, met_ts)
    fc = parse_forecast(forecast)

    if start_date is None and forecast and forecast.get("forecastStart"):  # pipeline.sources.openmeteo
        start = date.fromisoformat(str(forecast["forecastStart"])[:10])
    elif start_date is None:
        start = min((d for d in fc if d >= date.today()), default=None) or date.today()
    else:
        start = start_date if isinstance(start_date, date) else date.fromisoformat(str(start_date)[:10])
    days = [start + timedelta(days=k) for k in range(DAYS)]

    cap, cap_from_data = capacity_mm(soil)
    scale = _Scale(frame.sm)
    hist_samples = build_samples(frame, p, triggers_only=False, all_months=True, with_features=False)
    baseline = AnalogBaseline().fit(hist_samples)
    onset = climatological_onset_doy(frame, p)
    vals = [v for v in frame.sm if v is not None]
    theta = percentile(vals, p.sm_percentile) if len(vals) >= 30 else None
    plant_line = scale.frac(theta) if theta is not None else 0.4

    ext, info = _extend(frame, fc, days[-1], scale, cap) if days[-1] > frame.dates[-1] \
        else (frame, {"forecastDays": 0, "analogDays": 0, "stale": False})

    bundle, card = _load_model(model_dir or MODEL_DIR) if use_model else (None, None)
    engine = "model" if bundle else "baseline"

    out_days = []
    for d in days:
        i = ext.index_of(d)
        reasons: list[str] = []
        # 1. history risk
        b = baseline.predict(d.timetuple().tm_yday)
        hist, hist_reason = b.risk, b.reason()
        if bundle is not None and i is not None:
            try:
                f = features(ext, i, onset, p)
                hist = _model_risk(bundle, f)
                hist_reason = f"Model gives a {hist:.0%} chance of a dry spell from the last 60 days"
            except Exception:
                engine = "baseline"
        # 2. forecast risk
        after = [fc[d + timedelta(days=k)]["rain"] if (d + timedelta(days=k)) in fc else None
                 for k in range(1, p.horizon_days + p.dry_spell_days)]
        fc_risk, fc_reason, seen = _forecast_component(after, hist, p)
        if fc_risk is None:
            risk = hist
        else:
            a = FORECAST_WEIGHT_MIN + (FORECAST_WEIGHT - FORECAST_WEIGHT_MIN) * min(seen, 10) / 10
            risk = (1 - a) * hist + a * fc_risk
        if fc_reason:
            reasons.append(fc_reason)
        # 3. seedbed
        sm_now = ext.sm[i] if i is not None else None
        frac = scale.frac(sm_now) if sm_now is not None else None
        if frac is not None and frac < plant_line:
            risk = max(risk, DRY_SEEDBED_FLOOR)
            reasons.append("Soil is too dry for seeds to sprout without rain")
        elif frac is not None:
            r7 = rain_sum(ext.rain, i, p.rain_window_days) if i is not None else None
            trig = i is not None and is_trigger(ext, i, theta, p)
            reasons.append("Soil is moist and recent rain is enough to sow" if trig
                           else "Soil is moist enough to sow"
                           + (f" ({r7:.0f} mm rain in the week before)" if r7 is not None else ""))
        if i is not None:
            hv = ext.vpd[i]
            ht = ext.tmax[i]
            if (hv is not None and hv >= HOT_VPD_KPA) or (ht is not None and ht >= HOT_TMAX_C):
                reasons.append("Hot, drying air will dry the seedbed fast")
        reasons.append(hist_reason)
        risk = round(min(max(risk, 0.0), 1.0), 2)
        out_days.append({"date": d.isoformat(), "risk": risk, "level": level_for(risk),
                         "reasons": reasons[:3]})

    best = min(out_days, key=lambda x: (x["risk"], x["date"]))
    i0 = ext.index_of(days[0])
    sm0 = ext.sm[i0] if i0 is not None else None
    fc_mm = sum((fc[d]["rain"] or 0.0) for d in days if d in fc)
    bucket = {"currentPct": round(100 * scale.frac(sm0)) if sm0 is not None else 0,
              "plantLinePct": round(100 * plant_line),
              "forecastMm": round(fc_mm, 1), "capacityMm": round(cap)}

    note = []
    if engine == "model" and card:
        m = card.get("metrics", {}).get(card.get("chosen", "mlp"), {})
        bss = m.get("brierSkillScore")
        note.append(f"Neural network trained on past seasons and tested on "
                    f"{card.get('split', {}).get('testYears', '2021-2025')}"
                    + (f": Brier skill {bss:+.2f} vs a past-seasons baseline." if bss is not None else "."))
    elif engine == "model":
        note.append("Neural network trained on past seasons of NASA rain and soil moisture.")
    else:
        note.append(f"Risk from {baseline_years(hist_samples)} past seasons of NASA rain data "
                    f"(similar dates, +/-7 days), adjusted with the Open-Meteo forecast.")
    note.append(f"Dry spell = {p.dry_spell_days}+ days under {p.dry_day_mm:g} mm within "
                f"{p.horizon_days} days of sowing.")
    if not fc:
        note.append("No forecast available, so risk uses past seasons only.")
    if info.get("stale"):
        note.append("Recent soil moisture is estimated from a similar past year.")
    if not cap_from_data:
        note.append(f"Soil water capacity assumed {DEFAULT_CAPACITY_MM:.0f} mm (no SSURGO data).")

    return {"crop": crop or default_crop(field), "days": out_days, "bestDate": best["date"],
            "bucket": bucket, "modelNote": " ".join(note)}


def baseline_years(samples: list[dict]) -> int:
    return len({s["year"] for s in samples})


def _snapshot(field_id: str) -> dict | None:
    """Frozen Open-Meteo snapshot for the offline demo (written by pipeline.sources.openmeteo)."""
    try:
        from pipeline.sources.openmeteo import load_snapshot
        return load_snapshot(field_id)
    except Exception:
        return None


if __name__ == "__main__":
    import sys
    from pipeline.common import read_cache, write_cache
    from pipeline.config import FIELDS, get_field
    targets = [get_field(a) for a in sys.argv[1:]] or FIELDS
    for fl in targets:
        rain = read_cache("imerg", fl.id)
        if rain is None:
            print(f"{fl.id}: no cached imerg data; run the source fetchers first")
            continue
        res = build_planting(fl, {"rain": rain, "sm": read_cache("smap", fl.id),
                                  "met": read_cache("power", fl.id), "soil": read_cache("ssurgo", fl.id)},
                             read_cache("openmeteo", fl.id) or _snapshot(fl.id))
        write_cache("planting", fl.id, res)
        print(f"{fl.id}: best {res['bestDate']}, levels "
              f"{''.join(x['level'][0] for x in res['days'])}, bucket {res['bucket']}")
