#!/usr/bin/env python3
"""Write deterministic MOCK data for the Exo Crop frontend.

Shapes follow docs/prd-frontend.md section 6 ("Data contracts") exactly; see also
src/lib/types.ts. Every value here is a plausible placeholder, NOT real measurements.
The pipeline (pipeline/) overwrites these files with real output.

Standard library only. Deterministic: same output on every run (seeded RNG, no clock).

    python3 scripts/mock/make_mock_data.py

Files written (relative to the repo root):
    data/fields/index.json            (array: mock status documented in data/README.md)
    data/fields/<id>.json             union-corn, rowan-soy, iredell-wheat, choluteca
    data/glossary.json
    data/maps/<layer>.json            water-stress, erosion, frost, bare-months
    data/scenarios.json
"""

from __future__ import annotations

import json
import math
import random
from datetime import date, timedelta
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = REPO_ROOT / "data"

META = {"mock": True, "note": "Placeholder data for frontend development; replaced by pipeline output"}

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

# ---------------------------------------------------------------------------
# Source objects (real dataset names and landing-page URLs; the numbers are mock).
# Shape: { dataset, provider, years?, resolution?, url } (TS type Source).


def src(dataset: str, provider: str, url: str, years: str | None = None, resolution: str | None = None) -> dict:
    out = {"dataset": dataset, "provider": provider}
    if years:
        out["years"] = years
    if resolution:
        out["resolution"] = resolution
    out["url"] = url
    return out


S = {
    # https://nsidc.org/data/spl4smgp
    "smap": src("SMAP L4 Surface and Root-Zone Soil Moisture (SPL4SMGP)", "NASA",
                "https://nsidc.org/data/spl4smgp", "2015–2025", "9 km"),
    # https://disc.gsfc.nasa.gov/datasets/GPM_3IMERGDF_07/summary
    "imerg": src("GPM IMERG Final Precipitation L3 Daily (GPM_3IMERGDF)", "NASA",
                 "https://disc.gsfc.nasa.gov/datasets/GPM_3IMERGDF_07/summary", "2000–2025", "0.1° (~10 km)"),
    # https://lpdaac.usgs.gov/products/mod13q1v061/
    "modis": src("MODIS/Terra Vegetation Indices 16-Day 250 m (MOD13Q1)", "NASA",
                 "https://lpdaac.usgs.gov/products/mod13q1v061/", "2000–2025", "250 m"),
    # https://lpdaac.usgs.gov/products/hlsl30v002/
    "hls": src("Harmonized Landsat Sentinel-2 (HLSL30/HLSS30)", "NASA",
               "https://lpdaac.usgs.gov/products/hlsl30v002/", "2015–2025", "30 m"),
    # https://power.larc.nasa.gov/docs/services/api/temporal/daily/
    "power": src("NASA POWER Daily Agroclimatology", "NASA",
                 "https://power.larc.nasa.gov/", "2000–2025", "0.5° × 0.625°"),
    # https://lpdaac.usgs.gov/products/eco_l2t_lstev002/
    "ecostress": src("ECOSTRESS Land Surface Temperature (ECO_L2T_LSTE)", "NASA",
                     "https://lpdaac.usgs.gov/products/eco_l2t_lstev002/", "2018–2025", "70 m"),
    # https://podaac.jpl.nasa.gov/dataset/TELLUS_GRAC-GRFO_MASCON_CRI_GRID_RL06.3_V4
    "grace": src("GRACE/GRACE-FO JPL Mascon Water Storage (RL06.3)", "NASA",
                 "https://podaac.jpl.nasa.gov/dataset/TELLUS_GRAC-GRFO_MASCON_CRI_GRID_RL06.3_V4",
                 "2002–2025", "~300 km"),
    # https://lpdaac.usgs.gov/products/srtmgl1v003/
    "srtm": src("SRTM Global 1 arc-second Elevation (SRTMGL1)", "NASA",
                "https://lpdaac.usgs.gov/products/srtmgl1v003/", "2000", "30 m"),
    # https://nassgeodata.gmu.edu/CropScape/
    "cdl": src("USDA NASS Cropland Data Layer (CropScape)", "USDA",
               "https://nassgeodata.gmu.edu/CropScape/", "2015–2025", "30 m"),
    # https://sdmdataaccess.nrcs.usda.gov/
    "ssurgo": src("USDA NRCS SSURGO Soil Survey (Soil Data Access)", "USDA",
                  "https://sdmdataaccess.nrcs.usda.gov/", None, "1:24,000"),
    # https://quickstats.nass.usda.gov/
    "nass": src("USDA NASS Quick Stats county yields", "USDA",
                "https://quickstats.nass.usda.gov/", "2010–2025", "county"),
    # https://mymarketnews.ams.usda.gov/
    "ams": src("USDA AMS Market News grain prices", "USDA",
               "https://mymarketnews.ams.usda.gov/", "2020–2025", "regional"),
    # https://www.nrcs.usda.gov/resources/guides-and-instructions/cover-crop-termination-guidelines
    "nrcs_cover": src("USDA NRCS Cover Crop guidance (Practice Standard 340)", "USDA",
                      "https://www.nrcs.usda.gov/resources/guides-and-instructions/conservation-practice-standards"),
    # https://open-meteo.com/en/docs
    "openmeteo": src("Open-Meteo 16-day forecast (saved snapshot)", "Open-Meteo",
                     "https://open-meteo.com/en/docs", "2026-11-14 snapshot", "~11 km"),
    # https://gaez.fao.org/
    "gaez": src("FAO GAEZ v4 crop suitability", "FAO", "https://gaez.fao.org/", "1981–2010 baseline", "~9 km"),
    # https://www.cocorahs.org/
    "cocorahs": src("CoCoRaHS volunteer rain gauges", "CoCoRaHS", "https://www.cocorahs.org/", "2010–2025", "point"),
}


def with_years(key: str, years: str) -> dict:
    out = dict(S[key])
    out["years"] = years
    return out


# ---------------------------------------------------------------------------
# Helpers


def r2(x: float) -> float:
    return round(x, 2)


def clamp(x: float, lo: float = 0, hi: float = 100) -> float:
    return max(lo, min(hi, x))


def level_of(risk: float) -> str:
    return "low" if risk < 0.33 else ("medium" if risk < 0.6 else "high")


def linear_trend(xs: list[float], ys: list[float]) -> float:
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    den = sum((x - mx) ** 2 for x in xs)
    return num / den


# ---------------------------------------------------------------------------
# Finding builders (chart.data shapes documented in data/README.md)


def finding_bare_months(rng: random.Random, cover: list[str], headline: str, ndvi_peak: float, sources: list[dict]) -> dict:
    ndvi = []
    for c in cover:
        base = ndvi_peak if c == "crop" else (0.42 if c == "partial" else 0.22)
        ndvi.append(r2(base + rng.uniform(-0.04, 0.04)))
    bare = sum(1 for c in cover if c == "bare")
    return {
        "id": "bare-months",
        "headline": headline,
        "level": "high" if bare >= 4 else ("medium" if bare >= 2 else "low"),
        "confidence": "high",
        "glossaryKey": "ndvi",
        "chart": {
            "kind": "months",
            "data": {"months": MONTHS, "cover": cover, "ndvi": ndvi, "bareCount": bare},
        },
        "sources": sources,
    }


def finding_risky_seasons(rng: random.Random, headline: str, early: list[int], recent: list[int], heat: list[int],
                          level: str, sources: list[dict], periods=("2000–2009", "2010–2025")) -> dict:
    return {
        "id": "risky-seasons",
        "headline": headline,
        "level": level,
        "confidence": "medium",
        "glossaryKey": "dry-spell",
        "chart": {
            "kind": "monthlyBars",
            "data": {
                "months": MONTHS,
                "unit": "% of years",
                "series": [
                    {"key": "drySpellEarly", "label": f"Dry spells {periods[0]}", "values": early},
                    {"key": "drySpellRecent", "label": f"Dry spells {periods[1]}", "values": recent},
                    {"key": "heatWave", "label": f"Heat waves {periods[1]}", "values": heat},
                ],
            },
        },
        "sources": sources,
    }


