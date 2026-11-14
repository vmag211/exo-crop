"""USDA NASS Cropland Data Layer (CDL): the crop grown at a field point each year, and the rotation.

Output (plain dict, static data, cached at .cache/pipeline/cdl/<field_id>.json):
    {
      "source": <Source>, "field_id": str, "lat": float, "lon": float,
      "backend": "cropscape" | "croplandcros",
      "cropHistory": [{"year": 2008, "crop": "corn", "cdlCode": 1, "cdlName": "Corn", "agreement": 1.0}, ...],
      "rotation": {"label": "Corn → Wheat / double-crop soybean", "sequence": ["corn", "soybean-dc"],
                   "period": 2, "match": 0.9, "years": "2016-2025"},
      "isCropland": bool, "croplandYears": int, "notes": [str],
    }

`cropHistory[].crop` is a short display key ("corn", "soybean", "wheat", "wheat/soybean" for the CDL
double-crop class, "hay", "pasture", "forest", ...). `rotation.sequence` uses the crop keys of
pipeline/rotation/crop_facts.json ("soybean-dc" for a wheat / double-crop soybean year, so
pipeline.rotation.catalog adds the wheat to the year before).

Backends (both public, no key):
  1. CropScape GetCDLValue (George Mason University / USDA NASS), the documented point service.
     Docs: https://nassgeodata.gmu.edu/CropScape/devhelp/help.html
     Takes x/y in the CDL projection, USA Contiguous Albers Equal Area (EPSG:5070, NAD83), metres;
     projected here in pure Python.
  2. CroplandCROS ArcGIS ImageServer (USDA NASS / ARS SCINet), same CDL rasters, WGS84 input, with
     every year in one mosaic dataset. Used automatically when CropScape is unreachable
     (its TLS chain failed verification from our sandbox in Nov 2026).
     App: https://croplandcros.scinet.usda.gov/
     Service: https://pdi.scinet.usda.gov/image/rest/services/CDL_WM/ImageServer
Choose with env var CDL_BACKEND=auto|cropscape|croplandcros (default auto).

Each year is sampled at the field point plus four neighbours 30 m away (one CDL pixel) on the
CroplandCROS backend, and the majority class is kept, so a point near a field edge is less noisy.
"""

from __future__ import annotations

import json
import math
import os
import re
import sys
from collections import Counter

from pipeline.common import http_get, log, source, write_cache
from pipeline.config import END_DATE, FIELDS, START_DATE, Field, get_field

FIRST_CDL_YEAR = 2008  # first year with national (CONUS) CDL coverage, including North Carolina
LAST_CDL_YEAR = 2025
ROTATION_WINDOW = 10   # years used to name the rotation (most recent)

CROPSCAPE_URL = "https://nassgeodata.gmu.edu/axis2/services/CDLService/GetCDLValue"
CROS_URL = "https://pdi.scinet.usda.gov/image/rest/services/CDL_WM/ImageServer/getSamples"

SOURCE = source(
    "Cropland Data Layer (CDL)", "USDA",
    "https://www.nass.usda.gov/Research_and_Science/Cropland/SARS1a.php",
    years=f"{FIRST_CDL_YEAR}-{LAST_CDL_YEAR}", resolution="30 m (10 m from 2024)",
)
NEEDS_CREDENTIALS: list[str] = []
REGIONS = ["charlotte"]  # the CDL covers the contiguous US only

