"""Align TimeSeries from different sources and compute simple climate statistics.

Standard library only (datetime, math, statistics).

A TimeSeries is the plain dict described in pipeline/common.py:
    {"source": {...}, "field_id": str, "dates": ["YYYY-MM-DD", ...],
     "vars": {"<name>": [float | None, ...]}, "units": {"<name>": "unit"}}

Main helpers:
    find_var(ts, aliases)            -> name of the first matching variable (or None)
    daily_values(ts, var, start, end)-> {date: value} on a full daily calendar (None where missing)
    align(series, start, end)        -> TimeSeries-like dict with every source on one daily calendar
    monthly(daily, how)              -> {(year, month): value} with a coverage rule
    annual(daily, how)               -> {year: value}
    climatology(monthly_values)      -> {month: value}
    anomalies(monthly_values, clim)  -> {(year, month): value - clim[month]}
    linear_trend(xs, ys)             -> slope, slope per decade, p-value and a plain note
    dry_spells(daily_precip)         -> list of (start, end, length) runs of dry days
"""

from __future__ import annotations

import math
import statistics
from datetime import date, timedelta
from typing import Callable, Iterable

MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

Daily = dict[date, float | None]


# ---------------------------------------------------------------- dates and variables

def parse_date(s: str) -> date:
    """Parse "YYYY-MM-DD" (or a longer ISO timestamp; only the date part is used)."""
    return date.fromisoformat(str(s)[:10])


def date_range(start: date, end: date) -> Iterable[date]:
    d = start
    while d <= end:
        yield d
        d += timedelta(days=1)


def find_var(ts: dict | None, aliases: Iterable[str], contains: Iterable[str] = ()) -> str | None:
    """Return the first variable in ts["vars"] matching an alias (case-insensitive), then
    the first whose name contains one of `contains`. None when nothing matches."""
    if not ts or not isinstance(ts.get("vars"), dict):
        return None
    names = list(ts["vars"].keys())
    lower = {n.lower(): n for n in names}
    for a in aliases:
        if a.lower() in lower:
            return lower[a.lower()]
    for frag in contains:
        for n in names:
            if frag.lower() in n.lower():
                return n
    return None


def _num(v) -> float | None:
    if v is None:
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    if math.isnan(f) or math.isinf(f) or f <= -999:  # common fill values (-999, -9999)
        return None
    return f


def daily_values(ts: dict, var: str, start: str | date | None = None, end: str | date | None = None,
                 reduce: Callable[[list[float]], float] = statistics.fmean) -> Daily:
    """Put one variable of a TimeSeries on a complete daily calendar.

    Several values on the same day (sub-daily data) are reduced with `reduce` (mean by default;
    pass `sum` for sub-daily rain totals). Days with no observation are None. Sparse products
    (NDVI composites, monthly GRACE) keep their observation dates and gaps stay None.
    """
    dates = ts.get("dates") or []
    vals = (ts.get("vars") or {}).get(var) or []
    by_day: dict[date, list[float]] = {}
    for ds, v in zip(dates, vals):
        f = _num(v)
        if f is None:
            continue
        try:
            d = parse_date(ds)
        except ValueError:
            continue
        by_day.setdefault(d, []).append(f)
    if not dates:
        return {}
    first = parse_date(start) if isinstance(start, str) else start
    last = parse_date(end) if isinstance(end, str) else end
    parsed = [parse_date(d) for d in dates if d]
    first = first or min(parsed)
    last = last or max(parsed)
    out: Daily = {}
    for d in date_range(first, last):
        obs = by_day.get(d)
        out[d] = reduce(obs) if obs else None
    return out


