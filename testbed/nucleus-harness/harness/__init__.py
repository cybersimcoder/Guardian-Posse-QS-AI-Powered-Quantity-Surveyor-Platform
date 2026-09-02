"""Nucleus measurement harness (scaffold).

A defensible experimental harness for evaluating codebook-based data
compaction. The pipeline runs end-to-end on SYNTHETIC data using a
SURROGATE codec (a zstd trained dictionary) standing in for the Nucleus
runtime. It produces no performance claims about Nucleus. See GATED.md for
everything blocked on runtime integration.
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
