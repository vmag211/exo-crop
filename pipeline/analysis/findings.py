"""F2 field story: turn harmonized source data into the five Finding objects.

Contract: docs/prd-frontend.md section 6 (type Finding) and src/lib/types.ts.

    build_findings(field, series, static) -> list[Finding dict]   # always 5, in this order:
        "bare-months", "risky-seasons", "water-trend", "erosion", "frost"

Inputs
    series: {"<source name>": TimeSeries}. Keys are matched loosely so source modules can be
            named freely (see SERIES_KEYS), e.g. "imerg", "power", "modis_ndvi", "smap",
            "nldas", "gldas", "grace". Variable names are matched with aliases (see VAR_ALIASES).
    static: {"<source name>": dict}. "soil"/"ssurgo" (K factor as kffact or k_factor, US
            customary units), "slope"/"srtm" (slope_pct or slope_deg). A static dict may carry a
            "source" key (a Source dict or a list of them).

Every finding degrades gracefully: when an input is missing the finding still appears, with
a cautious headline, confidence "low" and (for erosion) documented default values.

Methods (all thresholds are module constants so they are easy to cite and tweak):
    bare-months   Monthly median NDVI across all years; a month is "bare" when its median NDVI
                  is below BARE_NDVI = 0.3 (bare soil and crop residue are typically about
                  0.1-0.3; green crops above 0.4).
    risky-seasons A dry spell is DRY_SPELL_DAYS = 10+ consecutive days with rain < 1 mm/day
                  (IMERG daily; matches the F5 model target). A spell is assigned to the month
                  in which it reaches day 10. Monthly frequency = share of years with at least
                  one such spell. Heat days: Tmax >= 32 C (about 90 F) from NASA POWER.
                  Change = years since SPLIT_YEAR (2010) vs years before.
    water-trend   OLS trend of yearly rain (IMERG) and yearly root-zone soil-moisture anomaly
                  (SMAP L4 2015+, NLDAS/GLDAS for 2000+ when present), with GRACE-FO
                  terrestrial water storage as regional (~300 km) context.
    erosion       RUSLE-style bare-soil potential A = R * K * LS (C = P = 1, t/ha/yr):
                  R from mean annual rain (Renard & Freimund 1994), K from SSURGO (kffact,
                  converted to SI x 0.1317), LS from slope (Wischmeier & Smith 1978, slope
                  length 22.13 m). Scaled by the recent change in heavy-rain days (>= 25 mm).
    frost         Tmin <= 0 C (POWER, 2 m air). Last spring frost = last frost day Jan-Jun,
                  first fall frost = first frost day Jul-Dec; medians across years.
"""

from __future__ import annotations

import math
import statistics
import sys
from datetime import date, timedelta
from typing import Any

if __package__ in (None, ""):  # allow `python pipeline/analysis/findings.py`
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from pipeline.analysis import harmonize as H  # noqa: E402

# ---------------------------------------------------------------- thresholds

BARE_NDVI = 0.3
DRY_MM = 1.0
DRY_SPELL_DAYS = 10
HEAT_C = 32.0
HEAVY_RAIN_MM = 25.0
FROST_C = 0.0
SPLIT_YEAR = 2010
EROSION_MEDIUM = 25.0   # t/ha/yr bare-soil potential
EROSION_HIGH = 75.0
USLE_UNIT_LENGTH_M = 22.13
K_US_TO_SI = 0.1317     # (ton acre h)/(hundreds acre ft tonf in) -> t ha h/(ha MJ mm)

# Defaults used only when a static input is missing (flagged in the chart data and lowering confidence).
DEFAULT_SLOPE_PCT = 3.0
DEFAULT_K_US = 0.28
DEFAULT_ANNUAL_RAIN_MM = {"charlotte": 1100.0, "honduras": 1700.0}

GROWING_MONTHS = {"charlotte": range(4, 10), "honduras": range(5, 11)}

SERIES_KEYS = {
    "precip": ["imerg", "gpm_imerg", "gpm", "precip"],
    "power": ["power", "nasa_power"],
    "ndvi": ["ndvi", "modis_ndvi", "modis", "viirs_ndvi", "viirs", "hls"],
    "smap": ["smap", "smap_l4"],
    "sm_long": ["ldas", "nldas", "gldas", "nldas_gldas"],  # "ldas" = pipeline/sources/ldas.py
    "grace": ["grace", "grace_fo", "gracefo"],
}
VAR_ALIASES = {
    "precip": (["precip", "precipitation", "precip_mm", "precipitationCal", "prcp", "rain", "PRECTOTCORR"],
               ["precip", "rain"]),
    "tmax": (["T2M_MAX", "tmax", "t2m_max", "tmax_c"], ["max"]),
    "tmin": (["T2M_MIN", "tmin", "t2m_min", "tmin_c"], ["min"]),
    "ndvi": (["ndvi", "NDVI", "evi_ndvi"], ["ndvi"]),
    "rootzone": (["sm_rootzone", "rootzone", "rzsm", "root_zone", "soil_moisture_rootzone", "RootMoist_inst",
                  "SoilM_0_100cm"], ["root", "soilm", "sm_"]),
    "tws": (["lwe_thickness", "tws", "lwe", "tws_anomaly"], ["lwe", "tws"]),
}


# ---------------------------------------------------------------- helpers

def _pick_series(series: dict[str, dict], role: str) -> tuple[str | None, dict | None]:
    keys = SERIES_KEYS[role]
    for k in keys:
        if series.get(k):
            return k, series[k]
    for name, ts in series.items():
        if ts and any(k in name.lower() for k in keys):
            return name, ts
    return None, None


