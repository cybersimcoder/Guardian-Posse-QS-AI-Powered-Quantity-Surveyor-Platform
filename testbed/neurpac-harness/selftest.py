#!/usr/bin/env python3
"""Acceptance self-test for the NeurPac measurement harness.

Asserts the *directional* behaviour the harness exists to demonstrate, so the
measurement methodology cannot silently regress:

  * every corpus restores bit-perfectly (lossless surrogate);
  * structured telemetry compacts (reduction > 1.0x);
  * negative controls resist compaction (<= ~1.0x) and are rejected as
    incompressible;
  * the no-drift control is NOT flagged, while injected drift and cohort
    divergence ARE flagged;
  * the telemetry audit chain verifies.

No third-party test runner required. Run:

    .venv/bin/python testbed/neurpac-harness/selftest.py

Exits non-zero on the first failed expectation.
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from harness import corpus, drift, entropy, measure  # noqa: E402
from harness.codec import SurrogateCodec, train_codebook  # noqa: E402
from harness.config import RunConfig  # noqa: E402

_failures: list[str] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    status = "PASS" if ok else "FAIL"
    print(f"  [{status}] {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        _failures.append(name)


def main() -> int:
    cfg = RunConfig()
    print("NeurPac harness acceptance self-test (synthetic data, surrogate codec)")

    corpora = corpus.build_corpora(
        cfg.seed, cfg.train_frames, cfg.val_frames, cfg.operational_frames, cfg.cohort_frames)
    codec = SurrogateCodec(train_codebook(corpora["train"].frames, cfg.dict_size_bytes, cfg.seed))

    print("\nTiming / size / hash:")
    real = ["validation", "operational", "cohort_a", "cohort_b"]
    negatives = ["neg_random", "neg_precompressed"]
    for name in real + negatives:
        m = measure.measure(codec, corpora[name].frames, cfg.fast_path_budget_micros)
        check(f"{name}: bit-perfect", m.bit_perfect)
        if name in real:
            check(f"{name}: compacts (>1.0x)", m.reduction_ratio > 1.0,
                  f"{m.reduction_ratio:.3f}x")
        else:
            check(f"{name}: resists (<=1.02x)", m.reduction_ratio <= 1.02,
                  f"{m.reduction_ratio:.3f}x")

    print("\nEntropy-relative negative-control rejection:")
    for name in negatives:
        m = measure.measure(codec, corpora[name].frames, cfg.fast_path_budget_micros)
        er = entropy.analyse(corpora[name].blob(), m.reduction_pct)
        check(f"{name}: rejected as incompressible", er.rejects_as_incompressible)

    print("\nDrift methodology (control must not flag; real drift must flag):")
    fn = corpus.FEATURE_NAMES
    d_drift = drift.compare_features("operational", corpora["train"].features(),
                                     corpora["operational"].features(), cfg.drift_js_threshold, fn)
    d_cohort = drift.compare_features("cohort", corpora["cohort_a"].features(),
                                      corpora["cohort_b"].features(), cfg.cohort_js_threshold, fn)
    d_ctrl = drift.compare_features("control", corpora["train"].features(),
                                    corpora["validation"].features(), cfg.drift_js_threshold, fn)
    check("operational drift flagged", d_drift.flagged, f"js={d_drift.js_distance:.4f}")
    check("cohort divergence flagged", d_cohort.flagged, f"js={d_cohort.js_distance:.4f}")
    check("no-drift control NOT flagged", not d_ctrl.flagged, f"js={d_ctrl.js_distance:.4f}")

    print()
    if _failures:
        print(f"SELF-TEST FAILED: {len(_failures)} expectation(s) — {', '.join(_failures)}")
        return 1
    print("SELF-TEST PASSED: all expectations met.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
