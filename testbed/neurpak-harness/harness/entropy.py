"""Stage: entropy & entropy-relative compaction.

Two estimators, deliberately distinct:

* order-0 Shannon entropy (bits/byte) over the byte histogram — a loose
  upper bound that ignores structure.
* a compression-bound entropy-RATE proxy: best-effort zstd size * 8 / len,
  which captures inter-symbol redundancy the order-0 figure misses.

"Entropy-relative compaction efficiency" reports how much of the
theoretically removable redundancy a codec actually captured, so a raw
reduction ratio can be judged against what was information-theoretically
available rather than in a vacuum. These are ESTIMATES, not proofs.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import zstandard as zstd


@dataclass
class EntropyResult:
    shannon_bits_per_byte: float        # order-0 upper bound
    entropy_rate_bits_per_byte: float   # compression-bound proxy
    theoretical_removable_pct: float    # 1 - rate/8
    observed_reduction_pct: float
    compaction_efficiency: float        # observed / removable  (1.0 == ideal)
    rejects_as_incompressible: bool

    def row(self) -> dict:
        return {
            "shannon_bpB": round(self.shannon_bits_per_byte, 3),
            "entropy_rate_bpB": round(self.entropy_rate_bits_per_byte, 3),
            "removable_pct": round(100 * self.theoretical_removable_pct, 2),
            "observed_pct": round(100 * self.observed_reduction_pct, 2),
            "efficiency": round(self.compaction_efficiency, 3),
        }


def shannon_bits_per_byte(data: bytes) -> float:
    if not data:
        return 0.0
    counts = np.bincount(np.frombuffer(data, dtype=np.uint8), minlength=256).astype(np.float64)
    p = counts[counts > 0] / counts.sum()
    return float(-(p * np.log2(p)).sum())


def entropy_rate_bits_per_byte(data: bytes) -> float:
    """Compression-bound proxy for the entropy rate (captures structure)."""
    if not data:
        return 0.0
    comp = zstd.ZstdCompressor(level=22).compress(data)
    return min(8.0, len(comp) * 8.0 / len(data))


def analyse(blob: bytes, observed_reduction_pct: float) -> EntropyResult:
    rate = entropy_rate_bits_per_byte(blob)
    removable = max(0.0, 1.0 - rate / 8.0)
    efficiency = (observed_reduction_pct / removable) if removable > 1e-9 else 0.0
    return EntropyResult(
        shannon_bits_per_byte=shannon_bits_per_byte(blob),
        entropy_rate_bits_per_byte=rate,
        theoretical_removable_pct=removable,
        observed_reduction_pct=observed_reduction_pct,
        compaction_efficiency=efficiency,
        # near-incompressible data => almost no removable redundancy.
        rejects_as_incompressible=(removable < 0.05),
    )
