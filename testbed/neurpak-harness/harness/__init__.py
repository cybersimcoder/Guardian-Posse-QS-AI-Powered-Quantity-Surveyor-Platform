"""NeurPak measurement harness (scaffold).

A defensible experimental harness for evaluating codebook-based data
compaction. The pipeline runs end-to-end on SYNTHETIC data using a
SURROGATE codec (a zstd trained dictionary) standing in for AtomBeam
NeurPac. It is NOT NeurPac and produces NO performance claims about
NeurPac. See GATED.md for everything blocked on AtomBeam cooperation.
"""

__all__ = [
    "config",
    "telemetry",
    "corpus",
    "codec",
    "measure",
    "entropy",
    "drift",
    "adversarial",
    "report",
    "compliance",
    "pipeline",
]