def finding_water_trend(rng: random.Random, headline_tpl: str, base: float, slope: float, noise: float,
                        unit: str, metric: str, sources: list[dict], digits: int = 1) -> dict:
    years = list(range(2000, 2026))
    vals = [round(base + slope * (y - 2000) + rng.gauss(0, noise), digits) for y in years]
    per_decade = round(linear_trend(years, vals) * 10, digits)
    thr = 0.02 * abs(base)  # under 2% of the mean per decade counts as flat
    direction = "down" if per_decade < -thr else ("up" if per_decade > thr else "flat")
    return {
        "id": "water-trend",
        "headline": headline_tpl.format(per_decade=f"{abs(per_decade):g}"),
        "level": "medium" if direction == "down" else "low",
        "confidence": "medium",
        "glossaryKey": "water-balance",
        "chart": {
            "kind": "line",
            "data": {
                "metric": metric,
                "unit": unit,
                "points": [{"year": y, "value": v} for y, v in zip(years, vals)],
                "trend": {"direction": direction, "perDecade": per_decade},
            },
        },
        "sources": sources,
    }


def finding_erosion(headline: str, level: str, reasons: list[dict], sources: list[dict], confidence: str = "high") -> dict:
    return {
        "id": "erosion",
        "headline": headline,
        "level": level,
        "confidence": confidence,
        "glossaryKey": "cover-crop",
        "chart": {"kind": "level", "data": {"level": level, "reasons": reasons}},
        "sources": sources,
    }


def finding_frost(headline: str, level: str, spring: dict | None, fall: dict | None, free_days: int | None,
                  sources: list[dict], confidence: str = "high", note: str | None = None) -> dict:
    data: dict = {"lastSpringFrost": spring, "firstFallFrost": fall, "frostFreeDays": free_days,
                  "thresholdF": 32}
    if note:
        data["note"] = note
    return {
        "id": "frost",
        "headline": headline,
        "level": level,
        "confidence": confidence,
        "glossaryKey": "frost-risk",
        "chart": {"kind": "dateRange", "data": data},
        "sources": sources,
    }


# ---------------------------------------------------------------------------
# Planting builder


def planting(rng: random.Random, crop: str, crop_label: str, base_risk: list[float], reasons_by_level: dict,
             bucket: dict, model_note: str, start: date = date(2026, 11, 15)) -> dict:
    days = []
    for i, base in enumerate(base_risk):
        d = start + timedelta(days=i)
        risk = r2(clamp(base + rng.uniform(-0.03, 0.03), 0.02, 0.98))
        lvl = level_of(risk)
        pool = reasons_by_level[lvl]
        reasons = [pool[(i + k) % len(pool)] for k in range(2 if i % 2 else 3)]
        days.append({"date": d.isoformat(), "risk": risk, "level": lvl, "reasons": reasons})
    best = min(days, key=lambda x: (x["risk"], x["date"]))
    best["reasons"] = [f"Lowest dry-spell risk of the next 14 days for {crop_label}."] + best["reasons"][:2]
    return {"crop": crop, "days": days, "bestDate": best["date"], "bucket": bucket, "modelNote": model_note}


# ---------------------------------------------------------------------------
# Field definitions

ROTATION_ARROW = " → "


def crop_history(seq_by_year: dict[int, str]) -> list[dict]:
    return [{"year": y, "crop": c} for y, c in sorted(seq_by_year.items())]


