"""SMAP L4 Global 3-hourly 9 km soil moisture (SPL4SMGP.008) via AppEEARS point requests.

Product: https://nsidc.org/data/spl4smgp/versions/8  (AppEEARS id SPL4SMGP.008, 2015-03-31 onward)
Layers verified 2026-11-14 at https://appeears.earthdatacloud.nasa.gov/api/product/SPL4SMGP.008 :
  Geophysical_Data_sm_rootzone  root zone 0-100 cm, m^3/m^3, fill -9999
  Geophysical_Data_sm_surface   top layer 0-5 cm,  m^3/m^3, fill -9999
Output: daily mean of the 8 three-hourly values (UTC calendar day), as a TimeSeries.
"""

from __future__ import annotations

import sys

from pipeline.common import log, source, write_cache
from pipeline.config import END_DATE, FIELDS, START_DATE, Field, get_field
from pipeline.sources import appeears

PRODUCT = "SPL4SMGP.008"
LAYERS = {"Geophysical_Data_sm_rootzone": "sm_rootzone", "Geophysical_Data_sm_surface": "sm_surface"}
FILL = -9999.0
FIRST_DATE = "2015-03-31"

SOURCE = source(
    dataset="SMAP L4 soil moisture (SPL4SMGP v8)",
    provider="NASA",
    url="https://nsidc.org/data/spl4smgp/versions/8",
    years="2015–2025",
    resolution="9 km, 3-hourly (daily mean)",
)
NEEDS_CREDENTIALS = list(appeears.NEEDS_CREDENTIALS)


def fetch(field: Field, start: str = START_DATE, end: str = END_DATE) -> dict:
    start = max(start, FIRST_DATE)
    # One AppEEARS task covers every demo field (cached), so later fields are free.
    fields = list({f.id: f for f in [*FIELDS, field]}.values())
    # AppEEARS point task for SPL4SMGP.008: https://appeears.earthdatacloud.nasa.gov/api/task
    rows = appeears.point_samples("exo-crop-smap", PRODUCT, list(LAYERS), appeears.field_points(fields),
                                  start, end, fills={k: FILL for k in LAYERS})
    dates, vals, counts = appeears.daily_mean(
        rows.get(field.id, []), list(LAYERS), start, end,
        # valid range per AppEEARS metadata is 0..0.9 m^3/m^3
        transform=lambda layer, v: v if 0.0 <= v <= 0.9 else None,
    )
    out_vars = {LAYERS[k]: v for k, v in vals.items()}
    result = {
        "source": SOURCE,
        "field_id": field.id,
        "dates": dates,
        "vars": out_vars,
        "units": {"sm_rootzone": "m3/m3", "sm_surface": "m3/m3"},
        "meta": {"product": PRODUCT, "obs_per_day": [counts[d] for d in dates],
                 "note": "Daily mean of 3-hourly model analysis, UTC days. Root zone = 0-100 cm, surface = 0-5 cm."},
    }
    write_cache("smap", field.id, result)
    return result


if __name__ == "__main__":
    targets = [get_field(a) for a in sys.argv[1:]] or FIELDS
    for f in targets:
        ts = fetch(f)
        rz = [v for v in ts["vars"]["sm_rootzone"] if v is not None]
        mean = sum(rz) / len(rz) if rz else float("nan")
        log(f"{f.id}: {len(ts['dates'])} days "
            f"({ts['dates'][0] if ts['dates'] else '-'}..{ts['dates'][-1] if ts['dates'] else '-'}), "
            f"mean root-zone SM {mean:.3f} m3/m3")
        print(f"smap {f.id}: {len(ts['dates'])} days")
