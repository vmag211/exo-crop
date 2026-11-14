"""MODIS MOD13Q1 (Terra, Collection 6.1) 250 m 16-day NDVI at a point, with quality filtering.

Access: ORNL DAAC MODIS/VIIRS Land Product Subsets REST web service. No key needed. Standard library only.
    Docs:     https://modis.ornl.gov/data/modis_webservice.html
    Base URL: https://modis.ornl.gov/rst/api/v1/
    Endpoints used:
        GET /{product}/dates?latitude=..&longitude=..            -> {"dates": [{"modis_date": "A2000049", "calendar_date": "2000-02-18"}, ...]}
        GET /{product}/subset?latitude=..&longitude=..&band=..&startDate=A2000049&endDate=A2000193
            &kmAboveBelow=0&kmLeftRight=0                      -> {"subset": [{"calendar_date", "data": [int]}], "scale": "0.0001", ...}
    The service returns at most 10 composite dates per subset request, so requests are chunked by 10.

Quality filter: 250m_16_days_pixel_reliability (0 good, 1 marginal, 2 snow/ice, 3 cloudy, -1 fill).
    "ndvi"      = scaled NDVI where reliability in {0, 1}, else None   (the series analyses should use)
    "ndvi_raw"  = scaled NDVI regardless of quality (fill -3000 -> None)
    "reliability" = pixel reliability rank (int as float)
Dates are the first day of each 16-day composite period (the pixel's actual acquisition day lies inside it).

Fallback if Terra MODIS stops producing (Terra is past its design life): VIIRS SNPP VNP13A1 (500 m, 16-day),
bands "500_m_16_days_NDVI" / "500_m_16_days_pixel_reliability" (verified on the service's /VNP13A1/bands).
Use fetch(field, product="VNP13A1").
"""

from __future__ import annotations

import sys

from pipeline.common import http_get, log, source, write_cache
from pipeline.config import END_DATE, FIELDS, START_DATE, Field, get_field

NAME = "modis"
NEEDS_CREDENTIALS: list[str] = []

# https://modis.ornl.gov/data/modis_webservice.html
BASE_URL = "https://modis.ornl.gov/rst/api/v1"
DOCS_URL = "https://modis.ornl.gov/data/modis_webservice.html"

PRODUCTS = {
    # product: (ndvi band, reliability band, resolution label, dataset label)
    "MOD13Q1": ("250m_16_days_NDVI", "250m_16_days_pixel_reliability", "250 m, 16-day",
                "MODIS Terra MOD13Q1 v061 NDVI"),
    "VNP13A1": ("500_m_16_days_NDVI", "500_m_16_days_pixel_reliability", "500 m, 16-day",
                "VIIRS SNPP VNP13A1 v002 NDVI"),
}
DEFAULT_PRODUCT = "MOD13Q1"
CHUNK = 10                   # max dates per subset request (ORNL service limit)
GOOD_RELIABILITY = {0, 1}    # good + marginal
NDVI_FILL = -3000
NDVI_VALID = (-2000, 10000)

SOURCE = source(
    dataset=PRODUCTS[DEFAULT_PRODUCT][3],
    provider="NASA",
    url=DOCS_URL,
    years="2000-2025",
    resolution=PRODUCTS[DEFAULT_PRODUCT][2],
)


def _point_params(field: Field) -> dict:
    return {"latitude": f"{field.lat:.5f}", "longitude": f"{field.lon:.5f}"}


def list_dates(field: Field, product: str = DEFAULT_PRODUCT) -> list[dict]:
    # ORNL DAAC dates endpoint: https://modis.ornl.gov/data/modis_webservice.html
    resp = http_get(f"{BASE_URL}/{product}/dates", params=_point_params(field), timeout=120,
                    cache_key=f"modis/{product}/{field.id}_dates.json")
    return resp.get("dates", [])


