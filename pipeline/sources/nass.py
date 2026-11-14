"""USDA NASS QuickStats county yields (corn, soybeans, wheat) for the six Charlotte-area counties.

API docs: https://quickstats.nass.usda.gov/api
    GET https://quickstats.nass.usda.gov/api/api_GET/?key=<NASS_API_KEY>&format=JSON&<filters>
    Response: {"data": [{"year": 2020, "county_name": "UNION", "short_desc": "...", "Value": "1,234", ...}]}
    Max 50,000 rows per request. Value is a string with thousands separators, or a suppression code
    such as "(D)" (withheld to avoid disclosing individual operations), "(Z)" or "(NA)".
One request per (commodity, statistic) for all NC counties, filtered here: 3 x 2 county requests plus
3 state-level yield requests. Responses are cached under .cache/pipeline/http/nass/.

Output (plain dict, cached at .cache/pipeline/nass/<field_id>.json):
    {
      "source": <Source>, "field_id", "county": "UNION",
      "crops": {"corn": {"label": "Corn, grain", "unit": "bu/acre",
                         "yield":   [{"year": 2010, "value": 98.5}, ...],   # field's county
                         "harvested_acres": [{"year": .., "value": ..}],
                         "state_yield": [{"year": .., "value": ..}],          # NC average
                         "trend_per_year": float | None, "mean_last5": float | None,
                         "ratio_to_state_last5": float | None}, "soybean": {...}, "wheat": {...}},
      "region": {"<COUNTY>": {"corn": [{"year", "value"}], ...}},   # all six counties, yields
      "notes": [str],
    }
"""

from __future__ import annotations

import sys
from statistics import mean

from pipeline.common import env, http_get, log, source, write_cache
from pipeline.config import END_DATE, FIELDS, START_DATE, Field, get_field

API_URL = "https://quickstats.nass.usda.gov/api/api_GET/"
STATE = "NC"
COUNTIES = ["MECKLENBURG", "UNION", "CABARRUS", "ROWAN", "IREDELL", "STANLY"]

# short_desc values as published in QuickStats (NC county estimates use WHEAT, WINTER).
CROPS = {
    "corn": {"commodity": "CORN", "label": "Corn, grain",
             "yield": "CORN, GRAIN - YIELD, MEASURED IN BU / ACRE",
             "area": "CORN, GRAIN - ACRES HARVESTED", "unit": "bu/acre"},
    "soybean": {"commodity": "SOYBEANS", "label": "Soybeans",
                "yield": "SOYBEANS - YIELD, MEASURED IN BU / ACRE",
                "area": "SOYBEANS - ACRES HARVESTED", "unit": "bu/acre"},
    "wheat": {"commodity": "WHEAT", "label": "Winter wheat",
              "yield": "WHEAT, WINTER - YIELD, MEASURED IN BU / ACRE",
              "area": "WHEAT, WINTER - ACRES HARVESTED", "unit": "bu/acre"},
}

SOURCE = source("NASS Quick Stats county estimates", "USDA", "https://quickstats.nass.usda.gov/",
                resolution="county")
NEEDS_CREDENTIALS = ["NASS_API_KEY"]
REGIONS = ["charlotte"]


def parse_value(v) -> float | None:
    """'1,234.5' -> 1234.5; suppression codes like '(D)', '(Z)', '(NA)' -> None."""
    if v is None:
        return None
    s = str(v).strip().replace(",", "")
    if not s or s.startswith("("):
        return None
    try:
        return float(s)
    except ValueError:
        return None


def _query(short_desc: str, agg_level: str, year_ge: int, year_le: int) -> list[dict]:
    key = env("NASS_API_KEY")
    params = {
        "key": key, "format": "JSON", "source_desc": "SURVEY", "state_alpha": STATE,
        "agg_level_desc": agg_level, "short_desc": short_desc, "reference_period_desc": "YEAR",
        "year__GE": year_ge, "year__LE": year_le,
    }
    slug = short_desc.split(" - ")[0].replace(",", "").replace(" ", "_").lower()
    stat = "yield" if "YIELD" in short_desc else "acres"
    try:
        # Source: https://quickstats.nass.usda.gov/api/api_GET/ (USDA NASS Quick Stats API)
        data = http_get(API_URL, params=params, timeout=120,
                        cache_key=f"nass/{agg_level.lower()}_{slug}_{stat}_{year_ge}_{year_le}.json")
    except RuntimeError as e:
        # QuickStats answers HTTP 400 {"error": ["no data"]} when nothing matches.
        if "no data" in str(e).lower():
            return []
        raise
    if isinstance(data, dict) and data.get("error"):
        raise RuntimeError(f"QuickStats error: {data['error']}")
    return data.get("data", []) if isinstance(data, dict) else []