def _daily(ts: dict | None, role: str) -> tuple[H.Daily, str | None]:
    if not ts:
        return {}, None
    aliases, contains = VAR_ALIASES[role]
    var = H.find_var(ts, aliases, contains)
    if var is None:
        return {}, None
    return H.daily_values(ts, var), var


def _src(ts_or_static: dict | None) -> list[dict]:
    if not ts_or_static:
        return []
    s = ts_or_static.get("source")
    if isinstance(s, dict):
        return [s]
    if isinstance(s, list):
        return [x for x in s if isinstance(x, dict)]
    return []


def _dedupe(sources: list[dict]) -> list[dict]:
    seen, out = set(), []
    for s in sources:
        key = (s.get("dataset"), s.get("url"))
        if key not in seen:
            seen.add(key)
            out.append(s)
    return out


def _lookup(d: dict | None, keys: list[str]) -> Any:
    """Find the first key (case-insensitive) in a dict or one level of nested dicts."""
    if not isinstance(d, dict):
        return None
    lower = {str(k).lower(): v for k, v in d.items()}
    for k in keys:
        if k.lower() in lower and lower[k.lower()] is not None:
            return lower[k.lower()]
    for v in d.values():
        if isinstance(v, dict) and v is not d:
            found = _lookup(v, keys)
            if found is not None:
                return found
    return None


def _number(v: Any) -> float | None:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(f) or math.isinf(f) else f


def _static(static: dict[str, dict], names: list[str]) -> dict | None:
    for n in names:
        if static.get(n):
            return static[n]
    for k, v in static.items():
        if v and any(n in k.lower() for n in names):
            return v
    return None


def _us(field) -> bool:
    return getattr(field, "region", "charlotte") != "honduras"


def _mm(v: float, us: bool, nd: int = 0) -> str:
    if us:
        return f"{v / 25.4:.1f} inches"
    return f"{v:.{nd}f} mm"


def _month_span(months: list[int]) -> str:
    """[12, 1, 2, 3, 4] -> "December to April"; [7] -> "July"; handles wrap-around and gaps."""
    names = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
             "October", "November", "December"]
    ms = sorted(set(months))
    if not ms:
        return ""
    if len(ms) == 12:
        return "all year"
    # contiguous runs on a circle
    runs: list[list[int]] = []
    for m in ms:
        if runs and m == runs[-1][-1] + 1:
            runs[-1].append(m)
        else:
            runs.append([m])
    if len(runs) > 1 and runs[0][0] == 1 and runs[-1][-1] == 12:
        runs[0] = runs.pop() + runs[0]
    parts = [names[r[0] - 1] if len(r) == 1 else f"{names[r[0] - 1]} to {names[r[-1] - 1]}" for r in runs]
    return parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " and " + parts[-1]


def _short_span(months: list[int]) -> str:
    ms = sorted(months)
    if not ms:
        return ""
    if len(ms) == 1:
        return H.MONTH_LABELS[ms[0] - 1]
    return f"{H.MONTH_LABELS[ms[0] - 1]}–{H.MONTH_LABELS[ms[-1] - 1]}"


def _years_label(years: list[int] | tuple[int, int] | None) -> str | None:
    if not years:
        return None
    lo, hi = (min(years), max(years))
    return f"{lo}–{hi}" if lo != hi else str(lo)


def _confidence(n_years: int, good: int = 15, ok: int = 8) -> str:
    return "high" if n_years >= good else ("medium" if n_years >= ok else "low")


def _lower(conf: str) -> str:
    return {"high": "medium", "medium": "low", "low": "low"}[conf]


def _finding(fid: str, headline: str, level: str | None, confidence: str, glossary: str | None,
             kind: str, data: Any, sources: list[dict]) -> dict:
    f: dict[str, Any] = {"id": fid, "headline": headline}
    if level:
        f["level"] = level
    f["confidence"] = confidence
    if glossary:
        f["glossaryKey"] = glossary
    f["chart"] = {"kind": kind, "data": data}
    f["sources"] = _dedupe(sources)
    return f


def _r(v: float | None, nd: int = 2) -> float | None:
    return H.round_or_none(v, nd)


def _fmt_date(md: str | None) -> str | None:
    if not md:
        return None
    m, d = (int(x) for x in md.split("-"))
    return f"{H.MONTH_LABELS[m - 1]} {d}"


# ---------------------------------------------------------------- F2.1 bare months

def bare_months(field, series: dict[str, dict]) -> dict:
    _name, ts = _pick_series(series, "ndvi")
    daily, _var = _daily(ts, "ndvi")
    mvals = H.monthly(daily, how="median", sparse=True)
    if mvals and statistics.median(mvals.values()) > 1.5:  # raw MODIS scaled integers (x 0.0001)
        mvals = {k: v * 1e-4 for k, v in mvals.items()}
    clim = H.climatology(mvals, how="median")
    years = sorted({y for y, _m in mvals})
    months = []
    bare = []
    for m in range(1, 13):
        v = clim.get(m)
        state = "unknown" if v is None else ("bare" if v < BARE_NDVI else "cover")
        if state == "bare":
            bare.append(m)
        months.append({"month": m, "label": H.MONTH_LABELS[m - 1], "state": state, "ndvi": _r(v, 2)})
    data = {"threshold": BARE_NDVI, "months": months, "years": _years_label(years), "bareMonths": bare}

    if not clim:
        return _finding("bare-months", "We could not read plant cover for this field yet, so bare months are unknown.",
                        None, "low", "ndvi", "months", data, _src(ts))
    if bare:
        span = _month_span(bare)
        headline = f"Your field is bare {span}." if span != "all year" else "Your field shows little green cover all year."
        if any(m in bare for m in (12, 1, 2)):
            headline += " Bare soil washes away in winter storms."
    else:
        headline = "Your field has green cover in every month of a typical year."
    level = "high" if len(bare) >= 5 else ("medium" if len(bare) >= 3 else "low")
    conf = _confidence(len(years), good=10, ok=3)
    if len(clim) < 12:
        conf = _lower(conf)
    return _finding("bare-months", headline, level, conf, "ndvi", "months", data, _src(ts))


