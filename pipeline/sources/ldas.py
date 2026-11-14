"""NLDAS-2 (US fields) and GLDAS-2.1 (Honduras) Noah land surface model: soil moisture layers and
precipitation at a point, aggregated to UTC days, via the GES DISC Giovanni Time Series Service.

The Hydrology Data Rods service that used to serve these point series is being retired (see imerg.py);
Giovanni's /timeseries endpoint is its documented replacement and lists NLDAS_FORA0125_H_2.0,
NLDAS_NOAH0125_H_2.0 and GLDAS_NOAH025_3H among its collections. The HTTP client, auth and caching live in
pipeline/sources/imerg.py and are reused here.

Model choice by location: NLDAS-2 where the field sits inside the NLDAS domain (25-53 N, 125-67 W,
https://ldas.gsfc.nasa.gov/nldas/specifications), otherwise GLDAS-2.1.

Products, variables (Giovanni ids = <short name>_<version>_<variable>) and native units:
  NLDAS-2 forcing  NLDAS_FORA0125_H 2.0  https://disc.gsfc.nasa.gov/datasets/NLDAS_FORA0125_H_2.0/summary
      Rainf              total precipitation, kg m-2 per hour (= mm)          -> daily sum
  NLDAS-2 Noah     NLDAS_NOAH0125_H 2.0  https://disc.gsfc.nasa.gov/datasets/NLDAS_NOAH0125_H_2.0/summary
      SoilM_0_10cm, SoilM_10_40cm, SoilM_40_100cm   layer water, kg m-2 (= mm) -> daily mean
      0.125° (~12 km), hourly, 1979 onward, latency ~3.5 days.
  GLDAS-2.1 Noah   GLDAS_NOAH025_3H 2.1  https://disc.gsfc.nasa.gov/datasets/GLDAS_NOAH025_3H_2.1/summary
      Rainf_f_tavg       total precipitation rate, kg m-2 s-1                -> x 10800 s, daily sum
      SoilMoi0_10cm_inst, SoilMoi10_40cm_inst, SoilMoi40_100cm_inst  kg m-2  -> daily mean
      0.25° (~25 km), 3-hourly, 2000-01-01 onward, latency ~1-1.5 months (GLDAS-2.1 is the "early" stream
      of GLDAS-2; values can be replaced when GLDAS-2.2 / reprocessing lands).
  Fallback: GLDAS-2.0 (GLDAS_NOAH025_3H 2.0, reanalysis-forced, ends 2014-12-31) is tried only when no 2.1
      id answers, because the Data Rods retirement notice lists 2.0 but not 2.1 for the Giovanni service.

Output vars (TimeSeries, UTC days):
  precip         mm/day
  sm_0_10cm, sm_10_40cm, sm_40_100cm   volumetric m3/m3 (= kg m-2 / 1000 / layer thickness in m)
  sm_rootzone    0-100 cm volumetric m3/m3 (thickness-weighted from the three layers; same depth as SMAP L4
                 root zone, so the two series can be compared as anomalies)
  sm_0_100cm_mm  0-100 cm soil water, mm (for the F5 soil water bucket)
Variable ids for NLDAS FORA Rainf, NLDAS Noah SoilM_10_40cm and GLDAS 2.1 Rainf_f_tavg are confirmed in the
Giovanni WMS capabilities; the other layers follow the same naming but are not individually verified.
"""

from __future__ import annotations

import sys
from datetime import date, timedelta

from pipeline.common import log, source, write_cache
from pipeline.config import END_DATE, FIELDS, START_DATE, Field
from pipeline.sources.imerg import (GIOVANNI_TIMESERIES_URL, GiovanniError, NEEDS_CREDENTIALS as _IMERG_CREDS,
                                    calendar, daily, giovanni_series, round_or_none, run_cli, to_date)

NEEDS_CREDENTIALS = list(_IMERG_CREDS)  # Earthdata username/password, or EARTHDATA_TOKEN

LAYERS = [("sm_0_10cm", 0.10), ("sm_10_40cm", 0.30), ("sm_40_100cm", 0.60)]  # name, thickness (m)

