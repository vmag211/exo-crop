"""GPM IMERG V07 daily precipitation at a point, via the NASA GES DISC Giovanni Time Series Service.

Also hosts the small Giovanni Time Series client that ldas.py (NLDAS / GLDAS) reuses.

Why Giovanni and not Hydrology Data Rods
----------------------------------------
GES DISC announced that the Hydrology Data Rods service (hydro1.gesdisc.eosdis.nasa.gov/daac-bin/access/
timeseries.cgi) "will be discontinued no earlier than October 31, 2025" and pointed users to the Giovanni
Time Series Service API instead:
  https://disc.gsfc.nasa.gov/information/alerts?title=The+Hydrology+Data+Rods+service+will+be+discontinued+no+earlier+than+October+31%2C+2025+and+transitioned+to+a+new+data+access+method
Data Rods never carried IMERG anyway; Giovanni's point time series does. The service returns one CSV time
series per (variable, point, time range) and needs an Earthdata Login (EDL) token.

API (checked live 2026-11-14 without credentials; the authenticated path is not yet tested):
  GET https://api.giovanni.earthdata.nasa.gov/signin
      -> 302 to https://urs.earthdata.nasa.gov/oauth/authorize?... (EDL OAuth, HTTP Basic accepted)
      -> 302 back to https://api.giovanni.earthdata.nasa.gov/gettoken?code=... whose body is the token
  GET https://api.giovanni.earthdata.nasa.gov/timeseries?data=<variable id>&location=[lat,lon]
                                                         &time=<ISO start>/<ISO end>
      header "authorizationtoken: <token>"  (without it: 401 "Bad or missing token";
                                             with a bad one: 401 "Failed validating user token")
      body: CSV, a block of "key,value" metadata lines, then "Timestamp (UTC),Data" and one row per step.
  Point only: the service does not do area averages (Earthdata Forum, GES DISC staff reply).
Variable ids are Giovanni's (dataset short name + version + variable), e.g. GPM_3IMERGDF_07_precipitation,
GPM_3IMERGDL_07_precipitation (both listed in the Giovanni WMS capabilities,
https://giovanni.gsfc.nasa.gov/giovanni/daac-bin/wms_ag4?service=wms&version=1.1.1&request=GetCapabilities).

IMERG runs and latency (documented at https://gpm.nasa.gov/data/imerg):
  Final  GPM_3IMERGDF_07  gauge-adjusted, research quality, ~3.5 months latency  <- preferred
  Late   GPM_3IMERGDL_07  satellite-only, ~14 hours latency                     <- fills the recent tail
  (Early, ~4 hours, is not used.)
fetch() takes Final for every day it covers and Late only for days after the last Final day; each day's
run is recorded in meta.run so the analysis can tell them apart. Units: mm/day (V07 daily "precipitation").
Days are UTC days (IMERG daily = 00:00-23:59:59 UTC), not local days.

Earthdata auth (env vars only, never written to disk):
  EARTHDATA_USERNAME + EARTHDATA_PASSWORD: preferred; we run the /signin OAuth flow with urllib and keep the
      token in memory. Your EDL account must have approved the Giovanni application once (log in at
      https://giovanni.gsfc.nasa.gov/giovanni/ in a browser and accept, if /signin fails with 401).
  EARTHDATA_TOKEN: used as the "authorizationtoken" header when no username/password are set. Whether
      Giovanni accepts a user-generated EDL token here is NOT verified; prefer username/password.
"""

from __future__ import annotations

import base64
import csv
import io
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta
from http.cookiejar import CookieJar
from pathlib import Path
from typing import Iterable

from pipeline.common import USER_AGENT, MissingCredential, log, source, write_cache
from pipeline.config import CACHE_DIR, END_DATE, FIELDS, START_DATE, Field, get_field

# --------------------------------------------------------------------------- Giovanni client

GIOVANNI_API = "https://api.giovanni.earthdata.nasa.gov"  # Giovanni in the Cloud, GES DISC
GIOVANNI_SIGNIN_URL = f"{GIOVANNI_API}/signin"            # https://api.giovanni.earthdata.nasa.gov/signin
GIOVANNI_TIMESERIES_URL = f"{GIOVANNI_API}/timeseries"    # https://api.giovanni.earthdata.nasa.gov/timeseries
URS_HOST = "urs.earthdata.nasa.gov"                       # https://urs.earthdata.nasa.gov/ (Earthdata Login)
GIOVANNI_CACHE = CACHE_DIR / "giovanni"
# Chunks whose end is newer than this many days are not cached (data may still arrive / be reprocessed).
STABLE_AFTER_DAYS = 120

