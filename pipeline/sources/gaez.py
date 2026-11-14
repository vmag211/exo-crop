"""FAO GAEZ v4 crop suitability at a point (F6, Choluteca): maize, sorghum, phaseolus bean, and cowpea as a
stand-in for velvet bean (mucuna is NOT a GAEZ v4 crop; the full crop list was checked on 2026-11-14).

Programmatic access (no key), verified live on 2026-11-14:
    GAEZ v4 Theme 4 "Suitability and Attainable Yield" ArcGIS ImageServer
        https://gaez-services.fao.org/server/rest/services/res05/ImageServer
    1. /query  (catalog: one row per GeoTIFF, with name, crop, model, rcp, year, input_level, water_supply,
       units, download_url). Rasters are found by name + model + period, never by hard-coded objectid.
    2. /getSamples with mosaicRule {"mosaicMethod":"esriMosaicLockRaster","lockRasterIds":[<objectid>]}
       returns the pixel value at the point (5 arc-minute grid, ~9 km). Only the first locked raster is
       sampled, so it is one call per raster (all cached).
    GAEZ portal / data access page: https://gaez.fao.org/pages/data-access-download
    The same rasters are public GeoTIFFs (download_url), e.g.
        https://s3.eu-west-1.amazonaws.com/data.gaezdev.aws.fao.org/res05/CRUTS32/Hist/8110H/sxHr_mze.tif

Layer names: <var><input><water>_<crop>, input H(igh)/L(ow), water r = rainfed. Variables used:
    sx  suitability index 0-10000, all land in grid cell (we report SI 0-100)
    si  suitability class, all land in grid cell
    yx  attainable yield of the best suitability class in the cell (kg DW/ha)
Low input (sxLr) is the closer match for Choluteca smallholders; high input is shown for contrast.

Class codes: the service legend lists (in order) NA, Very high (SI>75), High (>63), Good (>50), Medium (>35),
Moderate (>20), Marginal (>10), Very marginal (>0), Not suitable, No cultivation, Water. We map codes 0..10 in
that order (code 1 = Very high was confirmed at Choluteca where SI = 95.9, code 0 over the ocean); the other
codes are UNVERIFIED, so we also derive the class from SI with the legend thresholds ("classFromIndex").
The two can legitimately differ (e.g. sorghum low input: SI 53.9 but class code 4): the class layer and the
cell-average index are computed separately by GAEZ. Prefer the index for scoring.

Licence: the GAEZ v4 documentation is CC BY-NC-SA 3.0 IGO and the data are understood to carry the same
terms (non-commercial; fine for a Space Apps demo). Confirm on the portal before any commercial use.

Fallback when the service is down: download the GeoTIFF from its download_url and call
sample_geotiff(path, lat, lon) (needs rasterio, listed as a proposed dependency).
"""

from __future__ import annotations

import json
import statistics
import sys

from pipeline.common import http_get, log, source, write_cache
from pipeline.config import END_DATE, FIELDS, START_DATE, Field, get_field

SERVICE = "https://gaez-services.fao.org/server/rest/services/res05/ImageServer"  # GAEZ v4 Theme 4
PORTAL_URL = "https://gaez.fao.org/pages/data-access-download"

SOURCE: dict = source(
    dataset="FAO GAEZ v4 crop suitability (rainfed)",
    provider="FAO",
    url=PORTAL_URL,
    years="1981-2010; 2041-2070 projections",
    resolution="5 arc-min (~9 km)",
)
NEEDS_CREDENTIALS: list[str] = []
REGIONS: list[str] = ["honduras"]

CROPS: dict[str, dict] = {
    "maize": {"code": "mze", "gaezCrop": "Maize"},
    "sorghum": {"code": "srg", "gaezCrop": "Sorghum"},
    "beans": {"code": "phb", "gaezCrop": "Phaseolus bean"},
    "velvet-bean": {"code": "cow", "gaezCrop": "Cowpea",
                    "proxy": "Velvet bean (Mucuna) is not in GAEZ v4; cowpea is used as the nearest "
                             "warm-season legume proxy."},
}
INPUTS = {"low": "L", "high": "H"}
HIST = {"model": "CRUTS32", "year": "1981-2010"}
FUTURE_PERIOD = "2041-2070"
FUTURE_RCPS = ["RCP4.5", "RCP8.5"]

