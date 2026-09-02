"""Surrogate codebook codec.

==========================================================================
 PLACEHOLDER / SURROGATE — THIS IS NOT THE NUCLEUS RUNTIME.
==========================================================================
A zstd *trained dictionary* stands in for a learned codebook: it is built
from a training corpus, hashed (the "codebook hash"), and used to encode/
decode payloads losslessly. This lets the whole harness run end-to-end and
exercises every downstream metric (size, latency, reproducibility,
convergence, drift, adversarial) on a REAL reversible codec — but the
 numbers are illustrative of the harness, not of Nucleus.

 Swapping in the Nucleus SDK means implementing the Codec protocol
 below against the Nucleus encoder/decoder/codebook (gated; see GATED.md).
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass

import zstandard as zstd


@dataclass
class Codebook:
    """A trained surrogate codebook plus provenance for lifecycle logging."""

    data: bytes
    trained_on_frames: int
    trained_on_bytes: int
    dict_size_bytes: int
    seed: int

    @property
    def codebook_hash(self) -> str:
        return hashlib.sha256(self.data).hexdigest()

    def lifecycle_record(self) -> dict:
        return {
            "codebook_hash": self.codebook_hash,
            "trained_on_frames": self.trained_on_frames,
            "trained_on_bytes": self.trained_on_bytes,
            "dict_size_bytes": self.dict_size_bytes,
            "seed": self.seed,
            "surrogate": "zstd_trained_dictionary",
            "is_nucleus": False,
        }


def train_codebook(frames: list[bytes], dict_size_bytes: int, seed: int) -> Codebook:
    """Train a surrogate codebook. Deterministic given identical inputs."""
    d = zstd.train_dictionary(dict_size_bytes, frames)
    return Codebook(
        data=d.as_bytes(),
        trained_on_frames=len(frames),
        trained_on_bytes=sum(len(f) for f in frames),
        dict_size_bytes=dict_size_bytes,
        seed=seed,
    )


class SurrogateCodec:
    """Lossless encode/decode against a trained codebook."""

    def __init__(self, codebook: Codebook, level: int = 19) -> None:
        self.codebook = codebook
        self._dict = zstd.ZstdCompressionDict(codebook.data)
        self._cctx = zstd.ZstdCompressor(level=level, dict_data=self._dict)
        self._dctx = zstd.ZstdDecompressor(dict_data=self._dict)

    def encode(self, payload: bytes) -> bytes:
        return self._cctx.compress(payload)

    def decode(self, coded: bytes) -> bytes:
        return self._dctx.decompress(coded)