NEEDS_CREDENTIALS = ["EARTHDATA_USERNAME", "EARTHDATA_PASSWORD"]  # or EARTHDATA_TOKEN (build.py accepts either)

_TOKEN: str | None = None
_TOKEN_FROM_SIGNIN = False


class GiovanniError(RuntimeError):
    """The Giovanni Time Series Service returned an error or an unreadable body."""

    def __init__(self, msg: str, status: int | None = None):
        super().__init__(msg)
        self.status = status


class _URSBasicAuth(urllib.request.BaseHandler):
    """Add HTTP Basic credentials to requests for urs.earthdata.nasa.gov only, including requests created
    by redirects (EDL accepts Basic on /oauth/authorize). Never sends the password to any other host."""

    handler_order = 400

    def __init__(self, username: str, password: str):
        raw = f"{username}:{password}".encode()
        self._value = "Basic " + base64.b64encode(raw).decode("ascii")

    def https_request(self, req: urllib.request.Request) -> urllib.request.Request:
        if (urllib.parse.urlsplit(req.full_url).hostname or "").lower() == URS_HOST:
            req.add_unredirected_header("Authorization", self._value)
        return req


def _signin(username: str, password: str, timeout: int = 60) -> str:
    """Giovanni /signin -> EDL OAuth (Basic auth) -> /gettoken. Returns the token string."""
    opener = urllib.request.build_opener(
        urllib.request.HTTPCookieProcessor(CookieJar()), _URSBasicAuth(username, password))
    req = urllib.request.Request(GIOVANNI_SIGNIN_URL, headers={"User-Agent": USER_AGENT})
    try:
        with opener.open(req, timeout=timeout) as resp:  # https://api.giovanni.earthdata.nasa.gov/signin
            body = resp.read().decode("utf-8", "replace").strip()
            final_url = resp.geturl()
    except urllib.error.HTTPError as e:
        detail = e.read(300).decode("utf-8", "replace")
        raise GiovanniError(
            f"Giovanni sign-in failed (HTTP {e.code}). Check EARTHDATA_USERNAME/EARTHDATA_PASSWORD, and that your "
            f"Earthdata account has approved the Giovanni application (log in once at "
            f"https://giovanni.gsfc.nasa.gov/giovanni/). Detail: {detail}", e.code) from e
    token = body.strip().strip('"').strip()
    if not token or "<html" in body[:200].lower() or " " in token:
        raise GiovanniError(
            "Giovanni sign-in did not return a token (ended at "
            f"{urllib.parse.urlsplit(final_url).netloc}). Your Earthdata account may need to approve the "
            "Giovanni application once in a browser (https://giovanni.gsfc.nasa.gov/giovanni/).")
    return token


def giovanni_token(refresh: bool = False) -> str:
    """Token for the "authorizationtoken" header, kept in memory only."""
    global _TOKEN, _TOKEN_FROM_SIGNIN
    if _TOKEN and not refresh:
        return _TOKEN
    user = os.environ.get("EARTHDATA_USERNAME", "").strip()
    pwd = os.environ.get("EARTHDATA_PASSWORD", "").strip()
    if user and pwd:
        _TOKEN, _TOKEN_FROM_SIGNIN = _signin(user, pwd), True
        return _TOKEN
    tok = os.environ.get("EARTHDATA_TOKEN", "").strip()
    if tok:
        _TOKEN, _TOKEN_FROM_SIGNIN = tok, False
        return _TOKEN
    raise MissingCredential(
        "GES DISC Giovanni needs NASA Earthdata credentials: set EARTHDATA_USERNAME and EARTHDATA_PASSWORD "
        "(preferred), or EARTHDATA_TOKEN. Register at https://urs.earthdata.nasa.gov/users/new")


def _iso(d: date, end_of_day: bool = False) -> str:
    return f"{d.isoformat()}T23:59:59" if end_of_day else f"{d.isoformat()}T00:00:00"