def field_union_corn() -> dict:
    rng = random.Random("union-corn")
    hist = {2015: "corn", 2016: "soybean", 2017: "corn", 2018: "soybean", 2019: "corn", 2020: "soybean",
            2021: "soybean", 2022: "corn", 2023: "soybean", 2024: "corn", 2025: "soybean"}
    findings = [
        finding_bare_months(
            rng,
            ["bare", "bare", "bare", "bare", "partial", "crop", "crop", "crop", "crop", "partial", "bare", "bare"],
            "Your field is bare November to April. Bare soil washes away in winter storms.",
            0.78, [S["modis"], S["hls"], S["cdl"]]),
        finding_risky_seasons(
            rng, "Dry spells in June and July are twice as common since 2010.",
            early=[5, 5, 10, 10, 20, 20, 15, 20, 20, 25, 10, 5],
            recent=[6, 6, 12, 19, 31, 44, 38, 25, 31, 31, 12, 6],
            heat=[0, 0, 0, 0, 6, 31, 50, 38, 6, 0, 0, 0],
            level="high", sources=[S["imerg"], S["smap"], S["power"]]),
        finding_water_trend(
            rng, "Summer rain is falling by about {per_decade} inches per decade, and topsoil dries out faster.",
            base=13.4, slope=-0.07, noise=0.9, unit="in", metric="June–August rainfall",
            sources=[S["imerg"], S["smap"], S["grace"]]),
        finding_erosion(
            "Erosion risk is high: sloping clay soil sits bare through the stormiest months.", "high",
            [{"label": "Slope", "value": "6% average"},
             {"label": "Soil", "value": "Badin–Tarrus channery silty clay loam, erodible (K 0.32)"},
             {"label": "Heavy-rain days", "value": "9 per year over 1 inch"},
             {"label": "Bare months", "value": "6"}],
            [S["srtm"], S["ssurgo"], S["imerg"]]),
        finding_frost(
            "Frost-free from about April 6 to October 29, roughly 206 days.", "low",
            {"median": "04-06", "early": "03-20", "late": "04-22"},
            {"median": "10-29", "early": "10-13", "late": "11-14"},
            206, [S["power"]]),
    ]
    strategies = [
        {
            "id": "corn-soy",
            "name": "Corn → Soybean",
            "sequence": ["corn", "soybean"],
            "isCurrent": True,
            "summary": "Your current rotation. Good prices, but the field is bare half the year.",
            "scores": {"water": 52, "soil": 38, "erosion": 34, "nitrogen": 46, "pests": 55, "climateFit": 50, "market": 80},
            "why": "This is what the Cropland Data Layer shows on your field for 10 of the last 11 years. We score it as the baseline to compare against.",
            "evidence": [
                {"text": "Corn or soybean every summer in 10 of 11 years (2015–2025).", "source": with_years("cdl", "2015–2025")},
                {"text": "Satellite greenness shows bare soil for 6 months a year, November to April.", "source": S["modis"]},
                {"text": "Union County corn averaged 128 bu/acre and soybeans 37 bu/acre over 2016–2025.", "source": S["nass"]},
            ],
            "benefits": ["Simple to manage with equipment you already have.", "Strong, easy markets for both crops.",
                         "Soybean adds some nitrogen for the next corn crop."],
            "gaps": ["We can't see tillage from space, so erosion may be lower if you already no-till.",
                     "Field-level yields are unknown; we use county averages."],
            "checkLocally": ["Ask your extension agent whether your soil test shows falling organic matter.",
                             "Check gullies or rills after winter storms on the steepest part of the field."],
        },
        {
            "id": "corn-wheat-dcsoy-clover",
            "name": "Corn → Wheat / double-crop soybean + crimson clover",
            "sequence": ["corn", "wheat", "soybean", "crimson clover"],
            "isCurrent": False,
            "summary": "Keeps the soil covered almost all year and adds free nitrogen for corn.",
            "scores": {"water": 61, "soil": 74, "erosion": 82, "nitrogen": 72, "pests": 76, "climateFit": 67, "market": 70},
            "why": "Your field is bare all winter and June dry spells are getting more common. Wheat covers the soil through winter, and crimson clover after soybean adds nitrogen for next year's corn.",
            "evidence": [
                {"text": "Bare months drop from 6 to about 1 when wheat and clover fill the winter.", "source": S["modis"]},
                {"text": "June–July dry spells rose from 18% to 41% of years since 2010; wheat is harvested before the worst of them.", "source": S["imerg"]},
                {"text": "Crimson clover can supply 50–100 lb N/acre to the next corn crop.", "source": S["nrcs_cover"]},
            ],
            "benefits": ["Three crops in two years: more income per acre.", "Much less winter erosion.",
                         "Lower nitrogen fertilizer bill for corn.", "Breaks the corn–soybean pest cycle."],
            "gaps": ["Double-crop soybean yield depends on rain in July; we can't forecast that far ahead.",
                     "We don't know your wheat harvest equipment or grain storage."],
            "checkLocally": ["A cover crop can delay corn planting in a wet spring. Ask your extension agent about termination timing.",
                             "Confirm a local elevator buys soft red winter wheat at harvest."],
        },
        {
            "id": "corn-soy-rye",
            "name": "Corn → Soybean + cereal rye cover",
            "sequence": ["corn", "cereal rye", "soybean", "cereal rye"],
            "isCurrent": False,
            "summary": "Your rotation, plus a winter rye cover that holds the soil.",
            "scores": {"water": 63, "soil": 64, "erosion": 78, "nitrogen": 48, "pests": 60, "climateFit": 60, "market": 78},
            "why": "The smallest change from what you do now. Rye planted after harvest covers the soil from November to April, when your field is bare today.",
            "evidence": [
                {"text": "Rye residue can cut soil water loss in early summer, when topsoil moisture has been falling since 2015.", "source": S["smap"]},
                {"text": "9 heavy-rain days a year fall mostly in winter and early spring on bare soil today.", "source": S["imerg"]},
                {"text": "Field slope averages 6% on an erodible silty clay loam.", "source": S["ssurgo"]},
            ],
            "benefits": ["Keeps your two cash crops and markets.", "Large drop in winter erosion.",
                         "Rye mulch helps the soybean crop through June dry spells."],
            "gaps": ["Rye adds little nitrogen; it can tie some up before corn.", "Seed and planting cost each fall."],
            "checkLocally": ["Plant soybean into rye (planting green) only if you have a no-till drill.",
                             "Ask about terminating rye at least two weeks before corn planting."],
        },
        {
            "id": "sorghum-soy-clover",
            "name": "Grain sorghum → Soybean + crimson clover",
            "sequence": ["grain sorghum", "soybean", "crimson clover"],
            "isCurrent": False,
            "summary": "The most drought-tolerant option, if you have a sorghum buyer.",
            "scores": {"water": 81, "soil": 58, "erosion": 63, "nitrogen": 64, "pests": 70, "climateFit": 83, "market": 50},
            "why": "Summer heat waves and dry spells are rising on your field. Sorghum needs about a third less water than corn and handles July heat better.",
            "evidence": [
                {"text": "July heat-wave days occurred in 50% of years since 2010.", "source": S["power"]},
                {"text": "Root-zone soil moisture in July has been below normal in 6 of the last 10 years.", "source": S["smap"]},
                {"text": "Regional sorghum prices run below corn and buyers are few.", "source": S["ams"]},
            ],
            "benefits": ["Best fit for hotter, drier summers.", "Lower water and nitrogen needs than corn."],
            "gaps": ["Few local sorghum yield records; confidence in income is low.", "Market access near Union County is uncertain."],
            "checkLocally": ["Find a buyer or feed use before planting sorghum.", "Ask about sugarcane aphid pressure in your area."],
        },
    ]
    rng_p = random.Random("union-corn-plant")
    plant = planting(
        rng_p, "wheat", "wheat",
        [0.42, 0.38, 0.31, 0.26, 0.22, 0.29, 0.36, 0.45, 0.52, 0.58, 0.63, 0.55, 0.48, 0.44],
        {
            "low": ["Steady rain forecast within 3 days of sowing.", "Soil moisture near normal for mid-November.",
                    "No long dry spell in the 16-day forecast."],
            "medium": ["Topsoil is drier than usual for November.", "Only light rain in the forecast.",
                       "Past seasons like this one had a 1-in-3 chance of a damaging dry spell."],
            "high": ["A 10-day dry stretch is likely right after sowing.", "Root-zone water is below the planting line.",
                     "Warm, windy days will dry the seedbed."],
        },
        {"currentPct": 58, "plantLinePct": 50, "forecastMm": 21, "capacityMm": 152},
        "Checked against 2021–2025 seasons it never saw in training: it beat a simple past-seasons baseline (Brier skill score 0.18).",
    )
    saved = [
        {"question": "Why is clover ranked first?",
         "answer": "With balanced priorities, the wheat and crimson clover rotation scores best because your field is bare six months a year and sits on an erodible slope. Wheat and clover cover the soil through winter, and clover can add nitrogen for next year's corn. It scores a little lower on market than your current rotation. Your extension agent can check if it fits your equipment.",
         "sources": [S["modis"], S["ssurgo"], S["nrcs_cover"]]},
        {"question": "What is NDVI?",
         "answer": "NDVI is a greenness score from satellites. Healthy, leafy plants reflect a lot of near-infrared light, so they score high (around 0.7–0.9). Bare soil scores low (around 0.2). We use NDVI from NASA's MODIS satellite to see which months your field is covered and which months it is bare.",
         "sources": [S["modis"]]},
        {"question": "What if I can't irrigate?",
         "answer": "All the options here assume no irrigation. Without it, the rotations that avoid July stress do best: wheat is harvested before summer dry spells, and sorghum handles heat better than corn. Turning off \"Irrigation available\" in the limits panel already reflects this. Dry spells in June and July have become more common since 2010, so the timing matters.",
         "sources": [S["imerg"], S["power"]]},
        {"question": "When should I sow wheat?",
         "answer": f"The model's best day in the next two weeks is {date.fromisoformat(plant['bestDate']).strftime('%A, %b %d').replace(' 0', ' ')}. Soil is at {plant['bucket']['currentPct']}% of what wheat needs, and about {plant['bucket']['forecastMm']} mm of rain is forecast. Later dates carry a higher chance of a dry spell right after sowing. Check soil conditions in the field before you go.",
         "sources": [S["openmeteo"], S["smap"]]},
    ]
    return {
        "_meta": META,
        "id": "union-corn", "name": "Union County corn field", "county": "Union County, NC",
        "lat": 34.98, "lon": -80.47, "acres": 62,
        "cropHistory": crop_history(hist),
        "rotation": {"label": "Corn → Soybean", "sequence": ["corn", "soybean"]},
        "findings": findings, "strategies": strategies, "planting": plant, "savedAnswers": saved,
    }


