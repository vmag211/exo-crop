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

# Prices received by NC farmers (state level, marketing-year average), paired with a yield series so
# the market score compares revenue per acre, not price per unit. `to_price_unit` converts one yield
# unit into the price unit (grain sorghum: 1 bu = 56 lb = 0.56 cwt). Keys match crop_facts.json.
PRICES = {
    "corn": {"price": "CORN, GRAIN - PRICE RECEIVED, MEASURED IN $ / BU", "price_unit": "$/bu",
             "yield": "CORN, GRAIN - YIELD, MEASURED IN BU / ACRE", "yield_unit": "bu/acre", "to_price_unit": 1.0},
    "soybean": {"price": "SOYBEANS - PRICE RECEIVED, MEASURED IN $ / BU", "price_unit": "$/bu",
                "yield": "SOYBEANS - YIELD, MEASURED IN BU / ACRE", "yield_unit": "bu/acre", "to_price_unit": 1.0},
    "wheat": {"price": "WHEAT, WINTER - PRICE RECEIVED, MEASURED IN $ / BU", "price_unit": "$/bu",
              "yield": "WHEAT, WINTER - YIELD, MEASURED IN BU / ACRE", "yield_unit": "bu/acre", "to_price_unit": 1.0},
    "sorghum": {"price": "SORGHUM, GRAIN - PRICE RECEIVED, MEASURED IN $ / CWT", "price_unit": "$/cwt",
                "yield": "SORGHUM, GRAIN - YIELD, MEASURED IN BU / ACRE", "yield_unit": "bu/acre", "to_price_unit": 0.56},
    "hay": {"price": "HAY, (EXCL ALFALFA) - PRICE RECEIVED, MEASURED IN $ / TON", "price_unit": "$/ton",
            "yield": "HAY, (EXCL ALFALFA) - YIELD, MEASURED IN TONS / ACRE", "yield_unit": "tons/acre", "to_price_unit": 1.0},
    "alfalfa": {"price": "HAY, ALFALFA - PRICE RECEIVED, MEASURED IN $ / TON", "price_unit": "$/ton",
                "yield": "HAY, ALFALFA - YIELD, MEASURED IN TONS / ACRE", "yield_unit": "tons/acre", "to_price_unit": 1.0},
}
PRICE_YEARS = 5          # average the last five marketing years
SCORE_FLOOR, SCORE_SPAN = 20, 75   # market score = 20 + 75 * revenue / best revenue, so the best crop scores 95

SOURCE = source("NASS Quick Stats county estimates", "USDA", "https://quickstats.nass.usda.gov/",
                resolution="county")
PRICE_SOURCE = source("NASS Quick Stats prices received (NC, marketing year)", "USDA",
                      "https://quickstats.nass.usda.gov/", resolution="state")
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


def _query(short_desc: str, agg_level: str, year_ge: int, year_le: int, period: str = "YEAR") -> list[dict]:
    key = env("NASS_API_KEY")
    params = {
        "key": key, "format": "JSON", "source_desc": "SURVEY", "state_alpha": STATE,
        "agg_level_desc": agg_level, "short_desc": short_desc, "reference_period_desc": period,
        "year__GE": year_ge, "year__LE": year_le,
    }
    slug = short_desc.split(" - ")[0].replace(",", "").replace("(", "").replace(")", "").replace(" ", "_").lower()
    stat = "price" if "PRICE" in short_desc else "yield" if "YIELD" in short_desc else "acres"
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


def _avg_last(series: list[dict], y1: int, n: int = PRICE_YEARS) -> float | None:
    vals = [p["value"] for p in series if y1 - n < p["year"] <= y1]
    return round(mean(vals), 2) if vals else None


def fetch_prices(y1: int, county_yields: dict[str, float | None] | None = None) -> dict:
    """Marketing-year prices and revenue per acre for each crop in PRICES, plus a 0-100 market score.

    Revenue per acre = average price (last PRICE_YEARS marketing years) x average yield, using the
    field's county yield when given (corn, soybean, wheat) and the NC state yield otherwise.
    Returns {"source", "years", "crops": {key: {...}}, "market": {key: score}, "notes": [...]}.
    """
    county_yields = county_yields or {}
    crops: dict[str, dict] = {}
    notes: list[str] = []
    y0 = y1 - PRICE_YEARS - 1

    def rows(short_desc: str, period: str = "YEAR") -> list[dict]:
        # QuickStats answers "bad request - invalid query" for some series with no recent NC survey
        # estimates (e.g. grain sorghum yield); treat that like "no data" so the crop falls back.
        try:
            return _query(short_desc, "STATE", y0, y1, period=period)
        except RuntimeError as e:
            if "invalid query" in str(e).lower():
                return []
            raise

    for key, spec in PRICES.items():
        price = _avg_last(_series(rows(spec["price"], "MARKETING YEAR"), None), y1)
        state_yield = _avg_last(_series(rows(spec["yield"]), None), y1)
        yld = county_yields.get(key) or state_yield
        revenue = round(price * yld * spec["to_price_unit"]) if price and yld else None
        if revenue is None:
            notes.append(f"No recent NC price or yield for {key}; its market score falls back to the crop facts table.")
        crops[key] = {"price": price, "price_unit": spec["price_unit"], "yield": yld,
                      "yield_unit": spec["yield_unit"],
                      "yield_basis": "county" if county_yields.get(key) else "state",
                      "revenue_per_acre": revenue}
    best = max((c["revenue_per_acre"] for c in crops.values() if c["revenue_per_acre"]), default=None)
    market = {k: round(SCORE_FLOOR + SCORE_SPAN * c["revenue_per_acre"] / best)
              for k, c in crops.items() if best and c["revenue_per_acre"]}
    if "soybean" in market:
        market.setdefault("soybean-dc", market["soybean"])  # same crop and price; scoring adds the extra-harvest bonus
    notes.append("Market scores use gross revenue per acre (price x yield), not profit: seed, fertilizer "
                 "and other costs differ by crop and are not included.")
    src = dict(PRICE_SOURCE)
    src["years"] = f"{y1 - PRICE_YEARS + 1}-{y1}"
    return {"source": src, "years": src["years"], "crops": crops, "market": market, "notes": notes}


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
    # Prices and the market score (picked up by build.py as static["market"] for rotation scoring).
    prices = fetch_prices(y1, {k: c["mean_last5"] for k, c in crops.items()})
    notes.extend(prices["notes"])
    result = {"source": src, "field_id": field.id, "county": county, "crops": crops,
              "region": region, "prices": prices, "market": prices["market"], "notes": notes}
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