# --------------------------------------------------------------------------- CDL legend
# Official CDL class codes and names (NASS CDL metadata / CropScape legend,
# https://www.nass.usda.gov/Research_and_Science/Cropland/metadata/meta.php).
CDL_NAMES: dict[int, str] = {
    0: "Background", 1: "Corn", 2: "Cotton", 3: "Rice", 4: "Sorghum", 5: "Soybeans", 6: "Sunflower",
    10: "Peanuts", 11: "Tobacco", 12: "Sweet Corn", 13: "Pop or Orn Corn", 14: "Mint", 21: "Barley",
    22: "Durum Wheat", 23: "Spring Wheat", 24: "Winter Wheat", 25: "Other Small Grains",
    26: "Dbl Crop WinWht/Soybeans", 27: "Rye", 28: "Oats", 29: "Millet", 30: "Speltz", 31: "Canola",
    32: "Flaxseed", 33: "Safflower", 34: "Rape Seed", 35: "Mustard", 36: "Alfalfa",
    37: "Other Hay/Non Alfalfa", 38: "Camelina", 39: "Buckwheat", 41: "Sugarbeets", 42: "Dry Beans",
    43: "Potatoes", 44: "Other Crops", 45: "Sugarcane", 46: "Sweet Potatoes", 47: "Misc Vegs & Fruits",
    48: "Watermelons", 49: "Onions", 50: "Cucumbers", 51: "Chick Peas", 52: "Lentils", 53: "Peas",
    54: "Tomatoes", 55: "Caneberries", 56: "Hops", 57: "Herbs", 58: "Clover/Wildflowers",
    59: "Sod/Grass Seed", 60: "Switchgrass", 61: "Fallow/Idle Cropland", 62: "Pasture/Grass",
    63: "Forest", 64: "Shrubland", 65: "Barren", 66: "Cherries", 67: "Peaches", 68: "Apples",
    69: "Grapes", 70: "Christmas Trees", 71: "Other Tree Crops", 72: "Citrus", 74: "Pecans",
    75: "Almonds", 76: "Walnuts", 77: "Pears", 81: "Clouds/No Data", 82: "Developed", 83: "Water",
    87: "Wetlands", 88: "Nonag/Undefined", 92: "Aquaculture", 111: "Open Water",
    112: "Perennial Ice/Snow", 121: "Developed/Open Space", 122: "Developed/Low Intensity",
    123: "Developed/Med Intensity", 124: "Developed/High Intensity", 131: "Barren",
    141: "Deciduous Forest", 142: "Evergreen Forest", 143: "Mixed Forest", 152: "Shrubland",
    176: "Grassland/Pasture", 190: "Woody Wetlands", 195: "Herbaceous Wetlands", 204: "Pistachios",
    205: "Triticale", 206: "Carrots", 207: "Asparagus", 208: "Garlic", 209: "Cantaloupes",
    210: "Prunes", 211: "Olives", 212: "Oranges", 213: "Honeydew Melons", 214: "Broccoli",
    215: "Avocados", 216: "Peppers", 217: "Pomegranates", 218: "Nectarines", 219: "Greens",
    220: "Plums", 221: "Strawberries", 222: "Squash", 223: "Apricots", 224: "Vetch",
    225: "Dbl Crop WinWht/Corn", 226: "Dbl Crop Oats/Corn", 227: "Lettuce",
    228: "Dbl Crop Triticale/Corn", 229: "Pumpkins", 230: "Dbl Crop Lettuce/Durum Wht",
    231: "Dbl Crop Lettuce/Cantaloupe", 232: "Dbl Crop Lettuce/Cotton", 233: "Dbl Crop Lettuce/Barley",
    234: "Dbl Crop Durum Wht/Sorghum", 235: "Dbl Crop Barley/Sorghum", 236: "Dbl Crop WinWht/Sorghum",
    237: "Dbl Crop Barley/Corn", 238: "Dbl Crop WinWht/Cotton", 239: "Dbl Crop Soybeans/Cotton",
    240: "Dbl Crop Soybeans/Oats", 241: "Dbl Crop Corn/Soybeans", 242: "Blueberries", 243: "Cabbage",
    244: "Cauliflower", 245: "Celery", 246: "Radishes", 247: "Turnips", 248: "Eggplants",
    249: "Gourds", 250: "Cranberries", 254: "Dbl Crop Barley/Soybeans",
}

# CDL code -> short display key used in cropHistory.
_KEY_BY_CODE: dict[int, str] = {
    1: "corn", 12: "corn", 13: "corn", 5: "soybean", 22: "wheat", 23: "wheat", 24: "wheat",
    26: "wheat/soybean", 225: "wheat/corn", 236: "wheat/sorghum", 238: "wheat/cotton",
    254: "barley/soybean", 237: "barley/corn", 235: "barley/sorghum", 226: "oats/corn",
    228: "triticale/corn", 240: "soybean/oats", 241: "corn/soybean", 239: "soybean/cotton",
    4: "sorghum", 2: "cotton", 10: "peanuts", 11: "tobacco", 21: "barley", 25: "small grains",
    27: "rye", 28: "oats", 205: "triticale", 36: "alfalfa", 37: "hay", 62: "pasture", 176: "pasture",
    58: "clover", 59: "sod", 61: "fallow", 224: "vetch", 6: "sunflower", 31: "canola",
    43: "potatoes", 46: "sweet potatoes", 47: "vegetables", 70: "christmas trees",
    63: "forest", 141: "forest", 142: "forest", 143: "forest", 64: "shrubland", 152: "shrubland",
    65: "barren", 131: "barren", 82: "developed", 121: "developed", 122: "developed",
    123: "developed", 124: "developed", 83: "water", 111: "water", 92: "water", 87: "wetland",
    190: "wetland", 195: "wetland", 81: "no data", 0: "no data", 88: "no data",
}

