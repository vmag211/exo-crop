"""Analog baseline for planting risk. Standard library only.

For a sowing date, look at past years' sowing triggers within +/- 7 days of the same day of
year and report the share of those years in which a trigger was followed by a false start
(a dry spell of >= 10 days with < 1 mm/day starting within 30 days; see dataset.py).

Each year counts once (the fraction of its in-window triggers that failed), so a wet year
with many trigger days does not outvote a dry year with one. The estimate is shrunk toward
the point's all-season false-start rate with a small prior (PRIOR_YEARS) so a window with
only two analog years cannot report 0% or 100%. When no trigger falls in the window, the
baseline uses every day in the window (triggered or not) and says so.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Iterable

WINDOW_DAYS = 7       # +/- days of year around the target date (task default)
PRIOR_YEARS = 2.0     # pseudo-years of the overall rate mixed in (Laplace-style shrinkage)
MIN_YEARS = 3         # fewer analog years than this -> flagged low confidence


def _doy_distance(a: int, b: int) -> int:
    d = abs(a - b) % 365
    return min(d, 365 - d)


@dataclass
class BaselineResult:
    risk: float
    false_years: float     # years with a false start (fractional when a year is mixed)
    n_years: int
    n_triggers: int
    used_triggers: bool    # False when it fell back to all days in the window
    low_confidence: bool

    def reason(self) -> str:
        if self.n_years == 0:
            return "No similar past seasons on record; using the long-run average"
        k = round(self.false_years)
        what = "starts like this" if self.used_triggers else "years around this date"
        return f"In {k} of {self.n_years} past {what}, a 10-day dry spell followed"


class AnalogBaseline:
    """Fit on samples from dataset.build_samples(triggers_only=False) (or triggers only)."""

    def __init__(self, window_days: int = WINDOW_DAYS, prior_years: float = PRIOR_YEARS):
        self.window_days = window_days
        self.prior_years = prior_years
        self.samples: list[dict[str, Any]] = []
        self.overall_rate = 0.0

    def fit(self, samples: Iterable[dict[str, Any]], years: Iterable[int] | None = None) -> "AnalogBaseline":
        keep = set(years) if years is not None else None
        self.samples = [s for s in samples if s.get("label") is not None
                        and (keep is None or s["year"] in keep)]
        trig = [s for s in self.samples if s.get("triggered")] or self.samples
        self.overall_rate = (sum(s["label"] for s in trig) / len(trig)) if trig else 0.0
        return self

    def _by_year(self, doy: int, triggered_only: bool, exclude_year: int | None,
                 point_id: str | None):
        years: dict[int, list[int]] = {}
        for s in self.samples:
            if triggered_only and not s.get("triggered"):
                continue
            if exclude_year is not None and s["year"] == exclude_year:
                continue
            if point_id is not None and s.get("point_id") != point_id:
                continue
            if _doy_distance(s["doy"], doy) <= self.window_days:
                years.setdefault(s["year"], []).append(s["label"])
        return years

    def predict(self, doy: int, exclude_year: int | None = None,
                point_id: str | None = None) -> BaselineResult:
        """Risk for sowing on this day of year. exclude_year avoids leakage in evaluation."""
        years = self._by_year(doy, True, exclude_year, point_id)
        used_trig = bool(years)
        if not years:
            years = self._by_year(doy, False, exclude_year, point_id)
        n_trig = sum(len(v) for v in years.values())
        false_years = sum(sum(v) / len(v) for v in years.values())
        n = len(years)
        risk = (false_years + self.prior_years * self.overall_rate) / (n + self.prior_years) \
            if (n + self.prior_years) > 0 else self.overall_rate
        return BaselineResult(risk=min(max(risk, 0.0), 1.0), false_years=false_years,
                              n_years=n, n_triggers=n_trig, used_triggers=used_trig,
                              low_confidence=n < MIN_YEARS)

    def predict_samples(self, samples: Iterable[dict[str, Any]], leave_year_out: bool = False) -> list[float]:
        return [self.predict(s["doy"], s["year"] if leave_year_out else None,
                             None).risk for s in samples]


def brier(y: list[int], p: list[float]) -> float:
    return sum((pi - yi) ** 2 for yi, pi in zip(y, p)) / len(y) if y else float("nan")


if __name__ == "__main__":
    # Quick demo on the cached demo-field data, if present.
    from pipeline.model.dataset import align, build_samples
    from pipeline.common import read_cache
    from pipeline.config import FIELDS
    import sys
    rain_src = sys.argv[1] if len(sys.argv) > 1 else "imerg"
    sm_src = sys.argv[2] if len(sys.argv) > 2 else "smap"
    for f in FIELDS:
        rain = read_cache(rain_src, f.id)
        if rain is None:
            print(f"{f.id}: no cached {rain_src} data; run pipeline.sources.{rain_src} first")
            continue
        s = build_samples(align(f.id, f.region, rain, read_cache(sm_src, f.id)), triggers_only=False)
        b = AnalogBaseline().fit(s)
        r = b.predict(120)
        print(f"{f.id}: {len(s)} samples, overall false-start rate {b.overall_rate:.2f}, "
              f"day 120 risk {r.risk:.2f} ({r.reason()})")
