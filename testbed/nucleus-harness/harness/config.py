"""Run configuration for the measurement harness."""

from __future__ import annotations

import time
from dataclasses import dataclass, field, asdict
from pathlib import Path
from typing import Any


@dataclass
class RunConfig:
    """All knobs for one harness run. Pinned for reproducibility."""

    seed: int = 1337

    # Corpus sizing (synthetic telemetry frames).
    train_frames: int = 400
    val_frames: int = 150
    operational_frames: int = 200
    cohort_frames: int = 150

    # Surrogate codebook (zstd dictionary) parameters.
    dict_size_bytes: int = 8 * 1024

    # Latency tiering. The deterministic edge "fast path" must fit inside
    # this budget; anything slower is flagged as over-budget.
    fast_path_budget_micros: float = 1000.0  # 1 ms, measured-on-host

    # Drift / divergence flag thresholds (per-channel Jensen-Shannon distance).
    # Calibrated above the finite-sample noise floor of the no-drift control
    # (~0.04 at these split sizes) and far below the injected-drift signal
    # (~1.0), so the control stays unflagged and real drift trips reliably.
    drift_js_threshold: float = 0.10
    cohort_js_threshold: float = 0.10

    # Adversarial assumptions (illustrative, not validated).
    adversary_guesses_per_sec: float = 1e9

    out_dir: Path = field(default_factory=lambda: Path(__file__).resolve().parent.parent / "out")
    run_id: str = field(default_factory=lambda: time.strftime("run-%Y%m%d-%H%M%S"))

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["out_dir"] = str(self.out_dir)
        return d