# ---------------------------------------------------------------- F2.2 risky seasons

def _dry_spell_frequency(precip: H.Daily) -> tuple[dict[int, float | None], dict[int, float | None],
                                                     dict[int, float | None], list[int]]:
    """Share of years with a 10+ day dry spell, per month: (all, before SPLIT_YEAR, since)."""
    valid = H.month_coverage(precip)
    hit: set[tuple[int, int]] = set()
    for start, _end, _n in H.dry_spells(precip, DRY_MM, DRY_SPELL_DAYS):
        d10 = start + timedelta(days=DRY_SPELL_DAYS - 1)
        hit.add((d10.year, d10.month))

    def freq(pred) -> dict[int, float | None]:
        out: dict[int, float | None] = {}
        for m in range(1, 13):
            ys = [y for (y, mm) in valid if mm == m and pred(y)]
            out[m] = (sum(1 for y in ys if (y, m) in hit) / len(ys)) if ys else None
        return out

    years = sorted({y for y, _ in valid})
    return freq(lambda y: True), freq(lambda y: y < SPLIT_YEAR), freq(lambda y: y >= SPLIT_YEAR), years


def _monthly_mean_counts(counts: dict[tuple[int, int], float], pred=lambda y: True) -> dict[int, float | None]:
    out: dict[int, float | None] = {}
    for m in range(1, 13):
        vals = [v for (y, mm), v in counts.items() if mm == m and pred(y)]
        out[m] = statistics.fmean(vals) if vals else None
    return out


def _change_phrase(before: float | None, since: float | None) -> str | None:
    if before is None or since is None:
        return None
    if before == 0:
        return "they now happen where they rarely did before 2010" if since >= 0.1 else None
    ratio = since / before
    if ratio >= 1.8:
        return f"about {ratio:.0f} times as common since 2010" if ratio >= 2.5 else "about twice as common since 2010"
    if ratio >= 1.25:
        return "more common since 2010"
    if ratio <= 0.55:
        return "about half as common since 2010"
    if ratio <= 0.8:
        return "less common since 2010"
    return "about as common as before 2010"


def _precip(series: dict[str, dict]) -> tuple[H.Daily, dict | None, str | None]:
    """Daily rain from IMERG, falling back to NASA POWER (coarser, model-based) with a note."""
    _pn, pts = _pick_series(series, "precip")
    precip, _ = _daily(pts, "precip")
    if precip:
        return precip, pts, None
    _wn, power = _pick_series(series, "power")
    precip, _ = _daily(power, "precip")
    if precip:
        return precip, power, "Rain from NASA POWER (no IMERG data)."
    return {}, None, None


def risky_seasons(field, series: dict[str, dict]) -> dict:
    us = _us(field)
    region = getattr(field, "region", "charlotte")
    precip, pts, precip_note = _precip(series)
    _wn, power = _pick_series(series, "power")
    tmax, _ = _daily(power, "tmax")

    sources = _src(pts) + _src(power)
    series_out = []
    highlight: list[int] = []
    level_score = 0
    parts: list[str] = []
    n_years_rain = 0

    if precip:
        f_all, f_before, f_since, years = _dry_spell_frequency(precip)
        n_years_rain = len(years)
        n_before = len([y for y in years if y < SPLIT_YEAR])
        grow = [m for m in GROWING_MONTHS.get(region, range(4, 10)) if f_all.get(m) is not None]
        if grow:
            top = max(grow, key=lambda m: f_all[m] or 0)
            top_f = f_all[top] or 0
            highlight = [top]
            for nb in (top - 1, top + 1):
                if nb in grow and (f_all[nb] or 0) >= 0.75 * top_f and top_f > 0:
                    highlight.append(nb)
            highlight.sort()
            hf = statistics.fmean(f_all[m] or 0 for m in highlight)
            span = _short_span(highlight)
            if hf > 0:
                txt = f"Dry spells of {DRY_SPELL_DAYS}+ days hit {span} in about {hf * 100:.0f}% of years"
                if n_before >= 5:
                    b = [f_before[m] for m in highlight if f_before[m] is not None]
                    s = [f_since[m] for m in highlight if f_since[m] is not None]
                    ch = _change_phrase(statistics.fmean(b) if b else None, statistics.fmean(s) if s else None)
                    if ch:
                        txt += f", {ch}"
                parts.append(txt + ".")
            else:
                parts.append(f"Long dry spells ({DRY_SPELL_DAYS}+ days) are rare in the growing season.")
            level_score = max(level_score, 2 if hf >= 0.5 else (1 if hf >= 0.25 else 0))

        def pct(d):
            return [None if d[m] is None else round(d[m] * 100) for m in range(1, 13)]

        series_out.append({"key": "drySpells", "label": f"Years with a {DRY_SPELL_DAYS}+ day dry spell",
                           "unit": "% of years", "values": pct(f_all), "before2010": pct(f_before),
                           "since2010": pct(f_since), "years": _years_label(years)})

    if tmax:
        counts = H.count_days(tmax, lambda v: v >= HEAT_C)
        m_all = _monthly_mean_counts(counts)
        m_before = _monthly_mean_counts(counts, lambda y: y < SPLIT_YEAR)
        m_since = _monthly_mean_counts(counts, lambda y: y >= SPLIT_YEAR)
        per_year = sum(v for v in m_all.values() if v is not None)
        b_year = sum(v for v in m_before.values() if v is not None)
        s_year = sum(v for v in m_since.values() if v is not None)
        heat_years = sorted({y for y, _ in counts})
        thr = "90 °F" if us else f"{HEAT_C:.0f} °C"
        if per_year >= 1:
            txt = f"Days of {thr} or hotter: about {per_year:.0f} a year"
            if any(y < SPLIT_YEAR for y in heat_years) and abs(s_year - b_year) >= max(2.0, 0.15 * b_year):
                txt += f" ({'up' if s_year > b_year else 'down'} from {b_year:.0f} before 2010 to {s_year:.0f} since)"
            parts.append(txt + ".")
        level_score = max(level_score, 2 if per_year >= 30 else (1 if per_year >= 10 else 0))
        series_out.append({"key": "heatDays", "label": f"Days at or above {HEAT_C:.0f} °C (90 °F)",
                           "unit": "days per month",
                           "values": [_r(m_all[m], 1) for m in range(1, 13)],
                           "before2010": [_r(m_before[m], 1) for m in range(1, 13)],
                           "since2010": [_r(m_since[m], 1) for m in range(1, 13)],
                           "years": _years_label(heat_years)})

    data = {"months": H.MONTH_LABELS, "series": series_out, "highlight": highlight, "splitYear": SPLIT_YEAR,
            "thresholds": {"dryMmPerDay": DRY_MM, "drySpellDays": DRY_SPELL_DAYS, "heatC": HEAT_C}}
    if precip_note:
        data["note"] = precip_note
    if not series_out:
        return _finding("risky-seasons", "We do not have rain or temperature data for this field yet, so risky seasons are unknown.",
                        None, "low", "dry-spell", "monthlyBars", data, sources)
    conf = _confidence(n_years_rain) if precip else "low"
    if not tmax or precip_note:
        conf = _lower(conf)
    level = ["low", "medium", "high"][level_score]
    return _finding("risky-seasons", " ".join(parts) or "Dry spells and heat days by month.", level, conf,
                    "dry-spell", "monthlyBars", data, sources)