# Not cropland (pasture/grassland is kept as a land use that can enter a rotation, but not "cropland").
_NON_CROP_KEYS = {"forest", "shrubland", "barren", "developed", "water", "wetland", "no data"}
_GRASS_KEYS = {"pasture"}

# Display key -> crop_facts.json key (pipeline/rotation/crop_facts.json) for rotation.sequence.
_FACTS_KEY: dict[str, str] = {
    "corn": "corn", "soybean": "soybean", "wheat": "wheat", "wheat/soybean": "soybean-dc",
    "barley/soybean": "soybean-dc", "wheat/corn": "corn", "barley/corn": "corn", "oats/corn": "corn",
    "triticale/corn": "corn", "wheat/sorghum": "sorghum", "barley/sorghum": "sorghum",
    "wheat/cotton": "cotton", "sorghum": "sorghum", "cotton": "cotton", "hay": "hay",
    "pasture": "hay", "alfalfa": "alfalfa", "rye": "cereal-rye", "clover": "crimson-clover",
    "vetch": "hairy-vetch", "triticale": "wheat", "barley": "wheat",
}

_LABELS: dict[str, str] = {
    "corn": "Corn", "soybean": "Soybean", "wheat": "Wheat",
    "wheat/soybean": "Wheat / double-crop soybean", "wheat/corn": "Wheat / double-crop corn",
    "wheat/sorghum": "Wheat / double-crop sorghum", "wheat/cotton": "Wheat / double-crop cotton",
    "barley/soybean": "Barley / double-crop soybean", "barley/corn": "Barley / double-crop corn",
    "hay": "Hay", "pasture": "Pasture", "fallow": "Fallow",
}


def crop_key(code: int) -> str:
    """Short display key for a CDL code (falls back to the lowercased CDL name)."""
    if code in _KEY_BY_CODE:
        return _KEY_BY_CODE[code]
    return CDL_NAMES.get(code, f"cdl {code}").lower()


def crop_label(key: str) -> str:
    return _LABELS.get(key, key[:1].upper() + key[1:])


def is_cropland(key: str) -> bool:
    return key not in _NON_CROP_KEYS and key not in _GRASS_KEYS


# --------------------------------------------------------------------------- projection
# EPSG:5070 NAD83 / Conus Albers: lat_1=29.5, lat_2=45.5, lat_0=23, lon_0=-96, x_0=0, y_0=0, GRS80.
# Ellipsoidal Albers equal-area formulas from Snyder (1987), "Map Projections: A Working Manual",
# USGS Professional Paper 1395, pp. 98-103 (https://pubs.usgs.gov/publication/pp1395).
# WGS84 -> NAD83 differs by about 1-2 m in NC, well under one 30 m CDL pixel, so it is ignored.
GRS80 = (6378137.0, 1 / 298.257222101)


def albers_xy(lat: float, lon: float, lat1: float = 29.5, lat2: float = 45.5, lat0: float = 23.0,
              lon0: float = -96.0, a: float = GRS80[0], e2: float | None = None) -> tuple[float, float]:
    """Project geographic lat/lon (degrees) to Albers equal-area x/y in metres (default EPSG:5070)."""
    if e2 is None:
        f = GRS80[1]
        e2 = f * (2 - f)
    e = math.sqrt(e2)

    def q(phi: float) -> float:
        s = math.sin(phi)
        return (1 - e2) * (s / (1 - e2 * s * s) - (1 / (2 * e)) * math.log((1 - e * s) / (1 + e * s)))

    def m(phi: float) -> float:
        s = math.sin(phi)
        return math.cos(phi) / math.sqrt(1 - e2 * s * s)

    p1, p2, p0, p = (math.radians(v) for v in (lat1, lat2, lat0, lat))
    m1, m2 = m(p1), m(p2)
    q1, q2, q0, qp = q(p1), q(p2), q(p0), q(p)
    n = (m1 * m1 - m2 * m2) / (q2 - q1)
    c = m1 * m1 + n * q1
    rho0 = a * math.sqrt(c - n * q0) / n
    rho = a * math.sqrt(c - n * qp) / n
    theta = n * math.radians(lon - lon0)
    return rho * math.sin(theta), rho0 - rho * math.cos(theta)