def _parse_ts(text: str) -> datetime | None:
    s = text.strip().rstrip("Z").replace(" ", "T")
    for fmt in ("%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M", "%Y-%m-%dT%H", "%Y-%m-%d"):
        try:
            return datetime.strptime(s, fmt)
        except ValueError:
            continue
    return None


def parse_timeseries_csv(text: str) -> tuple[dict[str, str], list[tuple[datetime, float | None]]]:
    """Parse a Giovanni time series CSV: metadata "key,value" lines, then timestamp,value rows.
    Fill values (from the metadata, plus the usual -9999 / -9999.9 / 1e20) become None."""
    meta: dict[str, str] = {}
    rows: list[tuple[datetime, float | None]] = []
    for rec in csv.reader(io.StringIO(text)):
        if not rec or not rec[0].strip():
            continue
        when = _parse_ts(rec[0])
        if when is None:
            if len(rec) >= 2 and not rows:
                meta[rec[0].strip()] = ",".join(rec[1:]).strip()
            continue
        raw = rec[1].strip() if len(rec) > 1 else ""
        try:
            val: float | None = float(raw)
        except ValueError:
            val = None
        rows.append((when, val))
    fills = {-9999.0, -9999.9, -99999.0, 1e20, -1e20}
    for k, v in meta.items():
        if "fill" in k.lower() or "undef" in k.lower() or "missing" in k.lower():
            try:
                fills.add(float(v))
            except ValueError:
                pass
    rows = [(t, None if (v is None or v in fills or v != v or abs(v) >= 1e19) else v) for t, v in rows]
    return meta, rows


def _http(url: str, headers: dict[str, str], timeout: int, retries: int) -> str:
    last: Exception | None = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, **headers})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            detail = e.read(400).decode("utf-8", "replace")
            if e.code not in (429, 500, 502, 503, 504) or attempt == retries:
                raise GiovanniError(f"Giovanni HTTP {e.code}: {detail.strip()}", e.code) from e
            last = e
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            last = e
            if attempt == retries:
                raise GiovanniError(f"Giovanni request failed: {e}") from e
        time.sleep(min(2 ** (attempt + 1), 60))
    raise GiovanniError(f"Giovanni request failed: {last}")  # pragma: no cover


def _cache_path(variable: str, lat: float, lon: float, start: date, end: date) -> Path:
    return GIOVANNI_CACHE / variable / f"{lat:.4f}_{lon:.4f}" / f"{start.isoformat()}_{end.isoformat()}.csv"


def giovanni_chunk(variable: str, lat: float, lon: float, start: date, end: date,
                   timeout: int = 300, retries: int = 3) -> tuple[dict[str, str], list[tuple[datetime, float | None]]]:
    """One Giovanni time series request (cached under .cache/pipeline/giovanni/ once the period is stable)."""
    path = _cache_path(variable, lat, lon, start, end)
    if path.exists():
        return parse_timeseries_csv(path.read_text(encoding="utf-8"))
    params = {"data": variable, "location": f"[{lat:.4f},{lon:.4f}]",
              "time": f"{_iso(start)}/{_iso(end, end_of_day=True)}"}
    # Giovanni Time Series Service: https://api.giovanni.earthdata.nasa.gov/timeseries
    url = f"{GIOVANNI_TIMESERIES_URL}?{urllib.parse.urlencode(params, safe='[],:/')}"
    try:
        text = _http(url, {"authorizationtoken": giovanni_token()}, timeout, retries)
    except GiovanniError as e:
        if e.status != 401:
            raise
        if not _TOKEN_FROM_SIGNIN and not (os.environ.get("EARTHDATA_USERNAME") and os.environ.get("EARTHDATA_PASSWORD")):
            raise GiovanniError(
                f"{e} -- EARTHDATA_TOKEN was rejected by Giovanni; set EARTHDATA_USERNAME and "
                "EARTHDATA_PASSWORD so the pipeline can sign in through /signin instead.", 401) from e
        text = _http(url, {"authorizationtoken": giovanni_token(refresh=True)}, timeout, retries)
    meta, rows = parse_timeseries_csv(text)
    if not rows:
        snippet = " ".join(text.split())[:300]
        raise GiovanniError(f"Giovanni returned no time series rows for {variable} at [{lat},{lon}] "
                            f"{start}..{end}: {snippet}")
    if (date.today() - end).days > STABLE_AFTER_DAYS:  # only cache periods that will not change
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(text, encoding="utf-8")
        tmp.replace(path)
    return meta, rows


