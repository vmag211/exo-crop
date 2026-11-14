"""Training samples for the planting-risk model. Standard library only.

Question the model answers: "If I sow on this day, what is the chance of a damaging dry
spell (>= 10 consecutive days with < 1 mm/day) starting within 30 days?"

Inputs are pipeline TimeSeries dicts (see pipeline/common.py):
  rain  : daily precipitation in mm/day, e.g. GPM IMERG Final daily
          (https://disc.gsfc.nasa.gov/datasets/GPM_3IMERGDF_07/summary)
  sm    : root-zone soil moisture, e.g. SMAP L4 sm_rootzone in m3/m3, 2015-03-31 onward
          (https://nsidc.org/data/spl4smgp), or NASA POWER GWETROOT (0-1, 1981 onward,
          https://power.larc.nasa.gov/docs/services/api/temporal/daily/) for a longer record
  met   : optional, daily max temperature (degC) and VPD (kPa), e.g. NASA POWER T2M_MAX
          with VPD derived from T2M/RH2M, or Open-Meteo for the forecast window

Every threshold below is a tunable default. Literature notes:
  * Sowing trigger (rain): agronomic onset definitions use a cumulative rain amount over a
    short window, e.g. 20 mm in 3 days (Sivakumar 1988, Agric. For. Meteorol. 42:295-305;
    Stern, Dennett & Garbutt 1981, Agric. Meteorol. 24:177-194). We use 20 mm over 7 days
    (the task's 7-day window), which is looser and better suited to a soil-moisture check.
  * Sowing trigger (soil): SMAP and POWER are on different scales, so the moisture threshold
    is a site percentile (default 40th) of the point's own record, not an absolute m3/m3.
  * False start / dry spell: a dry spell of >= 7-10 days within 30 days of onset is the
    classic "false start" (Sivakumar 1988; Marteau et al. 2011, Agric. For. Meteorol.
    151:1356-1369). The 1 mm wet-day threshold matches the ETCCDI CDD index
    (https://etccdi.pacificclimate.org/list_27_indices.shtml).
  * Honduras: the Central American mid-summer drought ("canicula", July-August;
    Magana, Amador & Medina 1999, J. Climate 12:1577-1588) is the main false-start driver for
    the primera season. Planting months are restricted per region accordingly.
  * Soil temperature (e.g. NC State corn guidance of >= 50 degF) is NOT modelled here.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field as dc_field
from datetime import date, timedelta
from typing import Any, Iterable

# ---------------------------------------------------------------- tunable defaults


@dataclass(frozen=True)
class Params:
    rain_window_days: int = 7          # trigger window for cumulative rain
    rain_trigger_mm: float = 20.0      # R: 7-day rain >= R (Sivakumar 1988 uses 20 mm / 3 d)
    sm_percentile: float = 40.0        # theta: root-zone moisture >= this site percentile
    dry_day_mm: float = 1.0            # a "dry day" has < 1 mm (ETCCDI)
    dry_spell_days: int = 10           # damaging dry spell length
    horizon_days: int = 30             # dry spell must START within this many days after sowing
    history_days: int = 60             # look-back used for features
    # Feature windows (days back from the sowing day, [start, end) ), most recent first.
    windows: tuple[tuple[int, int], ...] = ((0, 7), (7, 14), (14, 30), (30, 60))
    # Restrict samples to plausible planting months per region (None = all months).
    planting_months: dict[str, tuple[int, ...]] = dc_field(default_factory=lambda: {
        "charlotte": (3, 4, 5, 6, 9, 10, 11),   # corn/soy spring, small grains autumn (NC State)
        "honduras": (4, 5, 6, 8, 9),            # primera (May-Jun) and postrera (Aug-Sep)
    })
    # First day of the season used for the climatological onset (day of year).
    season_start_doy: dict[str, int] = dc_field(default_factory=lambda: {
        "charlotte": 60,   # 1 Mar
        "honduras": 105,   # 15 Apr (primera onset is typically mid-May)
    })


DEFAULT_PARAMS = Params()

# Variable-name aliases, so we work whichever names the source agents chose.
RAIN_ALIASES = ("precip_mm", "rain_mm", "precipitation", "precipitation_sum", "precip",
                "prcp", "rain", "PRECTOTCORR", "imerg_precip")
SM_ALIASES = ("rootzone_sm", "sm_rootzone", "soil_moisture_rootzone", "rootzone",
              "sm_rz", "root_zone_sm", "GWETROOT", "soil_moisture")
TMAX_ALIASES = ("tmax_c", "tmax", "T2M_MAX", "temperature_2m_max", "t2m_max")
VPD_ALIASES = ("vpd_kpa", "vpd", "vapour_pressure_deficit_max", "VPD", "vpd_max")
ET0_ALIASES = ("et0_mm", "et0", "et0_fao_evapotranspiration", "EVPTRNS", "ref_et")

FEATURE_NAMES: list[str] = []  # filled below so train.py and planting.py share one order


def _build_feature_names(p: Params = DEFAULT_PARAMS) -> list[str]:
    names = []
    for a, b in p.windows:
        names.append(f"rain_sum_{a}_{b}")
    for a, b in p.windows:
        names.append(f"sm_mean_{a}_{b}")
    names += ["sm_now", "sm_trend_14", "dry_days_14", "max_dry_run_60",
              "tmax_max_14", "vpd_mean_14", "doy_sin", "doy_cos", "days_from_onset"]
    return names


FEATURE_NAMES[:] = _build_feature_names()

# ---------------------------------------------------------------- helpers


def find_var(ts: dict | None, aliases: Iterable[str]) -> list | None:
    """Return the first matching variable list in a TimeSeries, or None."""
    if not ts:
        return None
    vars_ = ts.get("vars", {})
    for name in aliases:
        if name in vars_:
            return vars_[name]
    lower = {k.lower(): k for k in vars_}
    for name in aliases:
        if name.lower() in lower:
            return vars_[lower[name.lower()]]
    return None


def _unit_of(ts: dict, aliases: Iterable[str]) -> str:
    units = ts.get("units", {}) if ts else {}
    for name in aliases:
        if name in units:
            return str(units[name])
    return ""


def _to_map(ts: dict | None, aliases: Iterable[str], scale: float = 1.0) -> dict[date, float]:
    vals = find_var(ts, aliases)
    if vals is None:
        return {}
    out: dict[date, float] = {}
    for d, v in zip(ts["dates"], vals):
        if v is None or (isinstance(v, float) and math.isnan(v)):
            continue
        out[date.fromisoformat(d[:10])] = float(v) * scale
    return out


def _rain_scale(ts: dict | None) -> float:
    """Convert to mm/day when a source left rain as a rate (mm/hr or kg m-2 s-1)."""
    u = _unit_of(ts, RAIN_ALIASES).lower().replace(" ", "")
    if "s-1" in u or "/s" in u:
        return 86400.0
    if "hr" in u or "/h" in u:
        return 24.0
    return 1.0


def percentile(values: list[float], q: float) -> float:
    """Linear-interpolated percentile, q in [0, 100]."""
    s = sorted(values)
    if not s:
        return float("nan")
    k = (len(s) - 1) * q / 100.0
    lo, hi = math.floor(k), math.ceil(k)
    return s[lo] + (s[hi] - s[lo]) * (k - lo)


@dataclass
class Frame:
    """Daily aligned series on a continuous calendar. Missing values are None."""
    point_id: str
    region: str
    dates: list[date]
    rain: list[float | None]
    sm: list[float | None]
    tmax: list[float | None]
    vpd: list[float | None]

    def index_of(self, d: date) -> int | None:
        if not self.dates or d < self.dates[0] or d > self.dates[-1]:
            return None
        return (d - self.dates[0]).days


def align(point_id: str, region: str, rain_ts: dict, sm_ts: dict | None,
          met_ts: dict | None = None) -> Frame:
    """Put rain, soil moisture and met variables on one continuous daily calendar."""
    rain = _to_map(rain_ts, RAIN_ALIASES, _rain_scale(rain_ts))
    if not rain:
        raise ValueError(f"{point_id}: no rain variable found (tried {RAIN_ALIASES})")
    sm = _to_map(sm_ts, SM_ALIASES) if sm_ts else {}
    if not sm:  # a merged TimeSeries may carry everything
        sm = _to_map(rain_ts, SM_ALIASES)
    met = met_ts or rain_ts
    tmax = _to_map(met, TMAX_ALIASES)
    vpd = _to_map(met, VPD_ALIASES)
    start, end = min(rain), max(rain)
    n = (end - start).days + 1
    dates = [start + timedelta(days=i) for i in range(n)]
    return Frame(point_id, region, dates,
                 [rain.get(d) for d in dates], [sm.get(d) for d in dates],
                 [tmax.get(d) for d in dates], [vpd.get(d) for d in dates])


def sm_threshold(frame: Frame, p: Params = DEFAULT_PARAMS) -> float | None:
    vals = [v for v in frame.sm if v is not None]
    return percentile(vals, p.sm_percentile) if len(vals) >= 30 else None


def rain_sum(rain: list[float | None], end: int, days: int) -> float | None:
    """Sum of rain over [end-days+1, end]; None if any value is missing or out of range."""
    if end - days + 1 < 0 or end >= len(rain):
        return None
    total = 0.0
    for v in rain[end - days + 1:end + 1]:
        if v is None:
            return None
        total += v
    return total


def is_trigger(frame: Frame, i: int, theta: float | None, p: Params = DEFAULT_PARAMS) -> bool:
    """Sowing trigger: 7-day rain >= R AND root-zone moisture >= theta on day i."""
    r7 = rain_sum(frame.rain, i, p.rain_window_days)
    if r7 is None or r7 < p.rain_trigger_mm:
        return False
    if theta is None:
        return True  # no moisture record: rain-only trigger
    sm = frame.sm[i]
    return sm is not None and sm >= theta


def dry_spell_label(rain: list[float | None], i: int, p: Params = DEFAULT_PARAMS) -> int | None:
    """1 if a run of >= dry_spell_days days with < dry_day_mm STARTS in [i+1, i+horizon].
    None when the needed rain record is incomplete."""
    last = i + p.horizon_days + p.dry_spell_days - 1
    if last >= len(rain):
        return None
    run = 0
    for j in range(i + 1, last + 1):
        v = rain[j]
        if v is None:
            return None
        if v < p.dry_day_mm:
            run += 1
            if run >= p.dry_spell_days and (j - run + 1) <= i + p.horizon_days:
                return 1
        else:
            run = 0
    return 0


def climatological_onset_doy(frame: Frame, p: Params = DEFAULT_PARAMS) -> int:
    """Median day-of-year of the first trigger on/after the region's season start."""
    theta = sm_threshold(frame, p)
    start_doy = p.season_start_doy.get(frame.region, 60)
    firsts: list[int] = []
    seen_years: set[int] = set()
    for i, d in enumerate(frame.dates):
        doy = d.timetuple().tm_yday
        if d.year in seen_years or doy < start_doy:
            continue
        if is_trigger(frame, i, theta, p):
            firsts.append(doy)
            seen_years.add(d.year)
    if not firsts:
        return start_doy
    firsts.sort()
    return firsts[len(firsts) // 2]


def _mean(vals: list[float | None]) -> float | None:
    v = [x for x in vals if x is not None]
    return sum(v) / len(v) if v else None


def features(frame: Frame, i: int, onset_doy: int, p: Params = DEFAULT_PARAMS) -> dict[str, float | None]:
    """Features for sowing on day i, using the previous history_days days (inclusive of i)."""
    f: dict[str, float | None] = {}
    lo = i - p.history_days + 1
    for a, b in p.windows:
        f[f"rain_sum_{a}_{b}"] = rain_sum(frame.rain, i - a, b - a) if i - b + 1 >= 0 else None
    for a, b in p.windows:
        seg = frame.sm[max(0, i - b + 1):i - a + 1]
        f[f"sm_mean_{a}_{b}"] = _mean(seg)
    f["sm_now"] = frame.sm[i]
    old = frame.sm[i - 14] if i - 14 >= 0 else None
    f["sm_trend_14"] = (frame.sm[i] - old) if (frame.sm[i] is not None and old is not None) else None
    last14 = frame.rain[max(0, i - 13):i + 1]
    f["dry_days_14"] = float(sum(1 for v in last14 if v is not None and v < p.dry_day_mm))
    run = best = 0
    for v in frame.rain[max(0, lo):i + 1]:
        run = run + 1 if (v is not None and v < p.dry_day_mm) else 0
        best = max(best, run)
    f["max_dry_run_60"] = float(best)
    t = [x for x in frame.tmax[max(0, i - 13):i + 1] if x is not None]
    f["tmax_max_14"] = max(t) if t else None
    f["vpd_mean_14"] = _mean(frame.vpd[max(0, i - 13):i + 1])
    doy = frame.dates[i].timetuple().tm_yday
    f["doy_sin"] = math.sin(2 * math.pi * doy / 365.25)
    f["doy_cos"] = math.cos(2 * math.pi * doy / 365.25)
    delta = doy - onset_doy
    if delta > 182:
        delta -= 365
    elif delta < -182:
        delta += 365
    f["days_from_onset"] = float(delta)
    return f


def feature_vector(f: dict[str, float | None]) -> list[float | None]:
    return [f.get(n) for n in FEATURE_NAMES]


def build_samples(frame: Frame, p: Params = DEFAULT_PARAMS, triggers_only: bool = True,
                  all_months: bool = False, with_features: bool = True) -> list[dict[str, Any]]:
    """One sample per (trigger) day with a complete label.
    Each sample: point_id, region, date, year, doy, triggered, label, features (dict)."""
    theta = sm_threshold(frame, p)
    onset = climatological_onset_doy(frame, p)
    months = None if all_months else p.planting_months.get(frame.region)
    out = []
    for i in range(p.history_days - 1, len(frame.dates)):
        d = frame.dates[i]
        if months and d.month not in months:
            continue
        trig = is_trigger(frame, i, theta, p)
        if triggers_only and not trig:
            continue
        label = dry_spell_label(frame.rain, i, p)
        if label is None:
            continue
        out.append({"point_id": frame.point_id, "region": frame.region, "date": d.isoformat(),
                    "year": d.year, "doy": d.timetuple().tm_yday, "triggered": trig,
                    "label": label,
                    "features": features(frame, i, onset, p) if with_features else None})
    return out


def build_dataset(points: Iterable[tuple[str, str, dict, dict | None, dict | None]],
                  p: Params = DEFAULT_PARAMS, triggers_only: bool = True,
                  with_features: bool = True) -> list[dict[str, Any]]:
    """points: (point_id, region, rain_ts, sm_ts, met_ts) for demo fields or grid points."""
    samples: list[dict[str, Any]] = []
    for pid, region, rain_ts, sm_ts, met_ts in points:
        samples += build_samples(align(pid, region, rain_ts, sm_ts, met_ts), p, triggers_only,
                                 with_features=with_features)
    return samples


def points_from_cache(rain_source: str, sm_source: str, met_source: str | None,
                      field_ids: Iterable[str] | None = None):
    """Yield (id, region, rain_ts, sm_ts, met_ts) from the pipeline cache for the demo fields."""
    from pipeline.common import read_cache  # imported lazily: scaffold-owned module
    from pipeline.config import FIELDS
    for f in FIELDS:
        if field_ids and f.id not in field_ids:
            continue
        rain = read_cache(rain_source, f.id)
        if rain is None:
            continue
        yield (f.id, f.region, rain, read_cache(sm_source, f.id),
               read_cache(met_source, f.id) if met_source else None)