# ---------------------------------------------------------------- F2.3 water trend

def _trend_block(values: dict[int, float], since: int | None, relative_to_mean: bool) -> dict:
    t = H.trend_from_annual(values, since)
    ys = sorted(y for y in values if since is None or y >= since)
    mean = statistics.fmean(values[y] for y in ys) if ys else None
    pct = None
    if relative_to_mean and t["slopePerDecade"] is not None and mean:
        pct = t["slopePerDecade"] / abs(mean) * 100
    fit = []
    if t["slope"] is not None and ys:
        fit = [{"x": y, "y": _r(t["intercept"] + t["slope"] * y, 2)} for y in (ys[0], ys[-1])]
    return {"direction": t["direction"], "slopePerDecade": _r(t["slopePerDecade"], 3),
            "pctPerDecade": _r(pct, 1), "pValue": _r(t["pValue"], 3), "note": t["note"], "n": t["n"],
            "since": ys[0] if ys else None, "fit": fit}


def _sm_annual_anomaly(daily: H.Daily) -> dict[int, float]:
    """Yearly root-zone soil moisture as % departure from the period mean (unit-free)."""
    mvals = H.monthly(daily, how="mean", min_coverage=0.6)
    yearly = H.annual_from_monthly(mvals, min_months=10)
    if not yearly:
        return {}
    mean = statistics.fmean(yearly.values())
    if mean == 0:
        return {}
    return {y: (v - mean) / abs(mean) * 100 for y, v in yearly.items()}


def _trend_words(block: dict, what: str, unit_word: str) -> str:
    if block["n"] < 3:
        return f"{what} has too few years to show a trend"
    since = block["since"]
    if block["direction"] == "flat":
        return f"{what} shows no clear trend since {since}"
    verb = "risen" if block["direction"] == "up" else "dropped"
    amount = block["pctPerDecade"]
    hedge = "" if block["note"] == "clear trend" else " (a possible, not certain, trend)"
    if amount is not None:
        return f"{what} has {verb} about {abs(amount):.0f}% per decade since {since}{hedge}"
    return f"{what} has {verb} since {since}{hedge}"


