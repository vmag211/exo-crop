"""USDA AMS My Market News (MARS API) prices for corn, soybeans, wheat and hay near North Carolina.

API docs: https://mymarketnews.ams.usda.gov/mymarketnews-api
    Base:  https://marsapi.ams.usda.gov/services/v1.2/reports
    Auth:  HTTP Basic, username = your API key, empty password (curl -u <key>:)
           https://mymarketnews.ams.usda.gov/mymarketnews-api/authentication
    Data:  GET /services/v1.2/reports/<slug_id>?q=report_begin_date=MM/DD/YYYY:MM/DD/YYYY
           (filter syntax: https://mymarketnews.ams.usda.gov/mymarketnews-api/filtering)
    Without a key the API answers HTTP 403 (checked Nov 2026).

Reports (slug ids from the My Market News report pages):
    3156  North Carolina Cash Grain Bids (AMS_3156, daily, Raleigh NC office): corn, soybeans, wheat
          https://mymarketnews.ams.usda.gov/viewReport/3156
    3166  Virginia Hay Report (RH_GR310): no NC hay report was found on My Market News, so the
          nearest state report is used. Override with AMS_HAY_SLUGS="3166,3793" (3793 = Tennessee
          Direct Hay Report). https://mymarketnews.ams.usda.gov/viewReport/3166
Override the grain slug with AMS_GRAIN_SLUG.

UNVERIFIED (docs site timed out from our sandbox and no key was available): the exact result column
names. Parsing is defensive: it looks for a commodity column and the first price-like column among
avg_price / price_avg / wtd_avg_price / price, or the mid of price_min and price_max. Run this module
once with a key and check "columns" in the output.

Output (plain dict, cached at .cache/pipeline/ams/<field_id>.json; identical for every NC field):
    {
      "source": <Source>, "field_id", "state": "NC",
      "prices": {"corn": {"unit": "$/bu", "monthly": [{"month": "2024-01", "avg": 4.62, "n": 21}],
                          "annual": [{"year": 2024, "avg": 4.5}], "latest": {"date", "avg"},
                          "mean_last3y": float, "cv_last3y": float, "report": "3156"},
                 "soybean": {...}, "wheat": {...}, "hay": {...}},
      "columns": {"<slug>": [column names seen]}, "notes": [str],
    }
"""

from __future__ import annotations

import base64
import os
import re
import sys
from collections import defaultdict
from datetime import date, datetime
from statistics import mean, pstdev

from pipeline.common import env, http_get, log, source, write_cache
from pipeline.config import END_DATE, FIELDS, Field, get_field

API_URL = "https://marsapi.ams.usda.gov/services/v1.2/reports"
GRAIN_SLUG = os.environ.get("AMS_GRAIN_SLUG", "3156").strip() or "3156"
HAY_SLUGS = [s.strip() for s in os.environ.get("AMS_HAY_SLUGS", "3166").split(",") if s.strip()]
PRICE_START_YEAR = 2019  # market fit needs recent prices, not 25 years

SOURCE = source("My Market News: NC Cash Grain Bids and regional hay reports", "USDA",
                "https://mymarketnews.ams.usda.gov/viewReport/3156")
NEEDS_CREDENTIALS = ["AMS_API_KEY"]
REGIONS = ["charlotte"]

_COMMODITY_PATTERNS = [
    ("soybean", re.compile(r"soy", re.I)),
    ("wheat", re.compile(r"wheat", re.I)),
    ("corn", re.compile(r"\bcorn\b", re.I)),
    ("hay", re.compile(r"\bhay\b|alfalfa|grass|bermuda|fescue|orchard", re.I)),
]
_PRICE_KEYS = ("avg_price", "price_avg", "wtd_avg_price", "weighted_avg_price", "avg", "price",
               "bid", "cash_price", "price_mostly")
_DATE_KEYS = ("report_date", "report_end_date", "published_date", "report_begin_date")


def _auth_header() -> dict:
    key = env("AMS_API_KEY")
    token = base64.b64encode(f"{key}:".encode()).decode()
    return {"Authorization": f"Basic {token}"}


