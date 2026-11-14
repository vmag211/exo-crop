"""Self-test for dataset, baseline and planting with synthetic data (standard library only).

Run:  python -m unittest pipeline.model.test_planting -v
"""

from __future__ import annotations

import math
import random
import unittest
from datetime import date, timedelta

from pipeline.config import Field
from pipeline.model import planting as P
from pipeline.model.baseline import AnalogBaseline, brier
from pipeline.model.dataset import (FEATURE_NAMES, align, build_samples, dry_spell_label,
                                    features, climatological_onset_doy)

FIELD = Field(id="rowan-soy", name="Test", county="Rowan County, NC", lat=35.65, lon=-80.72,
              region="charlotte")


def synthetic(start="2000-06-01", end="2025-12-31", seed=1):
    """Markov-chain daily rain with a seasonal wet-day chance, and a bucket soil moisture."""
    rng = random.Random(seed)
    d0, d1 = date.fromisoformat(start), date.fromisoformat(end)
    dates, rain, sm = [], [], []
    wet, w = False, 0.25
    d = d0
    while d <= d1:
        doy = d.timetuple().tm_yday
        p_wet = 0.30 + 0.12 * math.sin(2 * math.pi * (doy - 80) / 365)
        p_wet = p_wet + 0.25 if wet else p_wet - 0.1
        if d.year % 4 == 0 and 120 < doy < 200:  # every 4th year a dry early summer
            p_wet *= 0.3
        wet = rng.random() < p_wet
        r = rng.expovariate(1 / 9.0) if wet else rng.random() * 0.4
        w = min(0.45, max(0.08, w + 0.004 * r - 0.006))
        dates.append(d.isoformat()); rain.append(round(r, 2)); sm.append(round(w, 4))
        d += timedelta(days=1)
    src = {"dataset": "synthetic", "provider": "NASA", "url": "about:synthetic"}
    return ({"source": src, "field_id": FIELD.id, "dates": dates, "vars": {"precip_mm": rain},
             "units": {"precip_mm": "mm/day"}},
            {"source": src, "field_id": FIELD.id, "dates": dates, "vars": {"sm_rootzone": sm},
             "units": {"sm_rootzone": "m3/m3"}})


def openmeteo(start: date, rain: list[float]):
    return {"daily": {"time": [(start + timedelta(days=k)).isoformat() for k in range(len(rain))],
                      "precipitation_sum": rain,
                      "temperature_2m_max": [18.0] * len(rain),
                      "et0_fao_evapotranspiration": [2.0] * len(rain),
                      "vapour_pressure_deficit_max": [1.0] * len(rain)}}


class TestDataset(unittest.TestCase):
    def test_label(self):
        rain = [5.0] * 5 + [0.0] * 10 + [5.0] * 40
        self.assertEqual(dry_spell_label(rain, 0), 1)       # spell starts day 5
        self.assertEqual(dry_spell_label([5.0] * 60, 0), 0)
        late = [5.0] * 32 + [0.0] * 12 + [5.0] * 10           # starts day 32 > 30
        self.assertEqual(dry_spell_label(late, 0), 0)
        self.assertIsNone(dry_spell_label([0.0] * 20, 0))    # record too short

    def test_samples_and_features(self):
        r, s = synthetic(end="2010-12-31")
        fr = align(FIELD.id, FIELD.region, r, s)
        smp = build_samples(fr)
        self.assertGreater(len(smp), 100)
        self.assertTrue(all(x["triggered"] for x in smp))
        f = smp[0]["features"]
        self.assertEqual(set(f), set(FEATURE_NAMES))
        self.assertIsNone(f["tmax_max_14"])  # no met series given
        i = fr.index_of(date(2005, 5, 1))
        f2 = features(fr, i, climatological_onset_doy(fr))
        self.assertAlmostEqual(f2["rain_sum_0_7"], sum(fr.rain[i - 6:i + 1]), places=6)


class TestBaseline(unittest.TestCase):
    def test_baseline_skill_and_bounds(self):
        r, s = synthetic()
        fr = align(FIELD.id, FIELD.region, r, s)
        smp = build_samples(fr, triggers_only=False, with_features=False)
        train = [x for x in smp if x["year"] < 2021]
        test = [x for x in smp if x["year"] >= 2021 and x["triggered"]]
        b = AnalogBaseline().fit(train)
        p = [b.predict(x["doy"]).risk for x in test]
        self.assertTrue(all(0 <= v <= 1 for v in p))
        y = [x["label"] for x in test]
        clim = [b.overall_rate] * len(y)
        print(f"\n  baseline: n_test={len(y)} rate={sum(y)/len(y):.2f} "
              f"Brier={brier(y, p):.3f} vs constant {brier(y, clim):.3f}")
        res = b.predict(150)
        self.assertGreaterEqual(res.n_years, 10)
        self.assertIn("past", res.reason())

    def test_empty_window_falls_back(self):
        b = AnalogBaseline().fit([{"year": 2001, "doy": 100, "label": 1, "triggered": False}])
        res = b.predict(100)
        self.assertFalse(res.used_triggers)
        self.assertEqual(res.n_years, 1)