CLASS_LABELS = ["NA", "Very high", "High", "Good", "Medium", "Moderate", "Marginal", "Very marginal",
                "Not suitable", "No cultivation", "Water"]
SI_THRESHOLDS = [(75, "Very high"), (63, "High"), (50, "Good"), (35, "Medium"), (20, "Moderate"),
                 (10, "Marginal"), (0, "Very marginal")]


def class_from_index(si: float | None) -> str | None:
    if si is None:
        return None
    for t, label in SI_THRESHOLDS:
        if si > t:
            return label
    return "Not suitable"


def _catalog(where: str, key: str) -> list[dict]:
    params = {
        "where": where,
        "outFields": "objectid,name,crop,model,rcp,year,input_level,water_supply,units,download_url",
        "returnGeometry": "false",
        "f": "json",
    }
    # Source: GAEZ v4 res05 ImageServer catalog query,
    # https://gaez-services.fao.org/server/rest/services/res05/ImageServer/query
    resp = http_get(f"{SERVICE}/query", params=params, cache_key=f"gaez/catalog_{key}.json", timeout=90)
    if "error" in resp:
        raise RuntimeError(f"GAEZ catalog query failed: {resp['error']}")
    return [f["attributes"] for f in resp.get("features", [])]


def _sample(objectid: int, lat: float, lon: float) -> float | None:
    params = {
        "geometry": json.dumps({"x": lon, "y": lat, "spatialReference": {"wkid": 4326}}),
        "geometryType": "esriGeometryPoint",
        "mosaicRule": json.dumps({"mosaicMethod": "esriMosaicLockRaster", "lockRasterIds": [objectid]}),
        "returnFirstValueOnly": "true",
        "f": "json",
    }
    # Source: GAEZ v4 res05 ImageServer getSamples,
    # https://gaez-services.fao.org/server/rest/services/res05/ImageServer/getSamples
    resp = http_get(f"{SERVICE}/getSamples", params=params, timeout=90,
                    cache_key=f"gaez/sample_{objectid}_{lat:.4f}_{lon:.4f}.json")
    if "error" in resp:  # the service answers 400 "Invalid or missing input parameters" over NoData pixels
        return None
    samples = resp.get("samples") or []
    if not samples:
        return None
    try:
        return float(samples[0]["value"])
    except (TypeError, ValueError, KeyError):
        return None


def _names(code: str, variables: list[str]) -> list[str]:
    return [f"{v}{i}r_{code}" for v in variables for i in INPUTS.values()]


