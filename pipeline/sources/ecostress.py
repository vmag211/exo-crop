"""ECOSTRESS land surface temperature and evapotranspiration via AppEEARS point requests (sparse).

ECOSTRESS rides on the ISS, so overpasses are irregular (days to weeks apart, varying time of day)
and many are cloudy. Expect gaps; use this for heat-stress hotspots, not as a daily series.

Products and layers verified 2026-11-14 at https://appeears.earthdatacloud.nasa.gov/api/product/<id> :
  ECO_L2T_LSTE.002  LST (Kelvin, fill NaN), cloud (1 = cloud, fill 255), water (1 = water)
      https://www.earthdata.nasa.gov/data/catalog/lpcloud-eco-l2t-lste-002
  ECO_L3T_JET.002   ETdaily (W/m^2 per AppEEARS and the Earthdata catalog), cloud, water
      https://www.earthdata.nasa.gov/data/catalog/lpcloud-eco-l3t-jet-002
Both start 2018-07; we clamp the start date accordingly.
Output TimeSeries vars (one value per date with at least one clear observation, else omitted):
  lst_c        mean clear-sky LST, deg C
  et_wm2       ETdaily, W/m^2 (daily mean latent heat flux)
  et_mm_day    ETdaily converted with lambda = 2.45 MJ/kg: mm/day = W/m^2 * 86400 / 2.45e6
"""

from __future__ import annotations

import sys

from pipeline.common import log, source, write_cache
from pipeline.config import END_DATE, FIELDS, START_DATE, Field, get_field
from pipeline.sources import appeears

LST_PRODUCT = "ECO_L2T_LSTE.002"
ET_PRODUCT = "ECO_L3T_JET.002"
FIRST_DATE = "2018-07-09"
WM2_TO_MM_DAY = 86400 / 2.45e6  # ~0.0353

SOURCE = source(
    dataset="ECOSTRESS LST (ECO_L2T_LSTE v2) and ET (ECO_L3T_JET v2)",
    provider="NASA",
    url="https://ecostress.jpl.nasa.gov/data",
    years="2018–2025 (sparse overpasses)",
    resolution="70 m",
)
NEEDS_CREDENTIALS = list(appeears.NEEDS_CREDENTIALS)


def _clear(r: dict) -> bool:
    return r.get("cloud") != 1 and r.get("water") != 1


def fetch(field: Field, start: str = START_DATE, end: str = END_DATE) -> dict:
    start = max(start, FIRST_DATE)
    fields = list({f.id: f for f in [*FIELDS, field]}.values())
    pts = appeears.field_points(fields)
    fills = {"cloud": 255.0, "water": 255.0}

    # AppEEARS point task for ECO_L2T_LSTE.002: https://appeears.earthdatacloud.nasa.gov/api/task
    lst_rows = appeears.point_samples("exo-crop-eco-lst", LST_PRODUCT, ["LST", "cloud", "water"],
                                      pts, start, end, fills=fills).get(field.id, [])
    # AppEEARS point task for ECO_L3T_JET.002: https://appeears.earthdatacloud.nasa.gov/api/task
    et_rows = appeears.point_samples("exo-crop-eco-et", ET_PRODUCT, ["ETdaily", "cloud", "water"],
                                     pts, start, end, fills=fills).get(field.id, [])

    l_dates, l_vals, l_n = appeears.daily_mean(
        lst_rows, ["LST"], start, end, keep=_clear,
        transform=lambda _l, v: round(v - 273.15, 2) if 180.0 < v < 360.0 else None)
    e_dates, e_vals, _ = appeears.daily_mean(
        et_rows, ["ETdaily"], start, end, keep=_clear,
        transform=lambda _l, v: v if 0.0 <= v < 1500.0 else None)

    lst_by = dict(zip(l_dates, l_vals["LST"]))
    et_by = dict(zip(e_dates, e_vals["ETdaily"]))
    dates = sorted(d for d in set(lst_by) | set(et_by) if lst_by.get(d) is not None or et_by.get(d) is not None)
    et = [et_by.get(d) for d in dates]
    result = {
        "source": SOURCE,
        "field_id": field.id,
        "dates": dates,
        "vars": {
            "lst_c": [lst_by.get(d) for d in dates],
            "et_wm2": et,
            "et_mm_day": [None if v is None else round(v * WM2_TO_MM_DAY, 3) for v in et],
        },
        "units": {"lst_c": "degC", "et_wm2": "W/m2", "et_mm_day": "mm/day"},
        "meta": {
            "products": [LST_PRODUCT, ET_PRODUCT],
            "sparse": True,
            "lst_obs_per_day": [l_n.get(d, 0) for d in dates],
            "note": "Clear-sky overpasses only (cloud and water masks applied). Irregular sampling; "
                    "LST is instantaneous at overpass time, not a daily max.",
        },
    }
    write_cache("ecostress", field.id, result)
    return result


if __name__ == "__main__":
    targets = [get_field(a) for a in sys.argv[1:]] or FIELDS
    for f in targets:
        ts = fetch(f)
        n_lst = sum(v is not None for v in ts["vars"]["lst_c"])
        n_et = sum(v is not None for v in ts["vars"]["et_wm2"])
        log(f"{f.id}: {len(ts['dates'])} dates, {n_lst} clear LST, {n_et} ET")
        print(f"ecostress {f.id}: {len(ts['dates'])} dates")