# Per model: dataset metadata and, for each output, (candidate Giovanni ids, how, per-step factor, min steps/day).
MODELS = {
    "nldas": {
        "source": source(
            dataset="NLDAS-2 Noah soil moisture and NLDAS-2 forcing precipitation",
            provider="NASA",
            url="https://disc.gsfc.nasa.gov/datasets/NLDAS_NOAH0125_H_2.0/summary",
            years="2000–2025",
            resolution="0.125° (~12 km), hourly (daily aggregate)",
        ),
        "first_day": date(1979, 1, 2),
        "steps_per_day": 24,
        "series": {
            # NLDAS-2 forcing, https://disc.gsfc.nasa.gov/datasets/NLDAS_FORA0125_H_2.0/summary
            "precip": (["NLDAS_FORA0125_H_2_0_Rainf"], "sum", 1.0, 20),
            # NLDAS-2 Noah, https://disc.gsfc.nasa.gov/datasets/NLDAS_NOAH0125_H_2.0/summary
            "sm_0_10cm": (["NLDAS_NOAH0125_H_2_0_SoilM_0_10cm"], "mean", 1.0, 18),
            "sm_10_40cm": (["NLDAS_NOAH0125_H_2_0_SoilM_10_40cm"], "mean", 1.0, 18),
            "sm_40_100cm": (["NLDAS_NOAH0125_H_2_0_SoilM_40_100cm"], "mean", 1.0, 18),
        },
    },
    "gldas": {
        "source": source(
            dataset="GLDAS-2.1 Noah soil moisture and precipitation",
            provider="NASA",
            url="https://disc.gsfc.nasa.gov/datasets/GLDAS_NOAH025_3H_2.1/summary",
            years="2000–2025",
            resolution="0.25° (~25 km), 3-hourly (daily aggregate)",
        ),
        "first_day": date(2000, 1, 1),
        "steps_per_day": 8,
        "series": {
            # GLDAS-2.1 Noah, https://disc.gsfc.nasa.gov/datasets/GLDAS_NOAH025_3H_2.1/summary
            # GLDAS-2.0 fallback, https://disc.gsfc.nasa.gov/datasets/GLDAS_NOAH025_3H_2.0/summary
            "precip": (["GLDAS_NOAH025_3H_2_1_Rainf_f_tavg", "GLDAS_NOAH025_3H_2_0_Rainf_f_tavg"], "sum", 10800.0, 7),
            "sm_0_10cm": (["GLDAS_NOAH025_3H_2_1_SoilMoi0_10cm_inst", "GLDAS_NOAH025_3H_2_0_SoilMoi0_10cm_inst"],
                          "mean", 1.0, 6),
            "sm_10_40cm": (["GLDAS_NOAH025_3H_2_1_SoilMoi10_40cm_inst", "GLDAS_NOAH025_3H_2_0_SoilMoi10_40cm_inst"],
                           "mean", 1.0, 6),
            "sm_40_100cm": (["GLDAS_NOAH025_3H_2_1_SoilMoi40_100cm_inst",
                             "GLDAS_NOAH025_3H_2_0_SoilMoi40_100cm_inst"], "mean", 1.0, 6),
        },
    },
}

# Module-level SOURCE (build.py / docs); each result carries the model-specific one.
SOURCE = source(
    dataset="NLDAS-2 / GLDAS-2.1 Noah soil moisture and precipitation",
    provider="NASA",
    url="https://ldas.gsfc.nasa.gov/",
    years="2000–2025",
    resolution="0.125° (NLDAS) / 0.25° (GLDAS), daily aggregates",
)

MAX_MM_DAY = 1500.0


def model_for(field: Field) -> str:
    """NLDAS-2 inside its domain (25-53 N, 125-67 W), else GLDAS-2.1."""
    return "nldas" if (25.0 <= field.lat <= 53.0 and -125.0 <= field.lon <= -67.0) else "gldas"


