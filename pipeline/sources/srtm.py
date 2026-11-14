"""SRTM 1 arc-second elevation and slope via an AppEEARS point request (static dict).

Product: SRTMGL1_NC.003 (NASA SRTM v3, 1 arc-second ~30 m), layer SRTMGL1_DEM (metres, fill -32768).
Verified 2026-11-14 at https://appeears.earthdatacloud.nasa.gov/api/product/SRTMGL1_NC.003
Dataset page: https://www.earthdata.nasa.gov/data/catalog/lpcloud-srtmgl1-003

Slope: we sample a 3x3 neighbourhood of SRTM pixel centres (1 arc-second apart, the centre snapped
to the SRTM grid, whose pixels are centred on whole arc-seconds) as a point request and apply
Horn's (1981) finite-difference method, the same one GIS slope tools use. No raster libraries needed.
"""

from __future__ import annotations

import math
import sys

from pipeline.common import log, source, write_cache
from pipeline.config import FIELDS, Field, get_field
from pipeline.sources import appeears

PRODUCT = "SRTMGL1_NC.003"
LAYER = "SRTMGL1_DEM"
FILL = -32768.0
ARCSEC = 1.0 / 3600.0
M_PER_DEG_LAT = 110_574.0
M_PER_DEG_LON_EQ = 111_320.0

SOURCE = source(
    dataset="SRTM elevation (SRTMGL1 v3)",
    provider="NASA",
    url="https://www.earthdata.nasa.gov/data/catalog/lpcloud-srtmgl1-003",
    years="2000",
    resolution="30 m",
)
NEEDS_CREDENTIALS = list(appeears.NEEDS_CREDENTIALS)


def _grid(field: Field) -> list[dict]:
    """3x3 pixel-centre points, row 0 = north. ids: <field>__r<row>c<col>."""
    clat = round(field.lat / ARCSEC) * ARCSEC
    clon = round(field.lon / ARCSEC) * ARCSEC
    pts = []
    for r in range(3):
        for c in range(3):
            pts.append({"id": f"{field.id}__r{r}c{c}", "category": "srtm3x3",
                        "latitude": round(clat + (1 - r) * ARCSEC, 7),
                        "longitude": round(clon + (c - 1) * ARCSEC, 7)})
    return pts


def horn_slope(z: list[list[float]], dx: float, dy: float) -> tuple[float, float]:
    """Horn slope (degrees) and aspect (degrees clockwise from north, downslope direction).
    z is 3x3, z[0] is the northern row, z[r][0] the western column."""
    a, b, c = z[0]
    d, _e, f = z[1]
    g, h, i = z[2]
    dzdx = ((c + 2 * f + i) - (a + 2 * d + g)) / (8 * dx)  # + = rises to the east
    dzdy = ((g + 2 * h + i) - (a + 2 * b + c)) / (8 * dy)  # + = rises to the south
    slope = math.degrees(math.atan(math.hypot(dzdx, dzdy)))
    if dzdx == 0 and dzdy == 0:
        return slope, -1.0
    # downslope vector: (-dzdx east, +dzdy north)
    aspect = (math.degrees(math.atan2(-dzdx, dzdy)) + 360.0) % 360.0
    return slope, aspect


def fetch(field: Field, start: str | None = None, end: str | None = None) -> dict:
    """Static dict. start/end are accepted for interface symmetry and ignored (SRTM flew Feb 2000)."""
    fields = list({f.id: f for f in [*FIELDS, field]}.values())
    pts = [p for f in fields for p in _grid(f)]
    # AppEEARS point task for SRTMGL1_NC.003: https://appeears.earthdatacloud.nasa.gov/api/task
    rows = appeears.point_samples("exo-crop-srtm", PRODUCT, [LAYER], pts, "2000-02-11", "2000-02-21",
                                  fills={LAYER: FILL})
    z: list[list[float | None]] = [[None] * 3 for _ in range(3)]
    for r in range(3):
        for c in range(3):
            recs = rows.get(f"{field.id}__r{r}c{c}", [])
            vals = [x[LAYER] for x in recs if x.get(LAYER) is not None]
            z[r][c] = vals[0] if vals else None

    centre = z[1][1]
    slope_deg = aspect = None
    if all(v is not None for row in z for v in row):
        dx = ARCSEC * M_PER_DEG_LON_EQ * math.cos(math.radians(field.lat))
        dy = ARCSEC * M_PER_DEG_LAT
        slope_deg, aspect = horn_slope(z, dx, dy)  # type: ignore[arg-type]
    result = {
        "source": SOURCE,
        "field_id": field.id,
        "elevation_m": centre,
        "slope_deg": None if slope_deg is None else round(slope_deg, 2),
        "slope_pct": None if slope_deg is None else round(math.tan(math.radians(slope_deg)) * 100, 2),
        "aspect_deg": None if aspect is None or aspect < 0 else round(aspect, 1),
        "neighbourhood_m": z,
        "method": "Horn (1981) 3x3 on SRTM 1 arc-second pixel centres (~30 m spacing)",
    }
    write_cache("srtm", field.id, result)
    return result


if __name__ == "__main__":
    targets = [get_field(a) for a in sys.argv[1:]] or FIELDS
    for f in targets:
        s = fetch(f)
        log(f"{f.id}: elevation {s['elevation_m']} m, slope {s['slope_pct']}% ({s['slope_deg']} deg), "
            f"aspect {s['aspect_deg']}")
        print(f"srtm {f.id}: {s['elevation_m']} m, slope {s['slope_pct']}%")
