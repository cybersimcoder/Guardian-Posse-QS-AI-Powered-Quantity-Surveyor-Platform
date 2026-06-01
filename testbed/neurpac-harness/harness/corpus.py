"""Synthetic payload corpus generation.

Produces surrogate "drone telemetry" frames as bytes, with strict
train / validation / operational separation (disjoint RNG streams), two
device cohorts (a deliberately drifted swarm half), and negative-control
payload classes (random, already-compressed, high-entropy) used to prove
the metrics reject unsuitable data.

This is SYNTHETIC surrogate data, not captured Link-16/JREAP or real
MAVLink. Real corpora are a gated input (see GATED.md).
"""

from __future__ import annotations

import struct
import zlib
from dataclasses import dataclass

import numpy as np


# A compact, realistic-ish telemetry sample: monotonic seq, time, pose,
# battery, mode enum, status flags. Structured + repetitive => compressible.
_FRAME = struct.Struct("<IQ ddf ff B H")  # seq,t,lat,lon,alt,vbat,ibat,mode,flags

# A "payload" is one transmitted packet carrying a window of samples (as real
# telemetry links batch samples). Batching is what lets a codebook realise its
# gain; single 43-byte samples are dominated by per-frame codec overhead.
SAMPLES_PER_PAYLOAD = 16
PAYLOAD_BYTES = _FRAME.size * SAMPLES_PER_PAYLOAD


@dataclass
class Corpus:
    name: str
    frames: list[bytes]

    @property
    def n(self) -> int:
        return len(self.frames)

    @property
    def raw_bytes(self) -> int:
        return sum(len(f) for f in self.frames)

    def blob(self) -> bytes:
        return b"".join(self.frames)

    def features(self) -> np.ndarray:
        """Per-sample semantic feature view for drift analysis.

        Excludes the monotonic-by-construction index/time fields (seq, t):
        those differ across disjoint splits even with no real drift, so a
        byte-level comparison would flag its own no-drift control. Drift is
        therefore measured over the stationary telemetry channels only.
        Only valid for telemetry corpora (not the negative controls).
        """
        rows: list[tuple[float, ...]] = []
        for payload in self.frames:
            for off in range(0, len(payload), _FRAME.size):
                _seq, _t, lat, lon, alt, vbat, ibat, mode, flags = _FRAME.unpack_from(payload, off)
                rows.append((lat, lon, alt, vbat, ibat, float(mode), float(flags)))
        return np.asarray(rows, dtype=np.float64)


# Column order of Corpus.features(); used to label the drift-driving channel.
FEATURE_NAMES = ["lat", "lon", "alt", "vbat", "ibat", "mode", "flags"]


def _telemetry_frames(rng: np.random.Generator, n: int, *, drift: float = 0.0) -> list[bytes]:
    """Return ``n`` payloads, each a window of SAMPLES_PER_PAYLOAD samples."""
    payloads: list[bytes] = []
    lat0, lon0 = 38.8977 + drift, -77.0365 - drift
    alt_base = 120.0 + 40.0 * drift
    seq = 0
    for _ in range(n):
        samples: list[bytes] = []
        for _ in range(SAMPLES_PER_PAYLOAD):
            t = 1_700_000_000_000 + seq * 100
            lat = lat0 + rng.normal(0, 1e-4)
            lon = lon0 + rng.normal(0, 1e-4)
            # Stationary under no-drift: sample around a fixed base rather than a
            # cumulative random walk, and keep battery voltage trend-free, so two
            # disjoint splits of an undrifted stream share one distribution and
            # form a valid drift null control.
            alt = max(0.0, alt_base + rng.normal(0, 0.5))
            vbat = 22.2 + rng.normal(0, 0.02)
            ibat = 8.0 + rng.normal(0, 0.3 + drift)
            mode = int(rng.integers(0, 4))            # small enum => low entropy
            flags = int(rng.integers(0, 8))
            samples.append(_FRAME.pack(seq, t, lat, lon, alt, float(vbat), float(ibat), mode, flags))
            seq += 1
        payloads.append(b"".join(samples))
    return payloads


def build_corpora(seed: int, train_n: int, val_n: int, op_n: int, cohort_n: int) -> dict[str, Corpus]:
    """Disjoint RNG substreams guarantee no leakage between splits."""
    ss = np.random.SeedSequence(seed)
    children = ss.spawn(6)
    g = [np.random.default_rng(c) for c in children]

    out = {
        "train": Corpus("train", _telemetry_frames(g[0], train_n)),
        "validation": Corpus("validation", _telemetry_frames(g[1], val_n)),
        "operational": Corpus("operational", _telemetry_frames(g[2], op_n, drift=0.15)),
        "cohort_a": Corpus("cohort_a", _telemetry_frames(g[3], cohort_n)),
        "cohort_b": Corpus("cohort_b", _telemetry_frames(g[4], cohort_n, drift=0.40)),
    }
    out.update(_negative_controls(g[5], n=cohort_n, payload_size=PAYLOAD_BYTES))
    return out


def _negative_controls(rng: np.random.Generator, n: int, payload_size: int) -> dict[str, Corpus]:
    """Payload classes that SHOULD resist compaction (efficiency ~ 1.0)."""
    random_frames = [rng.integers(0, 256, size=payload_size, dtype=np.uint8).tobytes() for _ in range(n)]
    # "Already compressed": compress structured data so residual redundancy is gone.
    structured = _telemetry_frames(rng, n)
    compressed_frames = [zlib.compress(f, 9) for f in structured]
    return {
        "neg_random": Corpus("neg_random", random_frames),
        "neg_precompressed": Corpus("neg_precompressed", compressed_frames),
    }