def field_rowan_soy() -> dict:
    rng = random.Random("rowan-soy")
    seq = ["soybean", "corn", "wheat/soybean"]
    hist = {2015 + i: seq[i % 3] for i in range(11)}
    findings = [
        finding_bare_months(
            rng,
            ["partial", "partial", "partial", "crop", "crop", "crop", "crop", "crop", "crop", "partial", "bare", "bare"],
            "Your field is bare in November and December after corn and soybean harvest.",
            0.81, [S["modis"], S["hls"], S["cdl"]]),
        finding_risky_seasons(
            rng, "Dry spells now hit in late spring too: May and June are the riskiest months.",
            early=[5, 5, 10, 10, 15, 20, 20, 15, 20, 20, 10, 5],
            recent=[6, 6, 12, 25, 38, 38, 31, 19, 25, 25, 12, 6],
            heat=[0, 0, 0, 0, 6, 25, 44, 31, 6, 0, 0, 0],
            level="medium", sources=[S["imerg"], S["smap"], S["power"]]),
        finding_water_trend(
            rng, "Root-zone soil moisture in summer is drifting down, about {per_decade} percentage points per decade.",
            base=29.0, slope=-0.11, noise=1.2, unit="% water by volume", metric="June–August root-zone soil moisture",
            sources=[S["smap"], S["grace"]], digits=1),
        finding_erosion(
            "Erosion risk is medium: gentle slopes, but soil is bare after fall harvest.", "medium",
            [{"label": "Slope", "value": "3% average"},
             {"label": "Soil", "value": "Cecil sandy clay loam, moderately erodible (K 0.24)"},
             {"label": "Heavy-rain days", "value": "8 per year over 1 inch"},
             {"label": "Bare months", "value": "2"}],
            [S["srtm"], S["ssurgo"], S["imerg"]]),
        finding_frost(
            "Frost-free from about April 10 to October 25, roughly 198 days.", "medium",
            {"median": "04-10", "early": "03-24", "late": "04-27"},
            {"median": "10-25", "early": "10-09", "late": "11-10"},
            198, [S["power"]]),
    ]
    strategies = [
        {
            "id": "soy-corn-wheatdc",
            "name": "Soybean → Corn → Wheat / double-crop soybean",
            "sequence": ["soybean", "corn", "wheat", "soybean"],
            "isCurrent": True,
            "summary": "Your current three-year rotation. Already strong on cover and pest breaks.",
            "scores": {"water": 60, "soil": 58, "erosion": 64, "nitrogen": 55, "pests": 72, "climateFit": 62, "market": 76},
            "why": "The Cropland Data Layer shows this three-year cycle on your field every year from 2015 to 2025. It is the baseline to compare against.",
            "evidence": [
                {"text": "The same three-year cycle shows up all 11 years (2015–2025).", "source": with_years("cdl", "2015–2025")},
                {"text": "Bare soil only about 2 months a year, mostly after fall harvest.", "source": S["modis"]},
                {"text": "Rowan County soybeans averaged 38 bu/acre over 2016–2025.", "source": S["nass"]},
            ],
            "benefits": ["Three crops in three years break pest and disease cycles.",
                         "Wheat covers the soil over one winter in three."],
            "gaps": ["Double-crop soybean yields vary a lot with July rain.",
                     "We can't see tillage from space."],
            "checkLocally": ["Ask if your soil test organic matter is holding steady.",
                             "Check how often double-crop soybean was planted late in recent years."],
        },
        {
            "id": "soy-corn-wheatdc-rye",
            "name": "Soybean → Corn → Wheat / double-crop soybean + cereal rye",
            "sequence": ["soybean", "cereal rye", "corn", "wheat", "soybean"],
            "isCurrent": False,
            "summary": "Your rotation, plus rye after soybean so the soil is never bare in winter.",
            "scores": {"water": 66, "soil": 68, "erosion": 80, "nitrogen": 54, "pests": 74, "climateFit": 66, "market": 75},
            "why": "Your only bare winter comes after full-season soybean. A rye cover fills that gap and leaves mulch that holds soil water in May and June, when dry spells are rising.",
            "evidence": [
                {"text": "May–June dry spells rose from about 18% to 38% of years since 2010.", "source": S["imerg"]},
                {"text": "Summer root-zone soil moisture has drifted down since 2015.", "source": S["smap"]},
                {"text": "Cecil sandy clay loam holds about 5.6 inches of plant-available water in the root zone.", "source": S["ssurgo"]},
            ],
            "benefits": ["Small change to what you already do.", "Covers the soil every winter.",
                         "Mulch saves soil water for corn."],
            "gaps": ["Rye seed cost each fall.", "Rye can tie up nitrogen right before corn."],
            "checkLocally": ["Ask your extension agent about rye termination timing before corn.",
                             "Make sure your planter can handle heavy residue."],
        },
        {
            "id": "corn-soy-hay",
            "name": "Corn → Soybean → Orchardgrass–clover hay (3 years)",
            "sequence": ["corn", "soybean", "hay", "hay", "hay"],
            "isCurrent": False,
            "summary": "Best for building soil and feeding livestock, but less grain income.",
            "scores": {"water": 70, "soil": 88, "erosion": 90, "nitrogen": 70, "pests": 82, "climateFit": 64, "market": 55},
            "why": "Three years of perennial hay rebuild organic matter and keep the field covered all year. It fits best if you have cattle or a nearby hay buyer.",
            "evidence": [
                {"text": "Perennial cover would remove almost all bare months seen today.", "source": S["modis"]},
                {"text": "Rowan County has many cattle and dairy farms that buy hay.", "source": S["nass"]},
                {"text": "July heat waves in 44% of years since 2010 can slow cool-season hay regrowth.", "source": S["power"]},
            ],
            "benefits": ["Largest gain in soil organic matter.", "Near-zero erosion during hay years.",
                         "Clover in the hay adds nitrogen for the next corn."],
            "gaps": ["Hay prices vary a lot locally; AMS covers few hay sales here.", "Needs hay equipment and storage."],
            "checkLocally": ["Turn on \"Livestock on farm\" if you can feed the hay yourself.",
                             "Ask about orchardgrass summer slump in hot, dry years."],
        },
    ]
    rng_p = random.Random("rowan-soy-plant")
    plant = planting(
        rng_p, "wheat", "wheat",
        [0.35, 0.33, 0.37, 0.44, 0.50, 0.41, 0.30, 0.24, 0.21, 0.27, 0.34, 0.40, 0.47, 0.52],
        {
            "low": ["Rain expected within a few days of sowing.", "Soil moisture is close to normal.",
                    "Cool nights slow soil drying."],
            "medium": ["Seedbed is a bit dry.", "Forecast rain is light and patchy.",
                       "Similar past seasons had about a 40% chance of a dry spell."],
            "high": ["A dry week is forecast after sowing.", "Root-zone water is below the planting line."],
        },
        {"currentPct": 54, "plantLinePct": 50, "forecastMm": 16, "capacityMm": 142},
        "Checked against 2021–2025 seasons it never saw in training: it beat a simple past-seasons baseline (Brier skill score 0.15).",
    )
    best_txt = date.fromisoformat(plant["bestDate"]).strftime("%A, %b %d").replace(" 0", " ")
    saved = [
        {"question": "Why is rye ranked first?",
         "answer": "With balanced priorities, adding cereal rye scores best because it is a small change that covers your only bare winter, after soybean. Its mulch also holds soil water into May and June, when dry spells have become more common since 2010. Hay scores higher on soil but lower on income. Ask your extension agent about rye termination timing.",
         "sources": [S["modis"], S["imerg"], S["smap"]]},
        {"question": "What is soil moisture anomaly?",
         "answer": "It is how much wetter or drier the soil is than normal for that time of year. Zero means normal. A negative number means drier than usual. We get soil moisture from NASA's SMAP satellite, which measures the top few inches and estimates the root zone.",
         "sources": [S["smap"]]},
        {"question": "What if I have cattle?",
         "answer": "Turn on \"Livestock on farm\" and raise the forage priority. The hay rotation then moves up, because you can feed the hay instead of selling it. Hay keeps the soil covered all year and builds organic matter. Summer heat can slow orchardgrass, so ask your extension agent about adding a warm-season grass.",
         "sources": [S["power"], S["nass"]]},
        {"question": "When should I sow wheat?",
         "answer": f"The best day in the next two weeks is {best_txt}. Soil is at {plant['bucket']['currentPct']}% of what wheat needs, and about {plant['bucket']['forecastMm']} mm of rain is forecast. Days near the end of the window have a higher dry-spell risk. Check the seedbed before you sow.",
         "sources": [S["openmeteo"], S["smap"]]},
    ]
    return {
        "_meta": META,
        "id": "rowan-soy", "name": "Rowan County soybean field", "county": "Rowan County, NC",
        "lat": 35.65, "lon": -80.72, "acres": 85,
        "cropHistory": crop_history(hist),
        "rotation": {"label": "Soybean → Corn → Wheat / double-crop soybean", "sequence": ["soybean", "corn", "wheat", "soybean"]},
        "findings": findings, "strategies": strategies, "planting": plant, "savedAnswers": saved,
    }


