"""Train the planting-risk model (neural network) and compare it with baselines.

Models
  * MLPClassifier (scikit-learn neural network; PyTorch has no current macOS Intel wheels)
  * GradientBoostingClassifier comparator
  * AnalogBaseline (baseline.py) as the skill reference
Split: year-blocked. Train on years < 2021, test on 2021-2025 (TEST_YEARS). When both regions
are present, also report a held-out-region score (train Charlotte, test Honduras).
Calibration: CalibratedClassifierCV with year-grouped folds inside the training years
(sigmoid; isotonic needs more positives than we expect per fold).
Metrics: Brier score, Brier skill score vs the analog baseline, ROC-AUC, reliability bins.

Outputs (only when numpy, scikit-learn and joblib are importable):
  pipeline/model/artifacts/planting_model.joblib   (best calibrated model + feature names)
  pipeline/model/artifacts/model_card.json         (data, params, metrics, reliability)
If a dependency is missing, nothing is written and the script explains what to install.

Usage:
  python -m pipeline.model.train [--rain imerg] [--sm smap] [--met power] [--points DIR]
  --points DIR: extra grid points as JSON files {"id","region","rain","sm","met"} where the
  last three are TimeSeries dicts (lets you train on many grid cells, not just 4 fields).
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from pipeline.model.baseline import AnalogBaseline
from pipeline.model.dataset import (DEFAULT_PARAMS, FEATURE_NAMES, build_dataset,
                                    feature_vector, points_from_cache)

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACT_DIR / "planting_model.joblib"
CARD_PATH = ARTIFACT_DIR / "model_card.json"
TEST_YEARS = range(2021, 2026)
N_BINS = 10
SEED = 42


def _require_deps():
    missing = []
    for mod in ("numpy", "sklearn", "joblib"):
        try:
            __import__(mod)
        except ImportError:
            missing.append(mod)
    if missing:
        print("Cannot train: missing Python packages: " + ", ".join(missing) + ".\n"
              "Install into the project venv (needs lead approval): numpy, scikit-learn, joblib.\n"
              "Nothing was written. planting.py falls back to the analog baseline meanwhile.")
        sys.exit(0)


def _load_points(args):
    pts = list(points_from_cache(args.rain, args.sm, args.met))
    if args.points:
        for p in sorted(Path(args.points).glob("*.json")):
            d = json.loads(p.read_text(encoding="utf-8"))
            pts.append((d["id"], d["region"], d["rain"], d.get("sm"), d.get("met")))
    return pts


def _xy(samples):
    import numpy as np
    X = np.array([[np.nan if v is None else v for v in feature_vector(s["features"])]
                  for s in samples], dtype=float)
    y = np.array([s["label"] for s in samples], dtype=int)
    return X, y


def _reliability(y, p, n_bins=N_BINS):
    """Equal-width bins: mean predicted, observed frequency, count (for a reliability chart)."""
    bins = []
    for b in range(n_bins):
        lo, hi = b / n_bins, (b + 1) / n_bins
        idx = [i for i, pi in enumerate(p) if (lo <= pi < hi) or (b == n_bins - 1 and pi == 1.0)]
        if idx:
            bins.append({"lo": lo, "hi": hi, "meanPred": float(sum(p[i] for i in idx) / len(idx)),
                         "observed": float(sum(y[i] for i in idx) / len(idx)), "n": len(idx)})
    return bins


def _metrics(y, p, p_ref):
    from sklearn.metrics import brier_score_loss, roc_auc_score
    y, p, p_ref = list(map(int, y)), list(map(float, p)), list(map(float, p_ref))
    bs = float(brier_score_loss(y, p))
    bs_ref = float(brier_score_loss(y, p_ref))
    auc = float(roc_auc_score(y, p)) if len(set(y)) == 2 else None
    return {"n": len(y), "positiveRate": sum(y) / len(y), "brier": bs, "brierBaseline": bs_ref,
            "brierSkillScore": (1 - bs / bs_ref) if bs_ref > 0 else None, "rocAuc": auc,
            "reliability": _reliability(y, p)}


def _models():
    from sklearn.ensemble import GradientBoostingClassifier
    from sklearn.impute import SimpleImputer
    from sklearn.neural_network import MLPClassifier
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler
    mlp = make_pipeline(
        SimpleImputer(strategy="median", add_indicator=True), StandardScaler(),
        MLPClassifier(hidden_layer_sizes=(32, 16), alpha=1e-2, learning_rate_init=1e-3,
                      max_iter=800, early_stopping=True, validation_fraction=0.15,
                      n_iter_no_change=30, random_state=SEED))
    gb = make_pipeline(
        SimpleImputer(strategy="median", add_indicator=True),
        GradientBoostingClassifier(n_estimators=200, max_depth=2, learning_rate=0.05,
                                   subsample=0.8, random_state=SEED))
    return {"mlp": mlp, "gradient_boosting": gb}


def _year_folds(years, k=4):
    """Contiguous year blocks inside the training period, as (train_idx, val_idx) pairs."""
    import numpy as np
    uniq = sorted(set(years))
    k = max(2, min(k, len(uniq)))
    blocks = np.array_split(np.array(uniq), k)
    yrs = np.array(years)
    folds = []
    for blk in blocks:
        val = np.isin(yrs, blk)
        if val.any() and (~val).any():
            folds.append((np.where(~val)[0], np.where(val)[0]))
    return folds


def _fit_calibrated(model, X, y, years):
    from sklearn.calibration import CalibratedClassifierCV
    folds = _year_folds(years)
    usable = [f for f in folds if len(set(y[f[0]])) == 2]
    if len(usable) < 2:
        model.fit(X, y)
        return model, "uncalibrated (too few positives per year block)"
    cal = CalibratedClassifierCV(estimator=model, method="sigmoid", cv=usable)
    cal.fit(X, y)
    return cal, f"sigmoid, {len(usable)} year-blocked folds"


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--rain", default="imerg")
    ap.add_argument("--sm", default="smap")
    ap.add_argument("--met", default="power")
    ap.add_argument("--points", default=None)
    args = ap.parse_args(argv)
    _require_deps()
    import joblib

    pts = _load_points(args)
    if not pts:
        print(f"No training data: no cached '{args.rain}' series. Run the source fetchers first.")
        return 1
    trig = build_dataset(pts, DEFAULT_PARAMS, triggers_only=True)
    every = build_dataset(pts, DEFAULT_PARAMS, triggers_only=False,
                          with_features=False)  # baseline fallback pool
    train = [s for s in trig if s["year"] not in TEST_YEARS]
    test = [s for s in trig if s["year"] in TEST_YEARS]
    print(f"{len(pts)} points, {len(trig)} trigger samples: {len(train)} train, {len(test)} test")
    if len(train) < 50 or len(test) < 10 or len({s['label'] for s in train}) < 2:
        print("Too few samples (or one class) to train; add grid points via --points. Nothing written.")
        return 1

    base = AnalogBaseline().fit([s for s in every if s["year"] not in TEST_YEARS])
    p_base_test = [base.predict(s["doy"], point_id=s["point_id"]).risk for s in test]

    X_tr, y_tr = _xy(train)
    X_te, y_te = _xy(test)
    yrs_tr = [s["year"] for s in train]
    results, fitted = {}, {}
    for name, model in _models().items():
        m, cal_note = _fit_calibrated(model, X_tr, y_tr, yrs_tr)
        p = m.predict_proba(X_te)[:, 1]
        results[name] = {**_metrics(y_te, p, p_base_test), "calibration": cal_note}
        fitted[name] = m
        r = results[name]
        print(f"{name:18s} Brier {r['brier']:.4f}  BSS {r['brierSkillScore']}  AUC {r['rocAuc']}")
    results["analog_baseline"] = _metrics(y_te, p_base_test, p_base_test)

    # Held-out region (train Charlotte, test Honduras), when both are present.
    region_eval = None
    regions = {s["region"] for s in trig}
    if {"charlotte", "honduras"} <= regions:
        tr = [s for s in trig if s["region"] == "charlotte"]
        te = [s for s in trig if s["region"] == "honduras"]
        if len({s["label"] for s in tr}) == 2 and te:
            Xa, ya = _xy(tr)
            Xb, yb = _xy(te)
            m, _ = _fit_calibrated(_models()["mlp"], Xa, ya, [s["year"] for s in tr])
            b2 = AnalogBaseline().fit([s for s in every if s["region"] == "charlotte"])
            region_eval = {"train": "charlotte", "test": "honduras",
                           **_metrics(yb, m.predict_proba(Xb)[:, 1],
                                      [b2.predict(s["doy"]).risk for s in te])}

    # Choose the network unless the comparator is clearly better (> 0.005 Brier).
    best = "mlp"
    if results["gradient_boosting"]["brier"] + 0.005 < results["mlp"]["brier"]:
        best = "gradient_boosting"
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump({"model": fitted[best], "feature_names": FEATURE_NAMES, "name": best}, MODEL_PATH)
    p = DEFAULT_PARAMS
    card = {
        "name": "Exo Crop planting-risk model",
        "chosen": best,
        "trainedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "target": f"dry spell >= {p.dry_spell_days} days with < {p.dry_day_mm} mm/day starting "
                  f"within {p.horizon_days} days after a sowing trigger",
        "trigger": f"{p.rain_window_days}-day rain >= {p.rain_trigger_mm} mm and root-zone soil "
                   f"moisture >= site {p.sm_percentile:.0f}th percentile",
        "features": FEATURE_NAMES,
        "split": {"trainYears": f"<= {min(TEST_YEARS) - 1}", "testYears": f"{min(TEST_YEARS)}-{max(TEST_YEARS)}",
                  "nTrain": len(train), "nTest": len(test), "points": [x[0] for x in pts]},
        "sources": {"rain": args.rain, "soilMoisture": args.sm, "met": args.met},
        "metrics": results,
        "heldOutRegion": region_eval,
        "limitations": [
            "Trigger days within one wet spell are correlated; effective sample size is smaller than n.",
            "SMAP L4 starts 2015-03-31, so with SMAP the training years are 2015-2020 only.",
            "Soil temperature, seed depth and crop variety are not modelled.",
        ],
    }
    CARD_PATH.write_text(json.dumps(card, indent=2, default=float), encoding="utf-8")
    print(f"saved {MODEL_PATH}")
    print(f"saved {CARD_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
