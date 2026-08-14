"""Stage: timing / size / bit-perfect restoration.

For every payload we record encode time, decode time, raw vs coded size,
and a SHA-256 equality check between the original and the restored bytes.
Latency is summarised with tail percentiles (p50/p95/p99) and jitter, and
each encode is scored against the fast-path latency budget.
"""

from __future__ import annotations

import hashlib
import time
from dataclasses import dataclass, field

import numpy as np

from .codec import SurrogateCodec


@dataclass
class MeasureResult:
    n: int
    raw_bytes: int
    coded_bytes: int
    reduction_ratio: float          # raw / coded  (e.g. 4.0 == 4x)
    reduction_pct: float            # 1 - coded/raw
    bit_perfect: bool
    mismatches: int
    encode_us: dict[str, float]
    decode_us: dict[str, float]
    within_fast_path_budget_pct: float
    fast_path_budget_us: float
    per_payload_coded: list[int] = field(default_factory=list)

    def summary_row(self) -> dict:
        return {
            "frames": self.n,
            "raw_bytes": self.raw_bytes,
            "coded_bytes": self.coded_bytes,
            "reduction_x": round(self.reduction_ratio, 3),
            "reduction_pct": round(100 * self.reduction_pct, 2),
            "bit_perfect": self.bit_perfect,
            "encode_p50_us": round(self.encode_us["p50"], 2),
            "encode_p99_us": round(self.encode_us["p99"], 2),
            "within_budget_pct": round(self.within_fast_path_budget_pct, 1),
        }


def _pct(arr: np.ndarray) -> dict[str, float]:
    if arr.size == 0:
        return {k: 0.0 for k in ("mean", "p50", "p95", "p99", "max", "jitter")}
    return {
        "mean": float(arr.mean()),
        "p50": float(np.percentile(arr, 50)),
        "p95": float(np.percentile(arr, 95)),
        "p99": float(np.percentile(arr, 99)),
        "max": float(arr.max()),
        "jitter": float(arr.std()),
    }


def measure(codec: SurrogateCodec, frames: list[bytes], fast_path_budget_us: float) -> MeasureResult:
    enc_us = np.empty(len(frames), dtype=np.float64)
    dec_us = np.empty(len(frames), dtype=np.float64)
    coded_sizes: list[int] = []
    raw_total = 0
    coded_total = 0
    mismatches = 0

    for i, payload in enumerate(frames):
        t0 = time.perf_counter_ns()
        coded = codec.encode(payload)
        t1 = time.perf_counter_ns()
        restored = codec.decode(coded)
        t2 = time.perf_counter_ns()

        enc_us[i] = (t1 - t0) / 1000.0
        dec_us[i] = (t2 - t1) / 1000.0
        coded_sizes.append(len(coded))
        raw_total += len(payload)
        coded_total += len(coded)
        if hashlib.sha256(payload).digest() != hashlib.sha256(restored).digest():
            mismatches += 1

    ratio = (raw_total / coded_total) if coded_total else 0.0
    within = float(100.0 * np.mean(enc_us <= fast_path_budget_us)) if enc_us.size else 0.0
    return MeasureResult(
        n=len(frames),
        raw_bytes=raw_total,
        coded_bytes=coded_total,
        reduction_ratio=ratio,
        reduction_pct=(1 - coded_total / raw_total) if raw_total else 0.0,
        bit_perfect=(mismatches == 0),
        mismatches=mismatches,
        encode_us=_pct(enc_us),
        decode_us=_pct(dec_us),
        within_fast_path_budget_pct=within,
        fast_path_budget_us=fast_path_budget_us,
        per_payload_coded=coded_sizes,
    )