def water_trend(field, series: dict[str, dict]) -> dict:
    us = _us(field)
    precip, pts, precip_note = _precip(series)
    _sn, smap = _pick_series(series, "smap")
    sm_recent, _ = _daily(smap, "rootzone")
    _ln, longsm = _pick_series(series, "sm_long")
    sm_long, _ = _daily(longsm, "rootzone")
    _gn, grace = _pick_series(series, "grace")
    tws, tws_var = _daily(grace, "tws")

    series_out = []
    sources: list[dict] = []
    words: list[str] = []
    level_score = 0
    rain_years = sm_years = 0

    if precip:
        rain = H.annual(precip, how="sum")
        if rain:
            block = _trend_block(rain, since=None, relative_to_mean=True)
            rain_years = block["n"]
            series_out.append({"key": "rain", "label": "Yearly rain", "unit": "mm",
                               "points": [{"x": y, "y": _r(v, 0)} for y, v in sorted(rain.items())],
                               "trend": block})
            sources += _src(pts)
            words.append(_trend_words(block, "Yearly rain", "rain"))
            if block["direction"] == "down":
                level_score = max(level_score, 2 if block["note"] == "clear trend" else 1)
            mean_rain = statistics.fmean(rain.values())
            words_mean = f"Your field gets about {_mm(mean_rain, us)} of rain a year"
            words.insert(0, words_mean)

    for daily, ts, label, key in ((sm_long, longsm, "Root-zone soil moisture (vs. average)", "rootZoneLong"),
                                  (sm_recent, smap, "Root-zone soil moisture, SMAP (vs. average)", "rootZone")):
        if not daily:
            continue
        anom = _sm_annual_anomaly(daily)
        if len(anom) < 2:
            continue
        block = _trend_block(anom, since=None, relative_to_mean=False)
        # the anomaly is already in % of the mean, so its slope is the % change per decade
        block["pctPerDecade"] = None if block["slopePerDecade"] is None else _r(block["slopePerDecade"], 1)
        sm_years = max(sm_years, block["n"])
        series_out.append({"key": key, "label": label, "unit": "% vs. average",
                           "points": [{"x": y, "y": _r(v, 1)} for y, v in sorted(anom.items())],
                           "trend": block})
        sources += _src(ts)
        if key == "rootZoneLong" or not sm_long:
            words.append(_trend_words(block, "Root-zone soil moisture", "soil"))
            if block["direction"] == "down":
                pct = abs(block["pctPerDecade"] or 0)
                level_score = max(level_score, 2 if (block["note"] == "clear trend" and pct >= 5) else 1)

    context = None
    if tws:
        mvals = H.monthly(tws, how="mean", sparse=True)
        yearly = H.annual_from_monthly(mvals, min_months=6)
        if len(yearly) >= 3:
            block = _trend_block(yearly, since=None, relative_to_mean=False)
            unit = (grace.get("units") or {}).get(tws_var or "", "cm")
            context = {"key": "grace", "label": "Regional water storage (GRACE/GRACE-FO, ~300 km)",
                       "unit": unit, "trend": block,
                       "points": [{"x": y, "y": _r(v, 2)} for y, v in sorted(yearly.items())],
                       "note": "Regional context only: one GRACE pixel covers far more than one field."}
            sources += _src(grace)
            if block["direction"] != "flat":
                words.append(f"Regional groundwater and soil storage (GRACE-FO) is {'rising' if block['direction'] == 'up' else 'falling'}")

    data = {"xLabel": "Year", "series": series_out, "context": context}
    if precip_note:
        data["note"] = precip_note
    if not series_out:
        return _finding("water-trend", "We do not have rain or soil-moisture records for this field yet, so the water trend is unknown.",
                        None, "low", "soil-moisture-anomaly", "line", data, sources)
    headline = ". ".join(w[0].upper() + w[1:] for w in words) + "."
    if rain_years >= 15 and sm_years >= 8:
        conf = "high"
    elif rain_years >= 8 or sm_years >= 5:
        conf = "medium"
    else:
        conf = "low"
    if precip_note:
        conf = _lower(conf)
    level = ["low", "medium", "high"][level_score]
    return _finding("water-trend", headline, level, conf, "soil-moisture-anomaly", "line", data, sources)


# ---------------------------------------------------------------- F2.4 erosion

def rainfall_erosivity(annual_mm: float) -> float:
    """R factor (MJ mm ha-1 h-1 yr-1) from mean annual rain (Renard & Freimund 1994, J. Hydrology 157)."""
    if annual_mm <= 850:
        return 0.0483 * annual_mm ** 1.61
    return 587.8 - 1.219 * annual_mm + 0.004105 * annual_mm ** 2


def ls_factor(slope_pct: float, length_m: float = USLE_UNIT_LENGTH_M) -> float:
    """USLE slope length-steepness factor (Wischmeier & Smith 1978, Agriculture Handbook 537)."""
    s = max(slope_pct, 0.0)
    theta = math.atan(s / 100)
    m = 0.2 if s < 1 else 0.3 if s < 3.5 else 0.4 if s < 5 else 0.5
    return (length_m / USLE_UNIT_LENGTH_M) ** m * (65.41 * math.sin(theta) ** 2 + 4.56 * math.sin(theta) + 0.065)