def _subset(field: Field, product: str, band: str, d0: str, d1: str) -> dict[str, int | None]:
    """Return {calendar_date: raw int or None} for one band and one chunk of composite dates."""
    params = {**_point_params(field), "band": band, "startDate": d0, "endDate": d1,
              "kmAboveBelow": 0, "kmLeftRight": 0}
    # ORNL DAAC subset endpoint: https://modis.ornl.gov/data/modis_webservice.html
    resp = http_get(f"{BASE_URL}/{product}/subset", params=params, timeout=180, retries=5,
                    cache_key=f"modis/{product}/{field.id}/{band}_{d0}_{d1}.json")
    out: dict[str, int | None] = {}
    for row in resp.get("subset", []):
        data = row.get("data") or []
        out[row["calendar_date"]] = int(data[0]) if data and data[0] is not None else None
    return out


def fetch(field: Field, start: str = START_DATE, end: str = END_DATE, product: str = DEFAULT_PRODUCT) -> dict:
    ndvi_band, rel_band, res_label, ds_label = PRODUCTS[product]
    all_dates = [d for d in list_dates(field, product) if start <= d["calendar_date"] <= end]
    if not all_dates:
        raise RuntimeError(f"No {product} composites for {field.id} between {start} and {end}")

    ndvi_raw: dict[str, int | None] = {}
    rel_raw: dict[str, int | None] = {}
    chunks = [all_dates[i:i + CHUNK] for i in range(0, len(all_dates), CHUNK)]
    for n, chunk in enumerate(chunks, 1):
        d0, d1 = chunk[0]["modis_date"], chunk[-1]["modis_date"]
        if n == 1 or n % 10 == 0 or n == len(chunks):
            log(f"[modis] {field.id} {product} chunk {n}/{len(chunks)} ({chunk[0]['calendar_date']})")
        ndvi_raw.update(_subset(field, product, ndvi_band, d0, d1))
        rel_raw.update(_subset(field, product, rel_band, d0, d1))

    dates = [d["calendar_date"] for d in all_dates]
    ndvi, ndvi_all, rel = [], [], []
    for d in dates:
        raw = ndvi_raw.get(d)
        val = None
        if raw is not None and raw != NDVI_FILL and NDVI_VALID[0] <= raw <= NDVI_VALID[1]:
            val = round(raw * 0.0001, 4)
        r = rel_raw.get(d)
        r = None if r is None or r < 0 else r
        ndvi_all.append(val)
        rel.append(None if r is None else float(r))
        ndvi.append(val if (val is not None and r in GOOD_RELIABILITY) else None)

    good = sum(v is not None for v in ndvi)
    result = {
        "source": source(dataset=ds_label, provider="NASA", url=DOCS_URL,
                         years=f"{dates[0][:4]}-{dates[-1][:4]}", resolution=res_label),
        "field_id": field.id,
        "dates": dates,
        "vars": {"ndvi": ndvi, "ndvi_raw": ndvi_all, "reliability": rel},
        "units": {"ndvi": "NDVI (-1..1)", "ndvi_raw": "NDVI (-1..1)", "reliability": "rank 0-3"},
        "meta": {
            "product": product,
            "composite_days": 16,
            "date_convention": "first day of the 16-day composite period",
            "quality_filter": "ndvi kept where pixel_reliability in {0 good, 1 marginal}",
            "valid_fraction": round(good / len(dates), 3) if dates else 0.0,
            "pixel": "single pixel containing the field point (kmAboveBelow=0, kmLeftRight=0)",
        },
    }
    write_cache(NAME, field.id, result)
    return result


if __name__ == "__main__":
    # Usage: python -m pipeline.sources.modis [field_id] [start YYYY-MM-DD] [end YYYY-MM-DD]
    args = sys.argv[1:]
    fields = [get_field(args[0])] if args else FIELDS
    s = args[1] if len(args) > 1 else START_DATE
    e = args[2] if len(args) > 2 else END_DATE
    for f in fields:
        ts = fetch(f, s, e)
        vals = [v for v in ts["vars"]["ndvi"] if v is not None]
        print(f"{f.id}: {len(ts['dates'])} composites {ts['dates'][0]}..{ts['dates'][-1]}, "
              f"{len(vals)} good, mean NDVI {sum(vals) / len(vals):.3f}" if vals else f"{f.id}: no good NDVI")