class TestPlanting(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rain, cls.sm = synthetic()

    def _check_contract(self, out, start):
        self.assertEqual(set(out), {"crop", "days", "bestDate", "bucket", "modelNote"})
        self.assertEqual(len(out["days"]), 14)
        self.assertEqual(out["days"][0]["date"], start.isoformat())
        for d in out["days"]:
            self.assertEqual(set(d), {"date", "risk", "level", "reasons"})
            self.assertTrue(0 <= d["risk"] <= 1)
            self.assertEqual(d["level"], P.level_for(d["risk"]))
            self.assertTrue(1 <= len(d["reasons"]) <= 3)
            self.assertTrue(all(isinstance(x, str) and x for x in d["reasons"]))
        self.assertIn(out["bestDate"], [d["date"] for d in out["days"]])
        self.assertEqual(out["bestDate"], min(out["days"], key=lambda d: (d["risk"], d["date"]))["date"])
        b = out["bucket"]
        self.assertEqual(set(b), {"currentPct", "plantLinePct", "forecastMm", "capacityMm"})
        self.assertTrue(0 <= b["currentPct"] <= 100 and 0 <= b["plantLinePct"] <= 100)
        self.assertIsInstance(out["modelNote"], str)

    def test_dry_vs_wet_forecast(self):
        start = date(2026, 11, 14)
        soil = {"aws0100wta": 18.5}  # SSURGO cm -> 185 mm
        dry = P.build_planting(FIELD, {"rain": self.rain, "sm": self.sm, "soil": soil},
                               openmeteo(start, [0.0] * 16), start_date=start, use_model=False)
        wet = P.build_planting(FIELD, {"rain": self.rain, "sm": self.sm, "soil": soil},
                               openmeteo(start, [6.0, 0, 12.0, 0, 0, 8.0, 0, 15.0, 0, 3.0, 0, 9.0, 0, 0, 7.0, 4.0]),
                               start_date=start, use_model=False)
        self._check_contract(dry, start)
        self._check_contract(wet, start)
        self.assertEqual(dry["crop"], "soybean")
        self.assertEqual(dry["bucket"]["capacityMm"], 185)
        self.assertEqual(dry["bucket"]["forecastMm"], 0.0)
        self.assertEqual(dry["days"][0]["level"], "high")
        self.assertIn("dry days in a row", dry["days"][0]["reasons"][0])
        mean = lambda o: sum(d["risk"] for d in o["days"]) / 14
        self.assertGreater(mean(dry), mean(wet))
        print(f"\n  dry forecast: {[d['risk'] for d in dry['days']]}\n  wet forecast: "
              f"{[d['risk'] for d in wet['days']]}\n  best wet {wet['bestDate']} bucket {wet['bucket']}"
              f"\n  note: {wet['modelNote']}")

    def test_no_forecast_and_in_record_date(self):
        start = date(2024, 4, 10)  # inside the observed record
        out = P.build_planting(FIELD, {"rain": self.rain, "sm": self.sm}, None,
                               start_date=start, use_model=False)
        self._check_contract(out, start)
        self.assertIn("No forecast", out["modelNote"])
        self.assertIn("assumed 150 mm", out["modelNote"])
        self.assertEqual(out["bucket"]["capacityMm"], 150)

    def test_merged_series_and_honduras_crop(self):
        r, s = self.rain, self.sm
        merged = {"source": r["source"], "field_id": "choluteca", "dates": r["dates"],
                  "vars": {"precip_mm": r["vars"]["precip_mm"], "GWETROOT": s["vars"]["sm_rootzone"]},
                  "units": {}}
        hn = Field(id="choluteca", name="T", county="Choluteca", lat=13.3, lon=-87.19, region="honduras")
        start = date(2026, 5, 20)
        out = P.build_planting(hn, merged, openmeteo(start, [2.0] * 16), start_date=start, use_model=False)
        self._check_contract(out, start)
        self.assertEqual(out["crop"], "maize")

    def test_openmeteo_timeseries_shape(self):
        # Shape written by pipeline/sources/openmeteo.py: TimeSeries with 7 past days + forecastStart.
        d0 = date(2026, 11, 7)
        dates = [(d0 + timedelta(days=k)).isoformat() for k in range(23)]
        fc = {"dates": dates, "forecastStart": "2026-11-14",
              "vars": {"precipitation_sum": [3.0] * 23, "et0_fao_evapotranspiration": [2.0] * 23,
                       "temperature_2m_max": [15.0] * 23,
                       "soil_moisture_root_0_to_81cm": [0.3] * 8 + [None] * 15},
              "units": {"precipitation_sum": "mm"}}
        out = P.build_planting(FIELD, {"rain": self.rain, "sm": self.sm}, fc, use_model=False)
        self._check_contract(out, date(2026, 11, 14))
        self.assertEqual(out["bucket"]["forecastMm"], 42.0)

    def test_levels(self):
        self.assertEqual(P.level_for(0.19), "low")
        self.assertEqual(P.level_for(0.20), "medium")
        self.assertEqual(P.level_for(0.35), "high")


if __name__ == "__main__":
    unittest.main()