def erosion(field, series: dict[str, dict], static: dict[str, dict], bare: list[int] | None = None) -> dict:
    us = _us(field)
    region = getattr(field, "region", "charlotte")
    soil = _static(static, ["soil", "ssurgo", "soilgrids"])
    terrain = _static(static, ["slope", "srtm", "terrain", "elevation", "dem"])
    precip, pts, precip_note = _precip(series)
    defaults: list[str] = []
    sources = _src(soil) + _src(terrain)

    slope = _number(_lookup(terrain, ["slope_pct", "slope_percent", "slopePct", "slope"]))
    if slope is None:
        deg = _number(_lookup(terrain, ["slope_deg", "slope_degrees"]))
        slope = math.tan(math.radians(deg)) * 100 if deg is not None else None
    if slope is None:
        slope = DEFAULT_SLOPE_PCT
        defaults.append("slope")

    k_us = _number(_lookup(soil, ["kffact", "kwfact", "k_factor", "kfactor", "k"]))
    if k_us is None:
        k_us = DEFAULT_K_US
        defaults.append("soil erodibility (K)")
    soil_name = _lookup(soil, ["texture", "texdesc", "muname", "soil_name", "name"])
    soil_name = soil_name if isinstance(soil_name, str) and soil_name.strip() else None

    heavy_per_year = heavy_before = heavy_since = None
    if precip:
        rain = H.annual(precip, how="sum")
        heavy = H.count_days(precip, lambda v: v >= HEAVY_RAIN_MM)
        hy: dict[int, float] = {}
        for (y, _m), v in heavy.items():
            hy[y] = hy.get(y, 0.0) + v
        hy = {y: v for y, v in hy.items() if y in rain}  # full years only
        if hy:
            heavy_per_year = statistics.fmean(hy.values())
            b = [v for y, v in hy.items() if y < SPLIT_YEAR]
            s = [v for y, v in hy.items() if y >= SPLIT_YEAR]
            heavy_before = statistics.fmean(b) if len(b) >= 3 else None
            heavy_since = statistics.fmean(s) if len(s) >= 3 else None
        annual_mm = statistics.fmean(rain.values()) if rain else None
        sources += _src(pts)
    else:
        annual_mm = None
    if annual_mm is None:
        annual_mm = DEFAULT_ANNUAL_RAIN_MM.get(region, 1100.0)
        defaults.append("rainfall")

    R = rainfall_erosivity(annual_mm)
    K = k_us * K_US_TO_SI
    LS = ls_factor(slope)
    modifier = 1.0
    if heavy_per_year and heavy_since is not None:
        modifier = max(0.8, min(1.3, heavy_since / heavy_per_year))
    A = R * K * LS * modifier
    level = "high" if A >= EROSION_HIGH else ("medium" if A >= EROSION_MEDIUM else "low")

    slope_word = "flat" if slope < 2 else "gentle" if slope < 5 else "moderate" if slope < 10 else "steep"
    k_word = ("resists washing" if k_us < 0.2 else "washes moderately easily" if k_us < 0.35 else "washes easily")
    reasons = [
        {"key": "slope", "label": "Slope", "value": _r(slope, 1), "unit": "%",
         "text": f"{slope_word.capitalize()} slope ({round(slope, 1):g}%)", "isDefault": "slope" in defaults},
        {"key": "soil", "label": "Soil erodibility (K)", "value": _r(k_us, 2), "unit": "",
         "text": f"{(soil_name or 'Soil').capitalize()} that {k_word}", "isDefault": "soil erodibility (K)" in defaults},
    ]
    if heavy_per_year is not None:
        txt = f"About {heavy_per_year:.0f} days a year with {'1 inch' if us else '25 mm'} or more of rain"
        if heavy_before is not None and heavy_since is not None and heavy_since >= 1.2 * heavy_before:
            txt += ", more since 2010"
        reasons.append({"key": "heavyRain", "label": "Heavy-rain days", "value": _r(heavy_per_year, 1),
                        "unit": "days per year", "text": txt, "isDefault": False})
    if bare:
        reasons.append({"key": "bare", "label": "Bare months", "value": len(bare), "unit": "months",
                        "text": f"Bare soil {_month_span(bare)}", "isDefault": False})

    data = {"level": level, "index": _r(A, 1), "unit": "t/ha/yr (bare-soil potential)",
            "thresholds": {"medium": EROSION_MEDIUM, "high": EROSION_HIGH},
            "factors": {"R": _r(R, 0), "K": _r(K, 4), "LS": _r(LS, 3), "heavyRainModifier": _r(modifier, 2)},
            "reasons": reasons,
            "assumptions": [f"slope length {USLE_UNIT_LENGTH_M} m", "no crop cover (C = 1), no conservation practice (P = 1)",
                            "R from mean yearly rain (Renard & Freimund 1994)"],
            "defaultsUsed": defaults}
    top = [r["text"][0].lower() + r["text"][1:] for r in reasons[:2]]
    headline = f"Erosion risk is {level}: {top[0]} and {top[1]}."
    if heavy_per_year is not None and heavy_per_year >= 1:
        headline += f" About {heavy_per_year:.0f} heavy-rain days a year can wash soil off."
    if bare and any(m in bare for m in (12, 1, 2, 3)):
        headline += " Bare winter months add to the risk."
    if defaults:
        headline += f" (Rough estimate: typical values used for {', '.join(defaults)}.)"
    conf = "high" if not defaults else ("medium" if len(defaults) == 1 else "low")
    if precip_note:
        conf = _lower(conf)
        data["note"] = precip_note
    return _finding("erosion", headline, level, conf, "erosion-risk", "level", data, sources)


# ---------------------------------------------------------------- F2.5 frost

def _doy_to_md(doy: float, year: int = 2001) -> str:
    d = date(year, 1, 1) + timedelta(days=round(doy) - 1)
    return f"{d.month:02d}-{d.day:02d}"


def _quantile(vals: list[float], q: float) -> float:
    if len(vals) == 1:
        return vals[0]
    s = sorted(vals)
    pos = q * (len(s) - 1)
    lo = int(math.floor(pos))
    hi = min(lo + 1, len(s) - 1)
    return s[lo] + (s[hi] - s[lo]) * (pos - lo)