def field_iredell_wheat() -> dict:
    rng = random.Random("iredell-wheat")
    seq = ["wheat/soybean", "corn"]
    hist = {2015: "hay", 2016: "hay"}
    hist.update({2017 + i: seq[i % 2] for i in range(9)})
    findings = [
        finding_bare_months(
            rng,
            ["partial", "partial", "crop", "crop", "crop", "crop", "crop", "crop", "partial", "bare", "bare", "partial"],
            "Your field is bare in October and November in corn years, between harvest and wheat.",
            0.80, [S["modis"], S["hls"], S["cdl"]]),
        finding_risky_seasons(
            rng, "Heat waves in July are now more common than dry spells on this field.",
            early=[5, 5, 5, 10, 15, 15, 15, 15, 15, 20, 10, 5],
            recent=[6, 6, 12, 12, 25, 31, 25, 19, 25, 25, 6, 6],
            heat=[0, 0, 0, 0, 6, 31, 56, 38, 12, 0, 0, 0],
            level="medium", sources=[S["imerg"], S["power"], S["ecostress"]]),
        finding_water_trend(
            rng, "Yearly rain is steady, but more of it now falls in big storms. Summer rain changed by only {per_decade} inches per decade.",
            base=12.8, slope=0.0, noise=1.0, unit="in", metric="June–August rainfall",
            sources=[S["imerg"], S["grace"], S["cocorahs"]]),
        finding_erosion(
            "Erosion risk is medium: rolling ground, but wheat covers most winters.", "medium",
            [{"label": "Slope", "value": "5% average"},
             {"label": "Soil", "value": "Lloyd clay loam, moderately erodible (K 0.28)"},
             {"label": "Heavy-rain days", "value": "10 per year over 1 inch (up from 7)"},
             {"label": "Bare months", "value": "2"}],
            [S["srtm"], S["ssurgo"], S["imerg"]]),
        finding_frost(
            "Late frosts are the risk here: the last spring frost can come as late as May 1.", "medium",
            {"median": "04-13", "early": "03-27", "late": "05-01"},
            {"median": "10-22", "early": "10-06", "late": "11-07"},
            192, [S["power"]]),
    ]
    strategies = [
        {
            "id": "wheatdc-corn",
            "name": "Wheat / double-crop soybean → Corn",
            "sequence": ["wheat", "soybean", "corn"],
            "isCurrent": True,
            "summary": "Your current two-year rotation. Good cover, but a bare gap each fall after corn.",
            "scores": {"water": 58, "soil": 60, "erosion": 66, "nitrogen": 52, "pests": 66, "climateFit": 58, "market": 74},
            "why": "The Cropland Data Layer shows this cycle on your field since 2017, after two years of hay. It is the baseline to compare against.",
            "evidence": [
                {"text": "Wheat/soybean and corn alternate every year from 2017 to 2025, after hay in 2015–2016.", "source": with_years("cdl", "2015–2025")},
                {"text": "Bare soil for about 2 months after corn harvest.", "source": S["modis"]},
                {"text": "Iredell County wheat averaged 68 bu/acre over 2016–2025.", "source": S["nass"]},
            ],
            "benefits": ["Three crops in two years.", "Wheat protects the soil most winters."],
            "gaps": ["We can't see when corn stalks are chopped or tilled.", "County yields may not match this field."],
            "checkLocally": ["Ask if late frosts have hurt wheat heading in recent springs.",
                             "Check the fall gap after corn harvest for washing on slopes."],
        },
        {
            "id": "wheatdc-corn-clover",
            "name": "Wheat / double-crop soybean → Corn + crimson clover",
            "sequence": ["wheat", "soybean", "crimson clover", "corn"],
            "isCurrent": False,
            "summary": "Adds clover before corn: covers the fall gap and cuts nitrogen costs.",
            "scores": {"water": 62, "soil": 72, "erosion": 80, "nitrogen": 78, "pests": 70, "climateFit": 62, "market": 72},
            "why": "Clover sown after double-crop soybean covers the soil over the winter before corn and fixes nitrogen that the corn can use. Heavy-rain days are rising here, so winter cover matters more.",
            "evidence": [
                {"text": "Days with more than 1 inch of rain rose from about 7 to 10 a year since 2000.", "source": S["imerg"]},
                {"text": "Crimson clover can supply 50–100 lb N/acre to the next corn crop.", "source": S["nrcs_cover"]},
                {"text": "Lloyd clay loam on 5% slopes is moderately erodible.", "source": S["ssurgo"]},
            ],
            "benefits": ["Lower nitrogen fertilizer bill.", "No bare winter before corn.", "Feeds soil life and builds organic matter."],
            "gaps": ["Clover sown late after soybean may not establish well in a cold fall.", "Nitrogen credit varies by year."],
            "checkLocally": ["Ask about seeding clover early, by aerial or broadcast, into standing soybean.",
                             "A cover crop can delay corn planting in a wet spring. Ask about termination timing."],
        },
        {
            "id": "silage-triticale-soy",
            "name": "Corn silage → Triticale forage → Soybean",
            "sequence": ["corn silage", "triticale", "soybean"],
            "isCurrent": False,
            "summary": "A forage rotation for dairy or beef farms. Keeps the soil covered and feeds cows.",
            "scores": {"water": 60, "soil": 62, "erosion": 76, "nitrogen": 50, "pests": 70, "climateFit": 64, "market": 66},
            "why": "Iredell County has more dairy farms than any other county in North Carolina. Winter triticale after silage gives a spring forage cut and covers the soil when it is most exposed.",
            "evidence": [
                {"text": "Iredell County leads North Carolina in milk cows.", "source": S["nass"]},
                {"text": "Triticale fills the October–March bare window seen in corn years.", "source": S["modis"]},
                {"text": "July heat waves hit 56% of years since 2010; early silage harvest avoids some of it.", "source": S["power"]},
            ],
            "benefits": ["Two forage harvests a year.", "Good winter cover.", "Fits manure from a dairy."],
            "gaps": ["Silage removes most residue, so soil building is slower.", "Forage prices are not well covered by AMS here."],
            "checkLocally": ["Turn on \"Livestock on farm\" if you can feed the forage.",
                             "Ask about manure rates to replace nutrients removed by silage."],
        },
        {
            "id": "wheatdc-sorghum-rye",
            "name": "Wheat / double-crop soybean → Grain sorghum + cereal rye",
            "sequence": ["wheat", "soybean", "grain sorghum", "cereal rye"],
            "isCurrent": False,
            "summary": "Swaps corn for heat-hardy sorghum, with rye to cover the fall gap.",
            "scores": {"water": 78, "soil": 62, "erosion": 74, "nitrogen": 50, "pests": 74, "climateFit": 80, "market": 48},
            "why": "July heat waves are now common on this field. Sorghum handles heat and dry spells better than corn, and rye after sorghum covers the soil over winter.",
            "evidence": [
                {"text": "Hot spots in July land surface temperature show up on south-facing slopes.", "source": S["ecostress"]},
                {"text": "July heat waves hit 56% of years since 2010.", "source": S["power"]},
                {"text": "Few sorghum buyers in the region.", "source": S["ams"]},
            ],
            "benefits": ["Best fit for hotter summers.", "Lower water need than corn."],
            "gaps": ["Little local yield data for sorghum.", "Market access is uncertain."],
            "checkLocally": ["Find a sorghum buyer or feed use first.", "Ask about sugarcane aphid scouting."],
        },
    ]
    rng_p = random.Random("iredell-wheat-plant")
    plant = planting(
        rng_p, "cereal rye", "cereal rye",
        [0.30, 0.27, 0.24, 0.19, 0.23, 0.32, 0.40, 0.46, 0.39, 0.33, 0.36, 0.43, 0.49, 0.55],
        {
            "low": ["Rain is forecast within 2 days.", "Soil moisture is near normal.", "Rye germinates well in cool soil."],
            "medium": ["Topsoil is drying.", "Little rain in the forecast.", "Colder nights slow rye emergence."],
            "high": ["A dry stretch is forecast after sowing.", "Soil water is below the planting line."],
        },
        {"currentPct": 64, "plantLinePct": 45, "forecastMm": 24, "capacityMm": 165},
        "Checked against 2021–2025 seasons it never saw in training: it beat a simple past-seasons baseline (Brier skill score 0.12). Cover-crop sowing uses the same dry-spell model as wheat.",
    )
    best_txt = date.fromisoformat(plant["bestDate"]).strftime("%A, %b %d").replace(" 0", " ")
    saved = [
        {"question": "Why is clover ranked first?",
         "answer": "With balanced priorities, adding crimson clover before corn scores best. It covers the bare fall and winter gap after soybean, and heavy-rain days have risen on your field since 2000. Clover can also supply part of the corn's nitrogen. It depends on getting the clover seeded early enough, so ask your extension agent about timing.",
         "sources": [S["imerg"], S["nrcs_cover"], S["modis"]]},
        {"question": "What is frost risk?",
         "answer": "Frost risk is the chance that the air drops to 32 °F or below on a given day. We use 25 years of NASA POWER temperatures to find the usual last spring frost and first fall frost. On your field the last spring frost is usually around April 13, but in a late year it can be May 1.",
         "sources": [S["power"]]},
        {"question": "What if I run a dairy?",
         "answer": "Turn on \"Livestock on farm\" and raise the forage priority. The silage and triticale rotation then moves up, because it gives two forage cuts a year and covers the soil in winter. Silage removes most residue, so manure helps replace what is taken off. Your extension agent can help with manure rates.",
         "sources": [S["nass"], S["modis"]]},
        {"question": "When should I sow cereal rye?",
         "answer": f"The best day in the next two weeks is {best_txt}. Soil is at {plant['bucket']['currentPct']}% of what rye needs, and about {plant['bucket']['forecastMm']} mm of rain is forecast. Rye is forgiving, but later in November it emerges more slowly in cold soil.",
         "sources": [S["openmeteo"], S["smap"]]},
    ]
    return {
        "_meta": META,
        "id": "iredell-wheat", "name": "Iredell County wheat field", "county": "Iredell County, NC",
        "lat": 35.95, "lon": -80.77, "acres": 48,
        "cropHistory": crop_history(hist),
        "rotation": {"label": "Wheat / double-crop soybean → Corn", "sequence": ["wheat", "soybean", "corn"]},
        "findings": findings, "strategies": strategies, "planting": plant, "savedAnswers": saved,
    }


