#!/usr/bin/env python3
"""Entrypoint: run the NeurPac measurement harness end-to-end.

    python testbed/neurpac-harness/run.py

Produces, under ./out/:
  * example_report-<run>.pdf   — the staged measurement report
  * cmmc_mapping-<run>.pdf      — CMMC / NIST 800-171 evidence mapping
  * telemetry-<run>.jsonl       — tamper-evident hash-chained audit log
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from harness.config import RunConfig          # noqa: E402
from harness.pipeline import run_pipeline      # noqa: E402


def main() -> None:
    cfg = RunConfig()
    results = run_pipeline(cfg)
    art = results["artifacts"]
    tel = results["telemetry"]
    print("NeurPac harness run complete (SYNTHETIC data, SURROGATE codec).")
    print(f"  run id        : {cfg.run_id}")
    print(f"  telemetry     : {art['telemetry_jsonl']}")
    print(f"  audit records : {tel['records']}  chain_ok={tel['chain_ok']}")
    print(f"  report PDF    : {art['report_pdf']}")
    print(f"  CMMC PDF      : {art['cmmc_pdf']}")


if __name__ == "__main__":
    main()