def align(series: dict[str, dict], start: str, end: str) -> dict:
    """Align several TimeSeries on one daily calendar.

    Returns {"dates": [...], "vars": {"<source>.<var>": [...]}, "units": {...}, "sources": [...]}.
    """
    d0, d1 = parse_date(start), parse_date(end)
    days = list(date_range(d0, d1))
    out = {"dates": [d.isoformat() for d in days], "vars": {}, "units": {}, "sources": []}
    for key, ts in series.items():
        if not ts or not isinstance(ts.get("vars"), dict):
            continue
        if ts.get("source"):
            out["sources"].append(ts["source"])
        for var in ts["vars"]:
            dv = daily_values(ts, var, d0, d1)
            name = f"{key}.{var}"
            out["vars"][name] = [dv.get(d) for d in days]
            out["units"][name] = (ts.get("units") or {}).get(var, "")
    return out


def span_years(daily: Daily) -> tuple[int, int] | None:
    """First and last year that have at least one observation."""
    ys = [d.year for d, v in daily.items() if v is not None]
    return (min(ys), max(ys)) if ys else None


def coverage(daily: Daily) -> float:
    """Fraction of calendar days with a value (0 for an empty series)."""
    if not daily:
        return 0.0
    return sum(1 for v in daily.values() if v is not None) / len(daily)


# ---------------------------------------------------------------- aggregation

def _agg(vals: list[float], how: str) -> float:
    if how == "sum":
        return math.fsum(vals)
    if how == "median":
        return statistics.median(vals)
    if how == "max":
        return max(vals)
    if how == "min":
        return min(vals)
    return statistics.fmean(vals)


def monthly(daily: Daily, how: str = "mean", min_coverage: float = 0.8, min_obs: int = 1,
            sparse: bool = False) -> dict[tuple[int, int], float]:
    """Aggregate a daily series to calendar months.

    Dense data (rain, temperature) needs `min_coverage` of the month's days present; a `sum`
    is scaled up to the full month when a few days are missing. Sparse data (16-day NDVI,
    monthly GRACE) sets sparse=True and only needs `min_obs` observations in the month.
    """
    groups: dict[tuple[int, int], list[float | None]] = {}
    for d, v in daily.items():
        groups.setdefault((d.year, d.month), []).append(v)
    out: dict[tuple[int, int], float] = {}
    for ym, vals in groups.items():
        present = [v for v in vals if v is not None]
        if sparse:
            if len(present) < min_obs:
                continue
        elif not present or len(present) / _days_in_month(*ym) < min_coverage:
            continue
        val = _agg(present, how)
        if how == "sum" and not sparse:
            val *= _days_in_month(*ym) / len(present)
        out[ym] = val
    return out


def annual(daily: Daily, how: str = "mean", min_coverage: float = 0.9) -> dict[int, float]:
    """Aggregate a dense daily series to calendar years (sums scaled for a few missing days)."""
    groups: dict[int, list[float]] = {}
    counts: dict[int, int] = {}
    for d, v in daily.items():
        counts[d.year] = counts.get(d.year, 0) + 1
        if v is not None:
            groups.setdefault(d.year, []).append(v)
    out: dict[int, float] = {}
    for y, vals in groups.items():
        ndays = 366 if _is_leap(y) else 365
        # the calendar must cover the whole year, and enough days must have data
        if counts.get(y, 0) < ndays or len(vals) / ndays < min_coverage:
            continue
        val = _agg(vals, how)
        if how == "sum":
            val *= ndays / len(vals)
        out[y] = val
    return out


def annual_from_monthly(mvals: dict[tuple[int, int], float], how: str = "mean",
                        min_months: int = 10) -> dict[int, float]:
    groups: dict[int, list[float]] = {}
    for (y, _m), v in mvals.items():
        groups.setdefault(y, []).append(v)
    return {y: _agg(v, how) for y, v in groups.items() if len(v) >= min_months}


def climatology(mvals: dict[tuple[int, int], float], how: str = "mean",
                years: tuple[int, int] | None = None) -> dict[int, float]:
    """Long-term value per calendar month (1-12), optionally limited to a year range."""
    groups: dict[int, list[float]] = {}
    for (y, m), v in mvals.items():
        if years and not (years[0] <= y <= years[1]):
            continue
        groups.setdefault(m, []).append(v)
    return {m: _agg(v, how) for m, v in groups.items() if v}