def field_choluteca() -> dict:
    rng = random.Random("choluteca")
    hist = {y: "maize" for y in range(2015, 2026)}
    periods = ("2001–2010", "2011–2025")
    gaez = S["gaez"]
    findings = [
        finding_bare_months(
            rng,
            ["bare", "bare", "bare", "bare", "partial", "crop", "crop", "partial", "crop", "crop", "partial", "bare"],
            "The plot is bare from December to April, through the whole dry season.",
            0.72, [S["modis"]]),
        finding_risky_seasons(
            rng, "The midsummer drought (canícula) in July and August is getting longer.",
            early=[90, 95, 95, 80, 30, 15, 40, 45, 15, 10, 40, 85],
            recent=[92, 96, 96, 84, 40, 20, 60, 64, 20, 16, 48, 88],
            heat=[8, 16, 40, 60, 48, 12, 20, 24, 8, 4, 4, 4],
            level="high", sources=[S["imerg"], S["power"]], periods=periods),
        finding_water_trend(
            rng, "Rainy-season rain has fallen by about {per_decade} mm per decade since 2000.",
            base=1480, slope=-4.2, noise=140, unit="mm", metric="May–October rainfall",
            sources=[S["imerg"], S["grace"]], digits=0),
        finding_erosion(
            "Erosion risk is high: steep hillside soil is bare when the first heavy rains arrive in May.", "high",
            [{"label": "Slope", "value": "14% average"},
             {"label": "Soil", "value": "Shallow, stony soil (regional estimate)"},
             {"label": "Heavy-rain days", "value": "12 per year over 50 mm"},
             {"label": "Bare months", "value": "5"}],
            [S["srtm"], gaez, S["imerg"]], confidence="low"),
        finding_frost(
            "No frost risk here. Heat is the risk: March and April are the hottest months.", "low",
            None, None, 365, [S["power"]], confidence="high",
            note="Frost has not occurred at this site in 25 years of NASA POWER data."),
    ]
    strategies = [
        {
            "id": "maize-alone",
            "name": "Maize alone",
            "sequence": ["maize"],
            "isCurrent": True,
            "summary": "The usual practice. The plot is bare and exposed through the dry season.",
            "scores": {"water": 40, "soil": 30, "erosion": 28, "nitrogen": 25, "pests": 35, "climateFit": 42, "market": 70},
            "why": "Maize is the main crop for small farms around Choluteca. There is no field-level crop map here, so we assume maize every year.",
            "evidence": [
                {"text": "Satellite greenness shows bare soil about 5 months a year.", "source": S["modis"]},
                {"text": "The July–August dry spell came in about 62% of years since 2011.", "source": S["imerg"]},
                {"text": "Maize suitability is only moderate under rain-fed conditions.", "source": gaez},
            ],
            "benefits": ["Food for the household and a known market.", "No new seed or skills needed."],
            "gaps": ["No field-level crop history outside the US.", "Rain data is coarse (about 10 km)."],
            "checkLocally": ["Ask local extension staff (for example, DICTA) about drought-tolerant maize varieties."],
        },
        {
            "id": "maize-mucuna",
            "name": "Maize + velvet bean (mucuna) cover crop",
            "sequence": ["maize", "velvet bean"],
            "isCurrent": False,
            "summary": "A cover crop sown into maize that shades the soil and adds nitrogen.",
            "scores": {"water": 58, "soil": 74, "erosion": 72, "nitrogen": 80, "pests": 55, "climateFit": 60, "market": 62},
            "why": "The plot is steep and bare when the first May storms come. Velvet bean grows on into the dry season, leaves a thick mulch, and fixes nitrogen for next year's maize.",
            "evidence": [
                {"text": "Bare soil drops from about 5 months to 2 with a velvet bean mulch.", "source": S["modis"]},
                {"text": "12 days a year with more than 50 mm of rain, mostly in May–June and September–October.", "source": S["imerg"]},
                {"text": "Slope averages 14% on this hillside.", "source": S["srtm"]},
            ],
            "benefits": ["Less erosion on steep ground.", "Free nitrogen for maize.", "Mulch keeps soil moist during the canícula."],
            "gaps": ["Velvet bean seed is not sold everywhere.", "Its seed is not eaten without careful processing."],
            "checkLocally": ["Ask local farmers' groups where to get velvet bean seed.",
                             "Velvet bean can climb and smother maize if sown too early."],
        },
        {
            "id": "sorghum",
            "name": "Sorghum (maicillo)",
            "sequence": ["sorghum"],
            "isCurrent": False,
            "summary": "The most drought-hardy grain for the dry south of Honduras.",
            "scores": {"water": 80, "soil": 45, "erosion": 45, "nitrogen": 30, "pests": 50, "climateFit": 82, "market": 55},
            "why": "The canícula is getting longer and rainy-season rain is falling. Sorghum survives dry spells that kill maize.",
            "evidence": [
                {"text": "Rainy-season rain has fallen since 2000.", "source": S["imerg"]},
                {"text": "Sorghum is rated more suitable than maize here under rain-fed farming.", "source": gaez},
                {"text": "March–April heat waves now come in most years.", "source": S["power"]},
            ],
            "benefits": ["Best fit for drier years.", "Can be eaten or fed to animals."],
            "gaps": ["Less valued as food than maize in some households.", "Coarse estimate: no field data."],
            "checkLocally": ["Ask about local sorghum varieties and bird damage."],
        },
    ]
    rng_p = random.Random("choluteca-plant")
    plant = planting(
        rng_p, "sorghum", "sorghum",
        [0.62, 0.66, 0.58, 0.55, 0.61, 0.70, 0.74, 0.77, 0.72, 0.80, 0.83, 0.85, 0.88, 0.86],
        {
            "low": ["Rain is still falling this week."],
            "medium": ["The rainy season is ending.", "Some rain forecast, but less each week.",
                       "Soil still holds some water from October."],
            "high": ["The dry season is starting: little rain until May.", "Soil water will run out before the crop matures.",
                     "Very few past years had rain after mid-November."],
        },
        {"currentPct": 46, "plantLinePct": 50, "forecastMm": 9, "capacityMm": 95},
        "Coarser estimate for Honduras: the model was trained on Charlotte fields and checked on this region as a held-out test. Mid-November is the end of the postrera season, so most days are risky.",
    )
    saved = [
        {"question": "Why is velvet bean ranked first?",
         "answer": "With balanced priorities, maize with velvet bean scores best because the plot is steep and bare when May storms arrive. Velvet bean leaves a thick mulch, reduces erosion and adds nitrogen for the next maize crop. This is a coarser estimate: there is no field-level crop map here. Local farmers' groups can say where to find seed.",
         "sources": [S["modis"], S["srtm"], S["imerg"]]},
        {"question": "What is the canícula?",
         "answer": "The canícula is a dry spell in the middle of the rainy season, usually in July and August. In southern Honduras it can last two to four weeks. NASA rainfall data shows it has come in more years since 2011, which is hard on maize when it is flowering.",
         "sources": [S["imerg"]]},
        {"question": "Should I plant sorghum now?",
         "answer": "Mid-November is late. The dry season is starting and the model rates most of the next two weeks as high risk. Soil holds less water than sorghum needs to finish. This is a coarse estimate, so check with local farmers and extension staff before planting.",
         "sources": [S["openmeteo"], S["smap"]]},
    ]
    return {
        "_meta": {**META, "coarse": True,
                  "cropHistoryNote": "Assumed maize every year: the USDA Cropland Data Layer does not cover Honduras."},
        "id": "choluteca", "name": "Choluteca maize farm", "county": "Choluteca, Honduras",
        "lat": 13.30, "lon": -87.19, "acres": 5,
        "cropHistory": crop_history(hist),
        "rotation": {"label": "Maize every year", "sequence": ["maize"]},
        "findings": findings, "strategies": strategies, "planting": plant, "savedAnswers": saved,
    }