def year_chunks(start: date, end: date) -> list[tuple[date, date]]:
    out, cur = [], start
    while cur <= end:
        stop = min(date(cur.year, 12, 31), end)
        out.append((cur, stop))
        cur = stop + timedelta(days=1)
    return out


def giovanni_series(variables: Iterable[str], lat: float, lon: float, start: date, end: date,
                    first_available: date | None = None, label: str = "") -> tuple[str, dict[str, str], list[tuple[datetime, float | None]]]:
    """Fetch a point series in yearly chunks. `variables` are candidate ids tried in order (first that
    answers wins). Chunks that fail after the first success are logged and left as gaps.
    Returns (variable id used, metadata of the first chunk, rows)."""
    if first_available and start < first_available:
        start = first_available
    if start > end:
        return "", {}, []
    chunks = year_chunks(start, end)
    errors: list[str] = []
    for var in variables:
        meta: dict[str, str] = {}
        rows: list[tuple[datetime, float | None]] = []
        ok, misses = False, 0
        for a, b in chunks:
            try:
                m, r = giovanni_chunk(var, lat, lon, a, b)
            except GiovanniError as e:
                if e.status == 401:
                    raise
                if not ok:
                    # Nothing yet from this id: a wrong id, or the first year is not covered. Try two more
                    # years, then move on to the next candidate id.
                    errors.append(f"{var} {a.year}: {e}")
                    misses += 1
                    if misses >= 3:
                        break
                    continue
                log(f"[giovanni] {label} {var} {a}..{b}: {e} (left as a gap)")
                continue
            if not ok:
                meta, ok = m, True
            rows.extend(r)
        if ok:
            rows.sort(key=lambda t: t[0])
            return var, meta, rows
    raise GiovanniError(f"No Giovanni variable answered for {label or list(variables)}: " + " | ".join(errors[-3:]))


# --------------------------------------------------------------------------- daily aggregation

def daily(rows: Iterable[tuple[datetime, float | None]], how: str, per_step: float = 1.0,
          min_steps: int = 1) -> dict[date, float | None]:
    """Group rows by UTC calendar day. how="sum" (accumulations) or "mean" (states); per_step multiplies
    each value (e.g. a rate in kg m-2 s-1 x 10800 s for a 3-hour step). Days with fewer than min_steps valid
    values are None, so a half-missing day never looks like a dry day."""
    groups: dict[date, list[float]] = {}
    seen: set[date] = set()
    for when, v in rows:
        d = when.date()
        seen.add(d)
        if v is not None:
            groups.setdefault(d, []).append(v * per_step)
    out: dict[date, float | None] = {}
    for d in sorted(seen):
        vals = groups.get(d, [])
        if len(vals) < min_steps:
            out[d] = None
        elif how == "sum":
            out[d] = sum(vals)
        else:
            out[d] = sum(vals) / len(vals)
    return out


def calendar(start: date, end: date) -> list[date]:
    return [start + timedelta(days=i) for i in range((end - start).days + 1)]


def to_date(s: str) -> date:
    return date.fromisoformat(s[:10])


def round_or_none(v: float | None, nd: int = 4) -> float | None:
    return None if v is None else round(v, nd)


# --------------------------------------------------------------------------- IMERG source

FINAL_VARS = ["GPM_3IMERGDF_07_precipitation"]  # GPM IMERG Final Run daily V07, https://disc.gsfc.nasa.gov/datasets/GPM_3IMERGDF_07/summary
LATE_VARS = ["GPM_3IMERGDL_07_precipitation"]   # GPM IMERG Late Run daily V07,  https://disc.gsfc.nasa.gov/datasets/GPM_3IMERGDL_07/summary
IMERG_FIRST_DAY = date(1998, 1, 1)  # V07 record starts 1998-01-01 (Giovanni capabilities)
MAX_MM_DAY = 1500.0                 # sanity cap; anything larger is a decoding error