def anomalies(mvals: dict[tuple[int, int], float], clim: dict[int, float],
              relative: bool = False) -> dict[tuple[int, int], float]:
    """Monthly departures from the climatology (absolute, or fraction of the climatology)."""
    out: dict[tuple[int, int], float] = {}
    for (y, m), v in mvals.items():
        c = clim.get(m)
        if c is None:
            continue
        if relative:
            if c == 0:
                continue
            out[(y, m)] = (v - c) / abs(c)
        else:
            out[(y, m)] = v - c
    return out


def _days_in_month(y: int, m: int) -> int:
    nxt = date(y + (m == 12), m % 12 + 1, 1)
    return (nxt - date(y, m, 1)).days


def _is_leap(y: int) -> bool:
    return y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)


# ---------------------------------------------------------------- events

def dry_spells(precip: Daily, dry_mm: float = 1.0, min_len: int = 10) -> list[tuple[date, date, int]]:
    """Runs of at least `min_len` consecutive days with rain below `dry_mm`.

    A missing day ends a run (we never count a spell we cannot see), so gaps make the
    result conservative.
    """
    spells: list[tuple[date, date, int]] = []
    run_start: date | None = None
    run_len = 0
    prev: date | None = None
    for d in sorted(precip):
        v = precip[d]
        contiguous = prev is not None and (d - prev).days == 1
        if v is not None and v < dry_mm and (run_len == 0 or contiguous):
            if run_len == 0:
                run_start = d
            run_len += 1
        else:
            if run_len >= min_len and run_start is not None:
                spells.append((run_start, run_start + timedelta(days=run_len - 1), run_len))
            run_len = 0
            run_start = None
            if v is not None and v < dry_mm:  # a dry day after a gap starts a new run
                run_start, run_len = d, 1
        prev = d
    if run_len >= min_len and run_start is not None:
        spells.append((run_start, run_start + timedelta(days=run_len - 1), run_len))
    return spells


def month_coverage(daily: Daily, min_coverage: float = 0.8) -> set[tuple[int, int]]:
    """(year, month) pairs whose days are at least `min_coverage` present."""
    have: dict[tuple[int, int], int] = {}
    for d, v in daily.items():
        if v is not None:
            have[(d.year, d.month)] = have.get((d.year, d.month), 0) + 1
    return {ym for ym, n in have.items() if n / _days_in_month(*ym) >= min_coverage}


def count_days(daily: Daily, test: Callable[[float], bool], min_coverage: float = 0.8,
               ) -> dict[tuple[int, int], float]:
    """Days per month passing `test`, scaled for a few missing days; months under coverage dropped."""
    out: dict[tuple[int, int], float] = {}
    n_present: dict[tuple[int, int], int] = {}
    n_pass: dict[tuple[int, int], int] = {}
    for d, v in daily.items():
        if v is None:
            continue
        ym = (d.year, d.month)
        n_present[ym] = n_present.get(ym, 0) + 1
        if test(v):
            n_pass[ym] = n_pass.get(ym, 0) + 1
    for ym, n in n_present.items():
        dim = _days_in_month(*ym)
        if n / dim >= min_coverage:
            out[ym] = n_pass.get(ym, 0) * dim / n
    return out


# ---------------------------------------------------------------- trend