# ---------------------------------------------------------------------------
# Glossary

GLOSSARY = {
    "evapotranspiration": {"term": "Evapotranspiration (ET)",
                           "plain": "The water that leaves a field as vapour: some evaporates from the soil, and plants breathe out the rest through their leaves. High ET on a hot day means the crop is using a lot of water."},
    "ndvi": {"term": "NDVI (greenness)",
             "plain": "A satellite score for how green and leafy a place is, from about 0 to 1. Bare soil is near 0.2; a healthy crop is 0.7 or more. We use it to see which months your field is bare."},
    "soil-moisture-anomaly": {"term": "Soil moisture anomaly",
                              "plain": "How much wetter or drier the soil is than normal for that time of year. Zero is normal; a negative number means drier than usual."},
    "frost-risk": {"term": "Frost risk",
                   "plain": "The chance that the air drops to freezing (32 °F, 0 °C) on a given day. The last spring frost and first fall frost set the safe growing season."},
    "water-balance": {"term": "Water balance",
                      "plain": "Rain coming in minus water going out through plants, evaporation and runoff. When more leaves than arrives, the soil dries out."},
    "cover-crop": {"term": "Cover crop",
                   "plain": "A crop grown mainly to protect and feed the soil, not to sell, such as cereal rye or crimson clover planted after harvest. It holds soil in place during winter storms."},
    "nitrogen-fixing": {"term": "Nitrogen fixing",
                        "plain": "Legumes like soybean, clover and velvet bean host bacteria in their roots that pull nitrogen from the air. That nitrogen feeds the next crop, so you can buy less fertilizer."},
    "root-zone": {"term": "Root zone",
                  "plain": "The layer of soil where a crop's roots take up water, roughly the top 3 feet (1 m). How much water it can hold depends on the soil type."},
    "dry-spell": {"term": "Dry spell",
                  "plain": "Here, 10 or more days in a row with less than 1 mm (0.04 inch) of rain a day. A dry spell soon after planting can stop seeds from coming up."},
    "rotation": {"term": "Crop rotation",
                 "plain": "Growing different crops on the same field in a planned order over the years, such as corn one year and soybean the next. Rotating breaks pest cycles and can build the soil."},
    "erosion-risk": {"term": "Erosion risk",
                     "plain": "How likely heavy rain is to wash topsoil off a field. It is higher on steep slopes, on easily eroded soils, and when the ground is bare. Crops and cover crops hold the soil in place."},
}


# ---------------------------------------------------------------------------
# Maps: small grid over Mecklenburg, Union, Cabarrus, Rowan, Iredell and Stanly counties.

LAT_MIN, LAT_MAX = 34.85, 35.95
LON_MIN, LON_MAX = -81.05, -80.05
STEP = 0.1
MAP_YEARS = list(range(2015, 2026))


def grid_points() -> list[tuple[float, float]]:
    pts = []
    nlat = round((LAT_MAX - LAT_MIN) / STEP) + 1
    nlon = round((LON_MAX - LON_MIN) / STEP) + 1
    for i in range(nlat):
        for j in range(nlon):
            pts.append((round(LAT_MIN + i * STEP, 2), round(LON_MIN + j * STEP, 2)))
    return pts


def smooth_noise(lat: float, lon: float, seed: int) -> float:
    """Cheap deterministic smooth field in [-1, 1]."""
    return (math.sin(lat * 7.3 + seed) * math.cos(lon * 5.1 - seed * 0.7)
            + 0.5 * math.sin((lat + lon) * 11.0 + seed * 1.3)) / 1.5


def make_layer(layer: str, fn, legend: dict, unit: str, title: str, digits: int = 2) -> dict:
    rng = random.Random(layer)
    grid = []
    for lat, lon in grid_points():
        vals = [round(fn(lat, lon, y, rng), digits) for y in MAP_YEARS]
        grid.append({"lat": lat, "lon": lon, "values": vals})
    return {"_meta": META, "layer": layer, "title": title, "unit": unit, "years": MAP_YEARS,
            "grid": grid, "legend": legend}


def year_dryness(y: int) -> float:
    # Mock regional dry years (2019 flash drought, 2024 dry summer) plus a slow drying trend.
    bumps = {2016: 0.08, 2019: 0.18, 2022: 0.05, 2023: 0.06, 2024: 0.15}
    return 0.012 * (y - 2015) + bumps.get(y, 0.0)