def frost(field, series: dict[str, dict]) -> dict:
    us = _us(field)
    _wn, power = _pick_series(series, "power")
    tmin, _ = _daily(power, "tmin")
    sources = _src(power)
    empty = {"lastSpringFrost": None, "firstFallFrost": None, "lastSpringFrostLate": None,
             "firstFallFrostEarly": None, "frostFreeDays": None, "years": 0, "yearsWithFrost": 0,
             "thresholdC": FROST_C}
    if not tmin:
        return _finding("frost", "We do not have temperature records for this field yet, so frost dates are unknown.",
                        None, "low", "frost-risk", "dateRange", empty, sources)

    by_year: dict[int, list[tuple[date, float | None]]] = {}
    for d, v in tmin.items():
        by_year.setdefault(d.year, []).append((d, v))
    spring: list[float] = []   # day of year (non-leap scale) of last spring frost
    fall: list[float] = []
    free_days: list[float] = []
    years_used = 0
    years_frost = 0
    for y, rows in sorted(by_year.items()):
        h1 = [(d, v) for d, v in rows if d.month <= 6]
        h2 = [(d, v) for d, v in rows if d.month >= 7]
        n1 = 182 if H._is_leap(y) else 181
        if (sum(1 for _, v in h1 if v is not None) < 0.9 * n1
                or sum(1 for _, v in h2 if v is not None) < 0.9 * 184):
            continue
        years_used += 1
        sp = [d for d, v in h1 if v is not None and v <= FROST_C]
        fa = [d for d, v in h2 if v is not None and v <= FROST_C]
        if sp or fa:
            years_frost += 1

        def doy(d: date) -> int:  # leap-neutral day of year
            return (date(2001, d.month, min(d.day, 28 if d.month == 2 else d.day)) - date(2001, 1, 1)).days + 1

        s_doy = doy(max(sp)) if sp else None
        f_doy = doy(min(fa)) if fa else None
        if s_doy is not None:
            spring.append(s_doy)
        if f_doy is not None:
            fall.append(f_doy)
        free_days.append((f_doy if f_doy is not None else 366) - (s_doy if s_doy is not None else 0) - 1)

    if years_used == 0:
        return _finding("frost", "Temperature records are too patchy to estimate frost dates.",
                        None, "low", "frost-risk", "dateRange", empty, sources)

    conf = _confidence(years_used)
    frost_share = years_frost / years_used
    data = dict(empty)
    data.update({"years": years_used, "yearsWithFrost": years_frost,
                 "frostFreeDays": round(statistics.median(free_days)) if free_days else None,
                 "period": _years_label([y for y in by_year])})
    thr = "32 °F (0 °C)" if us else "0 °C"
    if frost_share < 0.2 or (len(spring) < 0.5 * years_used and len(fall) < 0.5 * years_used):
        data["frostFreeDays"] = 365 if years_frost == 0 else data["frostFreeDays"]
        headline = (f"Frost (air at {thr} or colder) almost never happens here: "
                    f"{years_frost} of {years_used} years had any.")
        return _finding("frost", headline, "low", conf, "frost-risk", "dateRange", data, sources)

    sp_md = _doy_to_md(statistics.median(spring)) if spring else None
    fa_md = _doy_to_md(statistics.median(fall)) if fall else None
    data.update({"lastSpringFrost": sp_md, "firstFallFrost": fa_md,
                 "lastSpringFrostLate": _doy_to_md(_quantile(spring, 0.9)) if spring else None,
                 "firstFallFrostEarly": _doy_to_md(_quantile(fall, 0.1)) if fall else None})
    ffd = data["frostFreeDays"]
    bits = []
    if sp_md:
        bits.append(f"The last spring frost usually comes around {_fmt_date(sp_md)}")
    if fa_md:
        bits.append(f"the first fall frost around {_fmt_date(fa_md)}")
    headline = " and ".join(bits)
    if ffd:
        headline += f", giving about {ffd} frost-free days"
    headline += "."
    if data["lastSpringFrostLate"] and data["lastSpringFrostLate"] != sp_md:
        headline += f" In 1 year out of 10, frost comes as late as {_fmt_date(data['lastSpringFrostLate'])}."
    level = "low" if (ffd or 0) >= 200 else ("medium" if (ffd or 0) >= 150 else "high")
    return _finding("frost", headline, level, conf, "frost-risk", "dateRange", data, sources)


# ---------------------------------------------------------------- entry point

def build_findings(field, series: dict[str, dict], static: dict[str, dict]) -> list[dict]:
    """Return the five F2 findings for one field, in contract order. Never raises on missing data."""
    series = {k: v for k, v in (series or {}).items() if isinstance(v, dict)}
    static = {k: v for k, v in (static or {}).items() if isinstance(v, dict)}
    bm = bare_months(field, series)
    bare = bm["chart"]["data"].get("bareMonths") or []
    return [
        bm,
        risky_seasons(field, series),
        water_trend(field, series),
        erosion(field, series, static, bare),
        frost(field, series),
    ]


# ---------------------------------------------------------------- self-test (synthetic data)

def _synthetic(seed: int = 7) -> tuple[dict, dict]:
    import random
    rnd = random.Random(seed)
    src = lambda ds, prov: {"dataset": ds, "provider": prov, "url": "https://example.invalid/" + ds}  # noqa: E731
    days = list(H.date_range(date(2000, 6, 1), date(2025, 12, 31)))
    ds = [d.isoformat() for d in days]
    rain, tmax, tmin = [], [], []
    for d in days:
        doy = d.timetuple().tm_yday
        summer = d.month in (6, 7)
        p_wet = 0.30 - (0.18 if (summer and d.year >= 2010) else 0.0)
        rain.append(round(rnd.expovariate(1 / 9.0), 1) if rnd.random() < p_wet else 0.0)
        season = math.cos(2 * math.pi * (doy - 200) / 365.25)
        tmax.append(round(22 + 10 * season + rnd.gauss(0, 3) + 0.05 * (d.year - 2000), 1))
        tmin.append(round(9 + 11 * season + rnd.gauss(0, 3), 1))
    imerg = {"source": src("GPM IMERG Final daily", "NASA"), "field_id": "test", "dates": ds,
             "vars": {"precip": rain}, "units": {"precip": "mm/day"}}
    power = {"source": src("NASA POWER daily", "NASA"), "field_id": "test", "dates": ds,
             "vars": {"T2M_MAX": tmax, "T2M_MIN": tmin, "PRECTOTCORR": rain},
             "units": {"T2M_MAX": "C", "T2M_MIN": "C", "PRECTOTCORR": "mm/day"}}
    nd_dates, nd = [], []
    for d in days[::16]:
        green = 0.75 if 5 <= d.month <= 9 else (0.5 if d.month in (10, 11) else 0.2)
        nd_dates.append(d.isoformat())
        nd.append(round(green + rnd.gauss(0, 0.04), 3))
    ndvi = {"source": src("MODIS MOD13Q1 NDVI", "NASA"), "field_id": "test", "dates": nd_dates,
            "vars": {"ndvi": nd}, "units": {"ndvi": "1"}}
    sm_days = [d for d in days if d >= date(2015, 4, 1)]
    smap = {"source": src("SMAP L4 root zone", "NASA"), "field_id": "test", "dates": [d.isoformat() for d in sm_days],
            "vars": {"sm_rootzone": [round(0.30 - 0.003 * (d.year - 2015) + rnd.gauss(0, 0.01), 4) for d in sm_days]},
            "units": {"sm_rootzone": "m3/m3"}}
    g_dates = [date(y, m, 15) for y in range(2002, 2026) for m in range(1, 13) if not (2017 <= y <= 2018 and m > 6)]
    grace = {"source": src("GRACE/GRACE-FO mascon", "NASA"), "field_id": "test", "dates": [d.isoformat() for d in g_dates],
             "vars": {"lwe_thickness": [round(-0.3 * (d.year - 2002) + rnd.gauss(0, 2), 2) for d in g_dates]},
             "units": {"lwe_thickness": "cm"}}
    series = {"imerg": imerg, "power": power, "modis_ndvi": ndvi, "smap": smap, "grace": grace}
    static = {"soil": {"source": src("SSURGO", "USDA"), "kffact": 0.32, "texture": "silt loam"},
              "slope": {"source": src("SRTM 30 m", "NASA"), "slope_pct": 4.5}}
    return series, static


