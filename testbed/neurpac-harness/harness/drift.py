"""Stage: distribution drift & cohort divergence.

Compares byte-value distributions between corpora using Jensen-Shannon
distance, a two-sample Kolmogorov-Smirnov test, and 1-D Wasserstein
distance. Used two ways:

* drift: does live/operational data diverge from the training corpus?
* cohort divergence: do two swarm halves differ enough to warrant
  separate codebooks?
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy import stats
from scipy.spatial.distance import jensenshannon


@dataclass
class DivergenceResult:
    label: str
    js_distance: float
    ks_statistic: float
    ks_pvalue: float
    wasserstein: float
    flagged: bool

    def row(self) -> dict:
        return {
            "comparison": self.label,
            "js_distance": round(self.js_distance, 4),
            "ks_stat": round(self.ks_statistic, 4),
            "ks_p": round(self.ks_pvalue, 4),
            "wasserstein": round(self.wasserstein, 3),
            "flagged": self.flagged,
        }


def _hist(data: bytes) -> np.ndarray:
    counts = np.bincount(np.frombuffer(data, dtype=np.uint8), minlength=256).astype(np.float64)
    total = counts.sum()
    return counts / total if total else counts


def compare(label: str, ref: bytes, other: bytes, js_threshold: float) -> DivergenceResult:
    """Byte-value-distribution comparison (kept for completeness).

    Note: for structured frames this folds in monotonic index/time bytes, so
    prefer ``compare_features`` for telemetry drift. See ``compare_features``.
    """
    p, q = _hist(ref), _hist(other)
    js = float(jensenshannon(p, q, base=2))
    js = 0.0 if np.isnan(js) else js

    a = np.frombuffer(ref, dtype=np.uint8).astype(np.float64)
    b = np.frombuffer(other, dtype=np.uint8).astype(np.float64)
    ks = stats.ks_2samp(a, b)
    wd = float(stats.wasserstein_distance(a, b))

    return DivergenceResult(
        label=label,
        js_distance=js,
        ks_statistic=float(ks.statistic),
        ks_pvalue=float(ks.pvalue),
        wasserstein=wd,
        flagged=js > js_threshold,
    )


def _feature_js(a: np.ndarray, b: np.ndarray, bins: int = 16) -> float:
    """JS distance between two 1-D samples over shared histogram bins."""
    lo = float(min(a.min(), b.min()))
    hi = float(max(a.max(), b.max()))
    if hi <= lo:
        return 0.0
    edges = np.linspace(lo, hi, bins + 1)
    pa = np.histogram(a, bins=edges)[0].astype(np.float64)
    pb = np.histogram(b, bins=edges)[0].astype(np.float64)
    if pa.sum() == 0 or pb.sum() == 0:
        return 0.0
    pa /= pa.sum()
    pb /= pb.sum()
    js = float(jensenshannon(pa, pb, base=2))
    return 0.0 if np.isnan(js) else js


def compare_features(
    label: str,
    ref: np.ndarray,
    other: np.ndarray,
    js_threshold: float,
    feature_names: list[str],
) -> DivergenceResult:
    """Per-feature drift comparison over semantic telemetry channels.

    Computes JS distance per channel and reports the most-divergent one (the
    channel that drives the alarm), with its KS test and Wasserstein distance.
    Monotonic index/time fields are excluded upstream (see Corpus.features), so
    a no-drift control compares like-for-like and stays below threshold.
    """
    per_feature = [(_feature_js(ref[:, j], other[:, j]), j) for j in range(ref.shape[1])]
    js, j = max(per_feature)
    a, b = ref[:, j], other[:, j]
    ks = stats.ks_2samp(a, b)
    wd = float(stats.wasserstein_distance(a, b))
    return DivergenceResult(
        label=f"{label} [{feature_names[j]}]",
        js_distance=js,
        ks_statistic=float(ks.statistic),
        ks_pvalue=float(ks.pvalue),
        wasserstein=wd,
        flagged=js > js_threshold,
    )