def _self_test_projection() -> None:
    """Snyder's worked example (p. 292): Clarke 1866, 35N 75W -> x=1,885,472.7 m, y=1,535,925.0 m."""
    x, y = albers_xy(35.0, -75.0, a=6378206.4, e2=0.00676866)
    assert abs(x - 1885472.7) < 1.0 and abs(y - 1535925.0) < 1.0, (x, y)


# --------------------------------------------------------------------------- backends
_CROPSCAPE_OK: bool | None = None  # probed once per process


def _cropscape_value(year: int, lat: float, lon: float, probe: bool = False) -> int | None:
    """CDL code at a point from CropScape GetCDLValue.
    Docs: https://nassgeodata.gmu.edu/CropScape/devhelp/help.html
    Example request: GetCDLValue?year=2018&x=1551565.363&y=1909363.537 (x/y in EPSG:5070 metres).
    Response is XML wrapping a JS-like object: {x: .., y: .., value: 1, category: "Corn", color: ".."}."""
    x, y = albers_xy(lat, lon)
    # Source: https://nassgeodata.gmu.edu/axis2/services/CDLService/GetCDLValue
    body = http_get(CROPSCAPE_URL, params={"year": year, "x": f"{x:.3f}", "y": f"{y:.3f}"},
                    cache_key=f"cdl/cropscape/{year}/{lat:.5f}_{lon:.5f}.xml", as_json=False,
                    timeout=30 if probe else 90, retries=0 if probe else 2)
    text = body.decode("utf-8", "replace")
    mv = re.search(r"value\s*[:=]\s*\"?(\d+)", text)
    if not mv:
        raise RuntimeError(f"Unexpected CropScape response for {year}: {text[:200]}")
    return int(mv.group(1))


def _cros_values(year: int, points: list[tuple[float, float]]) -> list[int | None]:
    """CDL codes for several (lat, lon) points in one year from the CroplandCROS ImageServer.
    ArcGIS REST getSamples: https://developers.arcgis.com/rest/services-reference/enterprise/get-samples/
    The mosaic holds one raster per year; mosaicRule picks the year by its Year attribute."""
    geometry = {"points": [[round(lon, 6), round(lat, 6)] for lat, lon in points],
                "spatialReference": {"wkid": 4326}}
    params = {
        "geometry": json.dumps(geometry, separators=(",", ":")),
        "geometryType": "esriGeometryMultipoint",
        "mosaicRule": json.dumps({"mosaicMethod": "esriMosaicAttribute", "where": f"Year={year}"},
                                 separators=(",", ":")),
        "returnFirstValueOnly": "true", "outFields": "Name,Year", "f": "json",
    }
    key = "_".join(f"{lat:.5f},{lon:.5f}" for lat, lon in points[:1]) + f"_n{len(points)}"
    # Source: https://pdi.scinet.usda.gov/image/rest/services/CDL_WM/ImageServer/getSamples
    data = http_get(CROS_URL, params=params, cache_key=f"cdl/croplandcros/{year}/{key}.json", timeout=90)
    if "error" in data:
        raise RuntimeError(f"CroplandCROS error for {year}: {data['error']}")
    out: list[int | None] = [None] * len(points)
    for s in data.get("samples", []):
        attrs = s.get("attributes") or {}
        if attrs.get("Year") not in (None, year):
            continue  # mosaic fell back to another year's raster: treat as missing
        try:
            out[int(s["locationId"])] = int(float(s["value"]))
        except (KeyError, ValueError, TypeError, IndexError):
            pass
    return out


def _neighbours(lat: float, lon: float, d_m: float = 30.0) -> list[tuple[float, float]]:
    dlat = d_m / 111_320.0
    dlon = d_m / (111_320.0 * math.cos(math.radians(lat)))
    return [(lat, lon), (lat + dlat, lon), (lat - dlat, lon), (lat, lon + dlon), (lat, lon - dlon)]


def _backend() -> str:
    global _CROPSCAPE_OK
    choice = os.environ.get("CDL_BACKEND", "auto").strip().lower() or "auto"
    if choice in ("cropscape", "croplandcros"):
        return choice
    if _CROPSCAPE_OK is None:
        try:
            _cropscape_value(2020, 35.0, -80.5, probe=True)
            _CROPSCAPE_OK = True
        except Exception as e:  # network, TLS or format problem: fall back
            log(f"[cdl] CropScape unavailable ({str(e)[:160]}); using CroplandCROS ImageServer")
            _CROPSCAPE_OK = False
    return "cropscape" if _CROPSCAPE_OK else "croplandcros"