SOURCE = source(
    dataset="GPM IMERG Final daily precipitation (V07)",
    provider="NASA",
    url="https://disc.gsfc.nasa.gov/datasets/GPM_3IMERGDF_07/summary",
    years="2000–2025",
    resolution="0.1° (~10 km), daily",
)


def fetch(field: Field, start: str = START_DATE, end: str = END_DATE) -> dict:
    d0, d1 = to_date(start), min(to_date(end), date.today() - timedelta(days=1))
    label = f"imerg/{field.id}"

    # Final run first (gauge-adjusted; ~3.5 months behind real time).
    final_var, final_meta, final_rows = giovanni_series(FINAL_VARS, field.lat, field.lon, d0, d1,
                                                        IMERG_FIRST_DAY, label)
    final = {d: v for d, v in daily(final_rows, "mean").items() if v is not None}
    last_final = max(final) if final else d0 - timedelta(days=1)

    # Late run only for days after the last Final day (satellite-only, ~14 h latency).
    late: dict[date, float] = {}
    late_var = ""
    if last_final < d1:
        try:
            late_var, _m, late_rows = giovanni_series(LATE_VARS, field.lat, field.lon,
                                                      last_final + timedelta(days=1), d1, IMERG_FIRST_DAY, label)
            late = {d: v for d, v in daily(late_rows, "mean").items() if v is not None}
        except GiovanniError as e:
            log(f"[imerg] {field.id}: Late run unavailable ({e}); recent days stay empty")

    have = sorted(set(final) | set(late))
    if not have:
        raise GiovanniError(f"IMERG returned no valid days for {field.id} {d0}..{d1}")
    days = calendar(d0, max(have))
    precip: list[float | None] = []
    run: list[str | None] = []
    for d in days:
        v, r = (final[d], "final") if d in final else ((late[d], "late") if d in late else (None, None))
        if v is not None and not (0.0 <= v <= MAX_MM_DAY):
            v, r = None, None
        precip.append(round_or_none(v, 3))
        run.append(r)

    n_late = sum(1 for r in run if r == "late")
    src = dict(SOURCE)
    src["years"] = f"{days[0].year}–{days[-1].year}"
    if n_late:
        src["dataset"] = "GPM IMERG daily precipitation (V07 Final, Late run for recent days)"
    result = {
        "source": src,
        "field_id": field.id,
        "dates": [d.isoformat() for d in days],
        "vars": {"precip": precip},
        "units": {"precip": "mm/day"},
        "meta": {
            "variables": {"final": final_var, "late": late_var or None},
            "giovanni_units": final_meta.get("unit") or final_meta.get("units") or final_meta.get("Units"),
            "last_final_day": last_final.isoformat() if final else None,
            "run": run,
            "late_days": n_late,
            "service": GIOVANNI_TIMESERIES_URL,
            "note": ("UTC calendar days at the 0.1° grid cell containing the field. Final run (gauge-adjusted, "
                     "~3.5 months latency) wherever available, Late run (satellite-only, ~14 h latency) after it."),
        },
    }
    write_cache("imerg", field.id, result)
    return result


def _summary(ts: dict) -> str:
    vals = [v for v in ts["vars"]["precip"] if v is not None]
    years = max(len(ts["dates"]) / 365.25, 1e-9)
    return (f"{len(ts['dates'])} days {ts['dates'][0]}..{ts['dates'][-1]}, {len(vals)} valid, "
            f"mean annual {sum(vals) / years:.0f} mm, wettest day {max(vals) if vals else float('nan'):.1f} mm, "
            f"{ts['meta']['late_days']} Late-run days")


def run_cli(name: str, fetcher, summary, argv: list[str], fields: list[Field]) -> int:
    """Shared __main__ for imerg.py and ldas.py: fetch each field, print a one-line summary."""
    targets = [get_field(a) for a in argv] or fields
    rc = 0
    for f in targets:
        try:
            ts = fetcher(f)
        except MissingCredential as e:
            print(f"{name}: {e}", file=sys.stderr)
            return 2
        except Exception as e:  # report and keep going with the other fields
            print(f"{name} {f.id}: FAILED {type(e).__name__}: {e}", file=sys.stderr)
            rc = 1
            continue
        print(f"{name} {f.id}: {summary(ts)}")
    return rc


if __name__ == "__main__":
    sys.exit(run_cli("imerg", fetch, _summary, sys.argv[1:], FIELDS))