def water_stress(lat, lon, y, rng):
    # Higher in the southeast (Union, Stanly: sandier, hotter), lower in the northwest.
    base = 0.45 + 0.25 * (LAT_MAX - lat) / (LAT_MAX - LAT_MIN) * 0.6 + 0.15 * (lon - LON_MIN) / (LON_MAX - LON_MIN)
    return clamp(base + 0.1 * smooth_noise(lat, lon, 1) + year_dryness(y) + rng.uniform(-0.03, 0.03), 0, 1)


def erosion(lat, lon, y, rng):
    # Static terrain/soil part (hillier northwest and Uwharrie edge in Stanly) plus heavy-rain year effect.
    terrain = 0.35 + 0.2 * smooth_noise(lat, lon, 4) + (0.15 if lon > -80.25 and lat < 35.45 else 0.0)
    storms = {2016: 0.05, 2018: 0.12, 2020: 0.09, 2024: 0.07}.get(y, 0.0)
    return clamp(terrain + storms + rng.uniform(-0.02, 0.02), 0, 1)


def frost(lat, lon, y, rng):
    # Frost-risk days after Apr 1: more in the north (Iredell, Rowan) and in low spots.
    base = 3 + 9 * (lat - LAT_MIN) / (LAT_MAX - LAT_MIN) + 2 * smooth_noise(lat, lon, 7)
    late_years = {2017: 3, 2020: 4, 2023: 2}.get(y, 0)
    return max(0.0, base + late_years + rng.uniform(-1, 1))


def bare_months(lat, lon, y, rng):
    # Months with NDVI below the bare threshold; urban Mecklenburg core gets low cropland coverage, so mid values.
    base = 3.2 + 1.8 * smooth_noise(lat, lon, 9) + (1.0 if lat < 35.2 else 0.0)
    trend = -0.08 * (y - 2015)  # cover-crop adoption slowly rising
    return clamp(round(base + trend + rng.uniform(-0.6, 0.6)), 0, 12)


# ---------------------------------------------------------------------------
# Scenarios: re-score strategies for warmer / drier summers.

# Per-strategy sensitivity (heat, drought): 1.0 = corn-like, low = sorghum-like.
SENSITIVITY = {
    "corn-soy": (1.0, 1.0), "corn-wheat-dcsoy-clover": (0.7, 0.8), "corn-soy-rye": (0.9, 0.8),
    "sorghum-soy-clover": (0.35, 0.4),
    "soy-corn-wheatdc": (0.8, 0.9), "soy-corn-wheatdc-rye": (0.75, 0.75), "corn-soy-hay": (0.85, 0.7),
    "wheatdc-corn": (0.85, 0.9), "wheatdc-corn-clover": (0.8, 0.8), "silage-triticale-soy": (0.7, 0.8),
    "wheatdc-sorghum-rye": (0.35, 0.45),
    "maize-alone": (1.0, 1.1), "maize-mucuna": (0.8, 0.8), "sorghum": (0.3, 0.35),
}


def scenario_scores(base: dict, sid: str, t: int, r: int) -> dict:
    heat, dry = SENSITIVITY.get(sid, (0.8, 0.8))
    d = abs(r) / 10  # 0, 1, 2
    out = dict(base)
    out["climateFit"] = base["climateFit"] - t * heat * 7 - d * dry * 6
    out["water"] = base["water"] - t * heat * 3 - d * dry * 7
    out["soil"] = base["soil"] - d * 1.5 - t * 0.5
    out["erosion"] = base["erosion"] - d * 1.0
    out["market"] = base["market"] - (t + d) * heat * 1.5
    # Drought-hardy options gain relative appeal a little in market fit (buyers, feed demand).
    if heat < 0.5:
        out["market"] += (t + d) * 1.0
    return {k: int(round(clamp(v))) for k, v in out.items()}


def scenario_key(t: int, r: int) -> str:
    return f"t+{t}_r{'+' if r >= 0 else '-'}{abs(r)}"


# ---------------------------------------------------------------------------


def write(relpath: str, obj) -> Path:
    path = DATA_DIR / relpath
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return path


def main() -> None:
    fields = [field_union_corn(), field_rowan_soy(), field_iredell_wheat(), field_choluteca()]
    written: list[Path] = []

    # Home lists only the three Charlotte-area demo fields; /honduras loads choluteca.json directly.
    index = [{"id": f["id"], "name": f["name"], "county": f["county"], "lat": f["lat"], "lon": f["lon"],
              "rotationLabel": f["rotation"]["label"]} for f in fields if f["id"] != "choluteca"]
    written.append(write("fields/index.json", index))
    for f in fields:
        written.append(write(f"fields/{f['id']}.json", f))

    # glossary.json and scenarios.json are plain records in the contract (Glossary, Scenarios), so they carry
    # no _meta key (a "_meta" entry would break Record<string, ...>). data/README.md marks them as mock.
    written.append(write("glossary.json", dict(GLOSSARY)))

    layers = [
        make_layer("water-stress", water_stress, {"low": "Low water stress", "high": "High water stress"},
                   "index 0–1", "Summer water stress (rain minus crop water use)"),
        make_layer("erosion", erosion, {"low": "Low erosion risk", "high": "High erosion risk"},
                   "index 0–1", "Erosion risk (slope, soil, heavy rain, bare soil)"),
        make_layer("frost", frost, {"low": "Few late-frost days", "high": "Many late-frost days"},
                   "days below 32 °F after April 1", "Frost-prone areas", digits=1),
        make_layer("bare-months", bare_months, {"low": "0 bare months", "high": "6+ bare months"},
                   "months", "Bare-soil months per year", digits=0),
    ]
    for layer in layers:
        written.append(write(f"maps/{layer['layer']}.json", layer))

    scenarios: dict = {}  # keys: t+<°C summer warming>_r<±% rainfall change>
    for t in (0, 1, 2):
        for r in (0, -10, -20):
            key = scenario_key(t, r)
            scenarios[key] = {
                f["id"]: {s["id"]: scenario_scores(s["scores"], s["id"], t, r) for s in f["strategies"]}
                for f in fields
            }
    written.append(write("scenarios.json", scenarios))

    # Validate: every file parses and has the expected shape basics.
    for p in written:
        obj = json.loads(p.read_text(encoding="utf-8"))
        rel = p.relative_to(REPO_ROOT)
        if p.name in ("glossary.json", "scenarios.json"):
            assert "_meta" not in obj, f"{rel}: record files must not carry _meta"
        elif isinstance(obj, dict):
            assert obj.get("_meta", {}).get("mock") is True, f"{rel}: missing _meta"
        print(f"ok  {rel}  ({p.stat().st_size:,} bytes)")
    for f in fields:
        assert len(f["findings"]) == 5, f["id"]
        assert {x["id"] for x in f["findings"]} == {"bare-months", "risky-seasons", "water-trend", "erosion", "frost"}
        assert 3 <= len(f["strategies"]) <= 4 and sum(s["isCurrent"] for s in f["strategies"]) == 1, f["id"]
        assert len(f["planting"]["days"]) == 14 and f["planting"]["days"][0]["date"] == "2026-11-15"
        assert 3 <= len(f["savedAnswers"]) <= 4
        for s in f["strategies"]:
            assert all(s[k] for k in ("why", "evidence", "benefits", "gaps", "checkLocally")), s["id"]
            assert all(0 <= v <= 100 for v in s["scores"].values()), s["id"]
        for a in f["savedAnswers"]:
            assert len(a["answer"].split()) <= 80, (f["id"], a["question"], len(a["answer"].split()))
    assert t == 2 and scenarios["t+0_r+0"]["union-corn"]["corn-soy"] == fields[0]["strategies"][0]["scores"]
    print(f"\nWrote {len(written)} mock files to {DATA_DIR.relative_to(REPO_ROOT)}/ (scenario keys: "
          f"{', '.join(k for k in scenarios if not k.startswith('_'))})")


if __name__ == "__main__":
    main()