def fetch(field: Field, start: str = START_DATE, end: str = END_DATE) -> dict:
    model = model_for(field)
    spec = MODELS[model]
    d0, d1 = to_date(start), min(to_date(end), date.today() - timedelta(days=1))
    label = f"ldas/{field.id}"

    raw: dict[str, dict[date, float | None]] = {}
    used: dict[str, str] = {}
    giovanni_units: dict[str, str | None] = {}
    for name, (ids, how, factor, min_steps) in spec["series"].items():
        try:
            var, meta, rows = giovanni_series(ids, field.lat, field.lon, d0, d1, spec["first_day"], f"{label}/{name}")
        except GiovanniError as e:
            if e.status == 401:
                raise
            log(f"[ldas] {field.id}: {name} unavailable ({e})")
            continue
        raw[name] = daily(rows, how, per_step=factor, min_steps=min_steps)
        used[name] = var
        giovanni_units[name] = meta.get("unit") or meta.get("units") or meta.get("Units")
    if not raw:
        raise GiovanniError(f"No {model.upper()} series answered for {field.id}")

    have = [d for series in raw.values() for d, v in series.items() if v is not None]
    if not have:
        raise GiovanniError(f"{model.upper()} returned no valid days for {field.id} {d0}..{d1}")
    days = calendar(max(d0, min(have)), max(have))

    out: dict[str, list[float | None]] = {"precip": []}
    out.update({n: [] for n, _t in LAYERS})
    out["sm_rootzone"] = []
    out["sm_0_100cm_mm"] = []
    for d in days:
        p = raw.get("precip", {}).get(d)
        if p is not None and not (0.0 <= p <= MAX_MM_DAY):
            p = None
        out["precip"].append(round_or_none(p, 3))
        mm_layers: list[float | None] = []
        for name, thick in LAYERS:
            w = raw.get(name, {}).get(d)  # kg m-2 = mm of water in the layer
            if w is not None and not (0.0 <= w <= thick * 1000.0):  # cannot exceed the layer volume
                w = None
            mm_layers.append(w)
            out[name].append(round_or_none(None if w is None else w / (1000.0 * thick), 4))
        if all(w is not None for w in mm_layers):
            total = sum(mm_layers)  # type: ignore[arg-type]
            out["sm_0_100cm_mm"].append(round(total, 2))
            out["sm_rootzone"].append(round(total / 1000.0, 4))  # 1.0 m column
        else:
            out["sm_0_100cm_mm"].append(None)
            out["sm_rootzone"].append(None)

    src = dict(spec["source"])
    src["years"] = f"{days[0].year}–{days[-1].year}"
    gldas20 = model == "gldas" and any("_2_0_" in v for v in used.values())
    if gldas20:
        src["dataset"] = "GLDAS-2.0 Noah soil moisture and precipitation"
        src["url"] = "https://disc.gsfc.nasa.gov/datasets/GLDAS_NOAH025_3H_2.0/summary"
    units = {"precip": "mm/day", "sm_rootzone": "m3/m3", "sm_0_100cm_mm": "mm"}
    units.update({n: "m3/m3" for n, _t in LAYERS})
    result = {
        "source": src,
        "field_id": field.id,
        "dates": [d.isoformat() for d in days],
        "vars": out,
        "units": units,
        "meta": {
            "model": model,
            "variables": used,
            "giovanni_units": giovanni_units,
            "missing": [n for n in spec["series"] if n not in raw],
            "service": GIOVANNI_TIMESERIES_URL,
            "note": ("UTC days at the model grid cell containing the field. Precipitation is the daily sum of the "
                     "model forcing; soil moisture is the daily mean of the model state, converted from kg m-2 to "
                     "volumetric m3/m3 by layer thickness. sm_rootzone covers 0-100 cm (like SMAP L4 root zone)."
                     + (" GLDAS-2.1 was unavailable, so GLDAS-2.0 (ends 2014) was used." if gldas20 else "")),
        },
    }
    write_cache("ldas", field.id, result)
    return result


def _summary(ts: dict) -> str:
    rz = [v for v in ts["vars"]["sm_rootzone"] if v is not None]
    pr = [v for v in ts["vars"]["precip"] if v is not None]
    years = max(len(ts["dates"]) / 365.25, 1e-9)
    rz_mean = sum(rz) / len(rz) if rz else float("nan")
    return (f"{ts['meta']['model'].upper()} {len(ts['dates'])} days {ts['dates'][0]}..{ts['dates'][-1]}, "
            f"mean root-zone SM {rz_mean:.3f} m3/m3 ({len(rz)} days), mean annual precip {sum(pr) / years:.0f} mm"
            + (f", missing {', '.join(ts['meta']['missing'])}" if ts["meta"]["missing"] else ""))


if __name__ == "__main__":
    sys.exit(run_cli("ldas", fetch, _summary, sys.argv[1:], FIELDS))