def _check(findings: list[dict]) -> None:
    ids = ["bare-months", "risky-seasons", "water-trend", "erosion", "frost"]
    kinds = {"bare-months": "months", "risky-seasons": "monthlyBars", "water-trend": "line",
             "erosion": "level", "frost": "dateRange"}
    assert [f["id"] for f in findings] == ids, [f["id"] for f in findings]
    allowed = {"id", "headline", "level", "confidence", "glossaryKey", "chart", "sources"}
    for f in findings:
        assert set(f) <= allowed, set(f) - allowed
        assert isinstance(f["headline"], str) and f["headline"], f
        assert f.get("level") in (None, "low", "medium", "high"), f["level"]
        assert f["confidence"] in ("high", "medium", "low")
        assert f["chart"]["kind"] == kinds[f["id"]]
        assert isinstance(f["sources"], list)
        for s in f["sources"]:
            assert {"dataset", "provider", "url"} <= set(s), s


def _selftest() -> None:
    import json
    from types import SimpleNamespace

    # harmonize unit checks
    t = H.linear_trend([1, 2, 3, 4, 5], [2, 4, 6, 8, 10])
    assert abs(t["slope"] - 2) < 1e-12 and t["direction"] == "up" and t["pValue"] == 0.0
    assert abs(H.t_two_sided_p(2.0, 10) - 0.07339) < 1e-4, H.t_two_sided_p(2.0, 10)
    assert abs(H.t_two_sided_p(2.228, 10) - 0.05) < 1e-3
    pr = {date(2020, 1, 1) + timedelta(days=i): (0.0 if 5 <= i < 17 else 5.0) for i in range(40)}
    sp = H.dry_spells(pr)
    assert len(sp) == 1 and sp[0][2] == 12, sp
    pr[date(2020, 1, 10)] = None  # a gap splits the run: neither half reaches 10 days
    assert H.dry_spells(pr) == []
    assert _month_span([12, 1, 2, 3, 4]) == "December to April"
    assert _month_span([7, 12, 1]) == "December to January and July", _month_span([7, 12, 1])
    assert abs(rainfall_erosivity(1100) - (587.8 - 1.219 * 1100 + 0.004105 * 1100 ** 2)) < 1e-9

    try:
        from pipeline.config import get_field
        field = get_field("union-corn")
    except Exception:  # config not available: a stand-in with the same attributes
        field = SimpleNamespace(id="union-corn", name="Test field", county="Union County, NC",
                                lat=34.98, lon=-80.47, region="charlotte")
    series, static = _synthetic()
    full = build_findings(field, series, static)
    _check(full)
    bm = full[0]["chart"]["data"]["bareMonths"]
    assert bm == [1, 2, 3, 4, 12], bm
    assert full[1]["chart"]["data"]["highlight"], full[1]
    assert "since 2010" in full[1]["headline"], full[1]["headline"]
    smap_trend = [s for s in full[2]["chart"]["data"]["series"] if s["key"] == "rootZone"][0]["trend"]
    assert smap_trend["direction"] == "down", smap_trend
    assert full[3]["confidence"] == "high" and full[3]["level"] in ("medium", "high"), full[3]
    fr = full[4]["chart"]["data"]
    assert fr["lastSpringFrost"] and fr["firstFallFrost"] and fr["lastSpringFrost"] < fr["firstFallFrost"], fr

    empty = build_findings(field, {}, {})
    _check(empty)
    assert all(f["confidence"] == "low" for f in empty), [f["confidence"] for f in empty]

    partial = build_findings(SimpleNamespace(id="choluteca", region="honduras", name="Choluteca"),
                             {"power": series["power"]}, {})
    _check(partial)

    for f in full:
        print(f"[{f['id']:13}] level={f.get('level', '-'):6} conf={f['confidence']:6} {f['headline']}")
    print("-- degraded (no data) --")
    for f in empty:
        print(f"[{f['id']:13}] conf={f['confidence']:6} {f['headline']}")
    print("-- partial (POWER only, Honduras) --")
    for f in partial:
        print(f"[{f['id']:13}] level={f.get('level', '-'):6} conf={f['confidence']:6} {f['headline']}")
    json.dumps(full + empty + partial)  # must be JSON serialisable
    print("self-test OK")


if __name__ == "__main__":
    _selftest()