def _series(rows: list[dict], county: str | None) -> list[dict]:
    out: dict[int, float] = {}
    for r in rows:
        if county is not None and str(r.get("county_name", "")).upper() != county:
            continue
        val = parse_value(r.get("Value"))
        if val is None:
            continue
        out[int(r["year"])] = val
    return [{"year": y, "value": out[y]} for y in sorted(out)]


def _trend(series: list[dict]) -> float | None:
    """Least-squares slope (value per year); None with fewer than 5 points."""
    if len(series) < 5:
        return None
    xs = [p["year"] for p in series]
    ys = [p["value"] for p in series]
    mx, my = mean(xs), mean(ys)
    den = sum((x - mx) ** 2 for x in xs)
    return round(sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / den, 3) if den else None


def county_of(field: Field) -> str:
    """'Union County, NC' -> 'UNION'."""
    return field.county.split(",")[0].replace("County", "").strip().upper()


def fetch(field: Field, start: str = START_DATE, end: str = END_DATE) -> dict:
    if field.region != "charlotte":
        raise ValueError(f"NASS QuickStats covers the US only; field {field.id} is in {field.region}")
    y0, y1 = int(start[:4]), int(end[:4])
    county = county_of(field)
    notes: list[str] = []
    if county not in COUNTIES:
        notes.append(f"{county} is not one of the six study counties; queried anyway.")
    crops: dict[str, dict] = {}
    region: dict[str, dict] = {c: {} for c in COUNTIES}
    for key, spec in CROPS.items():
        y_rows = _query(spec["yield"], "COUNTY", y0, y1)
        a_rows = _query(spec["area"], "COUNTY", y0, y1)
        s_rows = _query(spec["yield"], "STATE", y0, y1)
        ys, st = _series(y_rows, county), _series(s_rows, None)
        last5 = [p["value"] for p in ys if p["year"] > y1 - 5]
        st5 = {p["year"]: p["value"] for p in st}
        ratios = [p["value"] / st5[p["year"]] for p in ys if p["year"] > y1 - 5 and st5.get(p["year"])]
        if not ys:
            notes.append(f"No published {spec['label']} yields for {county} County "
                         "(NASS often withholds or combines small counties).")
        crops[key] = {
            "label": spec["label"], "unit": spec["unit"], "yield": ys,
            "harvested_acres": _series(a_rows, county), "state_yield": st,
            "trend_per_year": _trend(ys),
            "mean_last5": round(mean(last5), 1) if last5 else None,
            "ratio_to_state_last5": round(mean(ratios), 3) if ratios else None,
        }
        for c in COUNTIES:
            region[c][key] = _series(y_rows, c)
    src = dict(SOURCE)
    years = sorted({p["year"] for c in crops.values() for p in c["yield"]})
    if years:
        src["years"] = f"{years[0]}-{years[-1]}"
    result = {"source": src, "field_id": field.id, "county": county, "crops": crops,
              "region": region, "notes": notes}
    write_cache("nass", field.id, result)
    return result


def _main(argv: list[str]) -> None:
    ids = argv or [f.id for f in FIELDS if f.region == "charlotte"]
    for fid in ids:
        f = get_field(fid)
        r = fetch(f)
        parts = []
        for k, c in r["crops"].items():
            last = c["yield"][-1] if c["yield"] else None
            parts.append(f"{k}: {len(c['yield'])} yrs, last {last['year']}={last['value']} {c['unit']}"
                         if last else f"{k}: none")
        print(f"{fid} ({r['county']}): " + "; ".join(parts))
        for n in r["notes"]:
            log(f"  note: {n}")


if __name__ == "__main__":
    _main(sys.argv[1:])