def fetch(field: Field, start: str = START_DATE, end: str = END_DATE, include_future: bool = True) -> dict:
    """Static dict: {"source", "field_id", "lat", "lon", "crops": {<crop>: {...}}, "notes": [...]}.

    Per crop and input level ("low"/"high"): suitabilityIndex (0-100), suitabilityClass (service code + label),
    classFromIndex, attainableYieldKgHa (kg dry weight/ha), and future suitabilityIndex for 2041-2070 under
    RCP4.5 / RCP8.5 (mean, min, max over the 5 GAEZ GCMs). start/end are ignored (climatological data)."""
    crops_out: dict[str, dict] = {}
    for crop, meta in CROPS.items():
        code = meta["code"]
        hist_names = _names(code, ["sx", "si", "yx"])
        name_list = ",".join(f"'{n}'" for n in hist_names)
        rows = _catalog(f"name IN ({name_list}) AND model='{HIST['model']}' AND year='{HIST['year']}'",
                        f"hist_{code}")
        by_name = {r["name"]: r for r in rows}

        entry: dict = {"gaezCrop": meta["gaezCrop"]}
        if "proxy" in meta:
            entry["proxyNote"] = meta["proxy"]
        for level, letter in INPUTS.items():
            def val(var: str) -> tuple[float | None, str | None]:
                r = by_name.get(f"{var}{letter}r_{code}")
                if not r:
                    return None, None
                return _sample(r["objectid"], field.lat, field.lon), r.get("download_url")

            sx, sx_url = val("sx")
            si, _ = val("si")
            yx, _ = val("yx")
            si_index = round(sx / 100.0, 1) if sx is not None else None
            code_i = int(si) if si is not None else None
            entry[level] = {
                "suitabilityIndex": si_index,
                "suitabilityClass": {
                    "code": code_i,
                    "label": CLASS_LABELS[code_i] if code_i is not None and 0 <= code_i < len(CLASS_LABELS) else None,
                },
                "classFromIndex": class_from_index(si_index),
                "attainableYieldKgHa": round(yx) if yx is not None else None,
                "rasterUrl": sx_url,
            }

        if include_future:
            # GAEZ v4 publishes future (RCP) layers for HIGH input only; low input is historical only
            # (checked in the catalog 2026-11-14), so entry["low"]["future"] stays absent.
            letter = INPUTS["high"]
            fut_name = f"sx{letter}r_{code}"
            rcps = ",".join(f"'{r}'" for r in FUTURE_RCPS)
            frows = _catalog(f"name='{fut_name}' AND year='{FUTURE_PERIOD}' AND rcp IN ({rcps})",
                             f"future_{code}_{FUTURE_PERIOD}_H")
            for level in ("high",):
                fut: dict[str, dict] = {}
                for rcp in FUTURE_RCPS:
                    vals = []
                    models = []
                    for r in frows:
                        if r["name"] == fut_name and r["rcp"] == rcp:
                            v = _sample(r["objectid"], field.lat, field.lon)
                            if v is not None:
                                vals.append(v / 100.0)
                                models.append(r["model"])
                    fut[rcp] = {
                        "period": FUTURE_PERIOD,
                        "meanIndex": round(statistics.fmean(vals), 1) if vals else None,
                        "minIndex": round(min(vals), 1) if vals else None,
                        "maxIndex": round(max(vals), 1) if vals else None,
                        "models": sorted(models),
                    }
                entry[level]["future"] = fut
        crops_out[crop] = entry

    result = {
        "source": SOURCE,
        "field_id": field.id,
        "lat": field.lat,
        "lon": field.lon,
        "waterSupply": "rainfed",
        "baseline": f"{HIST['model']} {HIST['year']}",
        "crops": crops_out,
        "notes": [
            "Suitability index 0-100 for all land in the ~9 km grid cell; not field-level.",
            "Low input = traditional smallholder management; high input = improved, mechanised.",
            CROPS["velvet-bean"]["proxy"],
            "GAEZ v4 data: FAO & IIASA, CC BY-NC-SA 3.0 IGO.",
        ],
    }
    write_cache("gaez", field.id, result)
    return result


def sample_geotiff(path: str, lat: float, lon: float) -> float | None:
    """Manual fallback: value of a downloaded GAEZ GeoTIFF at a point.

    Manual step: open the layer's download_url (see the module docstring or the GAEZ portal Data Viewer at
    https://gaez.fao.org/pages/data-viewer), save the .tif under .cache/pipeline/gaez/tif/, then call this.
    Needs rasterio (proposed dependency, not installed)."""
    try:
        import rasterio  # type: ignore[import-not-found]
    except ImportError as e:
        raise RuntimeError("sample_geotiff needs rasterio (pip install rasterio in the pipeline venv)") from e
    with rasterio.open(path) as ds:
        value = next(ds.sample([(lon, lat)]))[0]
        if ds.nodata is not None and value == ds.nodata:
            return None
        return float(value)


if __name__ == "__main__":
    # Usage: python -m pipeline.sources.gaez [field_id] [--no-future]
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    targets = [get_field(args[0])] if args else [f for f in FIELDS if f.region in REGIONS]
    for f in targets:
        log(f"[gaez] sampling {f.id} at {f.lat},{f.lon} (one cached request per raster)")
        r = fetch(f, include_future="--no-future" not in sys.argv)
        print(f"{f.id} ({r['baseline']}, rainfed):")
        for crop, e in r["crops"].items():
            lo, hi = e["low"], e["high"]
            fut = hi.get("future", {}).get("RCP8.5", {}).get("meanIndex")
            print(f"  {crop:<12} low SI {lo['suitabilityIndex']} ({lo['classFromIndex']}), "
                  f"high SI {hi['suitabilityIndex']} ({hi['classFromIndex']}), "
                  f"yield(high) {hi['attainableYieldKgHa']} kg/ha, high SI 2041-70 RCP8.5 {fut}"
                  + ("  [proxy: cowpea]" if "proxyNote" in e else ""))