def sample_year(year: int, lat: float, lon: float, backend: str) -> tuple[int | None, float]:
    """(majority CDL code, agreement 0-1) for a year at a point."""
    if backend == "cropscape":
        return _cropscape_value(year, lat, lon), 1.0
    raw = _cros_values(year, _neighbours(lat, lon))
    vals = [v for v in raw if v is not None]
    if not vals:
        return None, 0.0
    counts = Counter(vals)
    best, n = counts.most_common(1)[0]
    centre = raw[0]
    if centre is not None and counts[centre] == n:  # on a tie prefer the centre pixel
        best = centre
    return best, n / len(vals)


# --------------------------------------------------------------------------- rotation
def detect_rotation(history: list[dict], window: int = ROTATION_WINDOW) -> dict:
    """Name the rotation from the last `window` years of cropHistory.

    For each cycle length p (1-4 years) the crop at each phase is the majority crop of the years in
    that phase (aligned to the most recent year); the score is the share of years the cycle explains,
    minus a small penalty per extra year so shorter cycles win ties. Non-crop years count as misses."""
    recent = [h for h in history if h.get("crop")][-window:]
    if not recent:
        return {"label": "Unknown", "sequence": [], "period": 0, "match": 0.0, "years": ""}
    crops = [h["crop"] for h in recent]
    years = f"{recent[0]['year']}-{recent[-1]['year']}"
    n_crop = sum(1 for c in crops if is_cropland(c))
    if n_crop < len(crops) / 2:
        main = Counter(crops).most_common(1)[0][0]
        label = "Pasture or hay" if main in _GRASS_KEYS else f"Not cropland (mostly {main})"
        return {"label": label, "sequence": [_FACTS_KEY.get(main, main)], "period": 1,
                "match": round(crops.count(main) / len(crops), 2), "years": years}

    best: tuple[float, int, list[str], float] = (-1.0, 1, [crops[-1]], 0.0)
    rev = crops[::-1]  # phase 0 = most recent year
    for p in range(1, min(4, len(crops) // 2) + 1):
        phases = [Counter(c for i, c in enumerate(rev) if i % p == j and is_cropland(c)) for j in range(p)]
        if any(not ph for ph in phases):
            continue
        cycle_rev = [ph.most_common(1)[0][0] for ph in phases]
        hits = sum(1 for i, c in enumerate(rev) if c == cycle_rev[i % p])
        match = hits / len(rev)
        score = match - 0.04 * (p - 1)
        if score > best[0] + 1e-9:
            best = (score, p, cycle_rev[::-1], match)
    _, period, cycle, match = best
    if len(set(cycle)) == 1:
        cycle = cycle[:1]
        period = 1
    else:
        # Start at corn if present, else the most common crop, for a stable label.
        lead = "corn" if "corn" in cycle else Counter(crops).most_common(1)[0][0]
        if lead in cycle:
            i = cycle.index(lead)
            cycle = cycle[i:] + cycle[:i]
    if len(cycle) == 1:
        lbl = crop_label(cycle[0])
        label = f"{lbl} every year" if "/" in cycle[0] else f"Continuous {lbl.lower()}"
    else:
        label = " → ".join(crop_label(c) for c in cycle)
    if match < 0.6:
        label = f"Mixed: mostly {label}"
    return {"label": label, "sequence": [_FACTS_KEY.get(c, c) for c in cycle], "period": period,
            "match": round(match, 2), "years": years}


# --------------------------------------------------------------------------- fetch
def fetch(field: Field, start: str = START_DATE, end: str = END_DATE) -> dict:
    """Crop at the field point for each CDL year inside [start, end] (clipped to 2008-2025)."""
    if field.region != "charlotte":
        raise ValueError(f"CDL covers the contiguous US only; field {field.id} is in {field.region}")
    y0 = max(FIRST_CDL_YEAR, int(start[:4]))
    y1 = min(LAST_CDL_YEAR, int(end[:4]))
    backend = _backend()
    history: list[dict] = []
    notes: list[str] = []
    used: set[str] = set()
    for year in range(y0, y1 + 1):
        try:
            code, agree = sample_year(year, field.lat, field.lon, backend)
            used.add(backend)
        except Exception as e:
            if backend == "cropscape" and os.environ.get("CDL_BACKEND", "auto").strip().lower() != "cropscape":
                # CropScape is flaky (tunnel/TLS failures seen Nov 2026): same CDL raster from CroplandCROS.
                log(f"[cdl] {field.id} {year}: CropScape failed ({str(e)[:100]}); trying CroplandCROS")
                try:
                    code, agree = sample_year(year, field.lat, field.lon, "croplandcros")
                    used.add("croplandcros")
                except Exception as e2:
                    notes.append(f"{year}: {str(e2)[:160]}")
                    continue
            else:
                notes.append(f"{year}: {str(e)[:160]}")
                log(f"[cdl] {field.id} {year}: {e}")
                continue
        if code is None:
            notes.append(f"{year}: no CDL value at this point")
            continue
        history.append({"year": year, "crop": crop_key(code), "cdlCode": code,
                        "cdlName": CDL_NAMES.get(code, f"Code {code}"), "agreement": round(agree, 2)})
    rotation = detect_rotation(history)
    n_crop = sum(1 for h in history if is_cropland(h["crop"]))
    if history and n_crop < len(history) * 0.75:
        notes.append(f"Only {n_crop} of {len(history)} years are cropland at this point; "
                     "consider moving the field point (run `python -m pipeline.sources.cdl --scan <id>`).")
    src = dict(SOURCE)
    if history:
        src["years"] = f"{history[0]['year']}-{history[-1]['year']}"
    src["url"] = ("https://nassgeodata.gmu.edu/CropScape/" if used == {"cropscape"}
                  else "https://croplandcros.scinet.usda.gov/")
    result = {
        "source": src, "field_id": field.id, "lat": field.lat, "lon": field.lon,
        "backend": "+".join(sorted(used)) or backend,
        "cropHistory": history, "rotation": rotation,
        "isCropland": bool(history) and n_crop >= len(history) * 0.75,
        "croplandYears": n_crop, "notes": notes,
    }
    write_cache("cdl", field.id, result)
    return result


def scan(field: Field, radius_deg: float = 0.03, step_deg: float = 0.006,
         years: range = range(2016, 2026)) -> list[dict]:
    """Look for nearby points that are cropland every year (CroplandCROS backend, one request per
    year for the whole grid). Returns candidates sorted by distance, with their crop strings."""
    pts: list[tuple[float, float]] = []
    k = int(radius_deg / step_deg)
    for i in range(-k, k + 1):
        for j in range(-k, k + 1):
            pts.append((round(field.lat + i * step_deg, 5), round(field.lon + j * step_deg, 5)))
    seqs: dict[int, list[str]] = {i: [] for i in range(len(pts))}
    for year in years:
        for b in range(0, len(pts), 60):  # keep responses small (large ones were cut off)
            vals = _cros_values(year, pts[b:b + 60])
            for i, v in enumerate(vals):
                seqs[b + i].append(crop_key(v) if v is not None else "no data")
    out = []
    for i, s in seqs.items():
        if all(is_cropland(c) for c in s):
            hist = [{"year": y, "crop": c} for y, c in zip(years, s)]
            d = math.hypot(pts[i][0] - field.lat, (pts[i][1] - field.lon) * math.cos(math.radians(field.lat)))
            out.append({"lat": pts[i][0], "lon": pts[i][1], "km": round(d * 111.32, 2),
                        "rotation": detect_rotation(hist)["label"], "crops": s})
    return sorted(out, key=lambda c: c["km"])


def _main(argv: list[str]) -> None:
    _self_test_projection()
    if argv and argv[0] == "--scan":
        for fid in argv[1:] or [f.id for f in FIELDS if f.region == "charlotte"]:
            f = get_field(fid)
            cands = scan(f)
            print(f"{fid} ({f.lat}, {f.lon}): {len(cands)} all-cropland points nearby")
            for c in cands[:12]:
                print(f"  {c['lat']:.5f}, {c['lon']:.5f}  {c['km']:5.2f} km  {c['rotation']:<40} {' '.join(c['crops'])}")
        return
    ids = argv or [f.id for f in FIELDS if f.region == "charlotte"]
    for fid in ids:
        f = get_field(fid)
        r = fetch(f)
        strip = " ".join(f"{h['year'] % 100:02d}:{h['crop']}" for h in r["cropHistory"])
        print(f"{fid} ({f.lat}, {f.lon}) via {r['backend']}: {r['rotation']['label']} "
              f"[seq={r['rotation']['sequence']}, match={r['rotation']['match']}], "
              f"cropland {r['croplandYears']}/{len(r['cropHistory'])} years")
        print(f"  {strip}")
        for n in r["notes"]:
            print(f"  note: {n}")


if __name__ == "__main__":
    _main(sys.argv[1:])