def _norm(k: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", k.strip().lower()).strip("_")


def _num(v) -> float | None:
    if v is None:
        return None
    try:
        return float(str(v).replace(",", "").replace("$", "").strip())
    except ValueError:
        return None


def _date(v) -> date | None:
    if not v:
        return None
    s = str(v).strip()[:10]
    for fmt in ("%m/%d/%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            pass
    return None


def _price(row: dict) -> float | None:
    for k in _PRICE_KEYS:
        if k in row:
            p = _num(row[k])
            if p is not None:
                return p
    lo = _num(row.get("price_min")) or _num(row.get("price_low")) or _num(row.get("low_price"))
    hi = _num(row.get("price_max")) or _num(row.get("price_high")) or _num(row.get("high_price"))
    if lo is not None and hi is not None:
        return (lo + hi) / 2
    return lo if lo is not None else hi


def _commodity(row: dict, slug: str) -> str | None:
    text = " ".join(str(row.get(k, "")) for k in ("commodity", "class", "category", "group", "type"))
    for key, pat in _COMMODITY_PATTERNS:
        if key == "hay" and slug not in HAY_SLUGS:
            continue
        if pat.search(text):
            return key
    return "hay" if slug in HAY_SLUGS and text.strip() else None


def fetch_report(slug: str, year: int) -> list[dict]:
    """One calendar year of a report's default section, rows with normalised column names."""
    q = f"report_begin_date=01/01/{year}:12/31/{year}"
    # Source: https://marsapi.ams.usda.gov/services/v1.2/reports/<slug> (USDA AMS My Market News API)
    data = http_get(f"{API_URL}/{slug}", params={"q": q}, headers=_auth_header(), timeout=120,
                    cache_key=f"ams/{slug}_{year}.json")
    rows = data.get("results", []) if isinstance(data, dict) else (data if isinstance(data, list) else [])
    return [{_norm(k): v for k, v in r.items()} for r in rows if isinstance(r, dict)]


def summarise(points: list[tuple[date, float]], unit: str, slug: str) -> dict:
    by_month: dict[str, list[float]] = defaultdict(list)
    by_year: dict[int, list[float]] = defaultdict(list)
    for d, p in points:
        by_month[d.strftime("%Y-%m")].append(p)
        by_year[d.year].append(p)
    monthly = [{"month": m, "avg": round(mean(v), 3), "n": len(v)} for m, v in sorted(by_month.items())]
    annual = [{"year": y, "avg": round(mean(v), 3)} for y, v in sorted(by_year.items())]
    last_year = max(by_year) if by_year else None
    recent = [p for d, p in points if last_year and d.year > last_year - 3]
    latest = max(points, key=lambda t: t[0]) if points else None
    return {
        "unit": unit, "report": slug, "monthly": monthly, "annual": annual,
        "latest": {"date": latest[0].isoformat(), "avg": round(latest[1], 3)} if latest else None,
        "mean_last3y": round(mean(recent), 3) if recent else None,
        "cv_last3y": round(pstdev(recent) / mean(recent), 3) if len(recent) > 1 and mean(recent) else None,
    }


def fetch(field: Field, start: str = f"{PRICE_START_YEAR}-01-01", end: str = END_DATE) -> dict:
    """Prices for NC (start defaults to 2019: the shared START_DATE would mean 25 years of daily bids)."""
    if field.region != "charlotte":
        raise ValueError(f"AMS Market News is US only; field {field.id} is in {field.region}")
    _auth_header()  # fail fast with MissingCredential when AMS_API_KEY is not set
    y0 = max(int(start[:4]), PRICE_START_YEAR)
    y1 = min(int(end[:4]), date.today().year)
    pts: dict[str, list[tuple[date, float]]] = defaultdict(list)
    units: dict[str, str] = {}
    slug_of: dict[str, str] = {}
    columns: dict[str, list[str]] = {}
    notes: list[str] = []
    for slug in [GRAIN_SLUG, *HAY_SLUGS]:
        for year in range(y0, y1 + 1):
            try:
                rows = fetch_report(slug, year)
            except RuntimeError as e:
                notes.append(f"report {slug} {year}: {str(e)[:160]}")
                log(f"[ams] report {slug} {year}: {e}")
                continue
            if rows and slug not in columns:
                columns[slug] = sorted(rows[0].keys())
            for r in rows:
                com = _commodity(r, slug)
                d = next((_date(r.get(k)) for k in _DATE_KEYS if _date(r.get(k))), None)
                p = _price(r)
                if com is None or d is None or p is None or p <= 0:
                    continue
                unit = str(r.get("price_unit") or r.get("unit") or "").strip()
                pts[com].append((d, p))
                units.setdefault(com, unit or ("$/ton" if com == "hay" else "$/bu"))
                slug_of.setdefault(com, slug)
    prices = {c: summarise(sorted(v), units[c], slug_of[c]) for c, v in pts.items()}
    for c in ("corn", "soybean", "wheat", "hay"):
        if c not in prices:
            notes.append(f"No {c} prices parsed; check 'columns' and the report slugs.")
    if "hay" in prices and HAY_SLUGS == ["3166"]:
        notes.append("Hay prices are from the Virginia Hay Report (no NC hay report on My Market News).")
    result = {"source": SOURCE, "field_id": field.id, "state": "NC", "prices": prices,
              "columns": columns, "notes": notes}
    write_cache("ams", field.id, result)
    return result


def _main(argv: list[str]) -> None:
    ids = argv or [f.id for f in FIELDS if f.region == "charlotte"][:1]  # same data for every NC field
    for fid in ids:
        r = fetch(get_field(fid))
        for c, p in r["prices"].items():
            print(f"{fid} {c}: {len(p['monthly'])} months, latest {p['latest']}, "
                  f"3y mean {p['mean_last3y']} {p['unit']} (report {p['report']})")
        for slug, cols in r["columns"].items():
            print(f"  columns {slug}: {', '.join(cols)}")
        for n in r["notes"]:
            print(f"  note: {n}")


if __name__ == "__main__":
    _main(sys.argv[1:])