def linear_trend(xs: list[float], ys: list[float]) -> dict:
    """Ordinary least squares trend with a two-sided t-test p-value.

    xs are in years (decimal years are fine). Returns
    {"n", "slope", "slopePerDecade", "intercept", "r", "pValue", "direction", "note"}.
    direction is "up" / "down" / "flat"; "flat" means not distinguishable from no change
    (p >= 0.2) -- a deliberately loose, plain-language "significance-ish" rule:
        p < 0.05  -> "clear trend"
        p < 0.2   -> "possible trend"
        otherwise -> "no clear trend"
    With fewer than 3 points it returns n and a note only.
    """
    pts = [(float(x), float(y)) for x, y in zip(xs, ys) if x is not None and y is not None]
    n = len(pts)
    if n < 3:
        return {"n": n, "slope": None, "slopePerDecade": None, "intercept": None, "r": None,
                "pValue": None, "direction": "flat", "note": "too few years to tell"}
    mx = statistics.fmean(p[0] for p in pts)
    my = statistics.fmean(p[1] for p in pts)
    sxx = math.fsum((x - mx) ** 2 for x, _ in pts)
    syy = math.fsum((y - my) ** 2 for _, y in pts)
    sxy = math.fsum((x - mx) * (y - my) for x, y in pts)
    if sxx == 0:
        return {"n": n, "slope": None, "slopePerDecade": None, "intercept": None, "r": None,
                "pValue": None, "direction": "flat", "note": "all points in one year"}
    slope = sxy / sxx
    intercept = my - slope * mx
    r = sxy / math.sqrt(sxx * syy) if syy > 0 else 0.0
    df = n - 2
    resid = math.fsum((y - (intercept + slope * x)) ** 2 for x, y in pts)
    if resid <= 1e-12 * max(syy, 1e-300) or df == 0:
        p = 0.0 if slope != 0 else 1.0
    else:
        se = math.sqrt(resid / df / sxx)
        t = slope / se
        p = t_two_sided_p(t, df)
    if p < 0.05:
        note = "clear trend"
    elif p < 0.2:
        note = "possible trend"
    else:
        note = "no clear trend"
    direction = "flat" if p >= 0.2 or slope == 0 else ("up" if slope > 0 else "down")
    return {"n": n, "slope": slope, "slopePerDecade": slope * 10, "intercept": intercept, "r": r,
            "pValue": p, "direction": direction, "note": note}


def t_two_sided_p(t: float, df: int) -> float:
    """Two-sided p-value of Student's t: I_{df/(df+t^2)}(df/2, 1/2)."""
    if df <= 0:
        return 1.0
    x = df / (df + t * t)
    return max(0.0, min(1.0, _betainc(df / 2.0, 0.5, x)))


def _betainc(a: float, b: float, x: float) -> float:
    """Regularized incomplete beta I_x(a, b) (Numerical Recipes continued fraction)."""
    if x <= 0:
        return 0.0
    if x >= 1:
        return 1.0
    ln_front = math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b) + a * math.log(x) + b * math.log1p(-x)
    if x < (a + 1) / (a + b + 2):
        return math.exp(ln_front) * _betacf(a, b, x) / a
    return 1.0 - math.exp(ln_front) * _betacf(b, a, 1 - x) / b


def _betacf(a: float, b: float, x: float, max_iter: int = 300, eps: float = 3e-14) -> float:
    tiny = 1e-300
    qab, qap, qam = a + b, a + 1, a - 1
    c, d = 1.0, 1 - qab * x / qap
    d = 1 / (d if abs(d) > tiny else tiny)
    h = d
    for m in range(1, max_iter + 1):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1 + aa * d
        d = 1 / (d if abs(d) > tiny else tiny)
        c = 1 + aa / c
        c = c if abs(c) > tiny else tiny
        h *= d * c
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1 + aa * d
        d = 1 / (d if abs(d) > tiny else tiny)
        c = 1 + aa / c
        c = c if abs(c) > tiny else tiny
        delta = d * c
        h *= delta
        if abs(delta - 1) < eps:
            break
    return h


def trend_from_annual(values: dict[int, float], since: int | None = None) -> dict:
    """linear_trend over {year: value}, optionally from `since` onward."""
    ys = sorted(y for y in values if since is None or y >= since)
    return linear_trend([float(y) for y in ys], [values[y] for y in ys])


def round_or_none(v: float | None, nd: int = 2) -> float | None:
    return None if v is None else round(v, nd)
