# NeurPac Measurement Harness (scaffold)

A defensible experimental harness for evaluating codebook-based data compaction,
implementing the pipeline:

```
corpus → encode/decode → timing/size/hash → entropy → drift → adversarial → report
```

It runs **end-to-end today** on **synthetic surrogate telemetry** using a
**surrogate codec** (a zstd trained dictionary standing in for a learned
codebook). This exercises and validates every measurement stage plus the
report/telemetry format. **It is not AtomBeam NeurPac and emits no NeurPac
performance claims.** See [`GATED.md`](./GATED.md) for everything blocked on
AtomBeam.

## Run

```bash
# from the repo root, using the project venv
.venv/bin/python testbed/neurpac-harness/run.py
```

Outputs land in `testbed/neurpac-harness/out/`:

| Artifact | What it is |
|----------|------------|
| `example_report-<run>.pdf` | Staged measurement report (the seven stages). |
| `cmmc_mapping-<run>.pdf` | CMMC 2.0 / NIST SP 800-171 evidence mapping. |
| `telemetry-<run>.jsonl` | Tamper-evident, hash-chained audit log. |

## Stages (`harness/`)

| Module | Stage |
|--------|-------|
| `corpus.py` | Synthetic telemetry, train/val/operational splits, cohorts, negative controls. |
| `codec.py` | **Surrogate** codebook codec (zstd dictionary). Swap point for the real NeurPac SDK. |
| `measure.py` | Encode/decode timing (tail percentiles, jitter, fast-path budget), size, SHA-256 bit-perfect check. |
| `entropy.py` | Order-0 Shannon + compression-bound entropy-rate proxy; entropy-relative compaction efficiency. |
| `drift.py` | Jensen-Shannon / KS / Wasserstein for drift and cohort divergence. |
| `adversarial.py` | Exposed-codebook work-factor across payload-fluency tiers; false-accept trial. **Illustrative.** |
| `telemetry.py` | Hash-chained structured JSONL audit log + re-verification. |
| `report.py` / `compliance.py` / `pdfbase.py` | Professional PDF report and CMMC mapping. |
| `pipeline.py` | Orchestrates all stages. |

## To replace the surrogate with real NeurPac

Implement the `encode`/`decode` interface in `harness/codec.py` against the
AtomBeam SDK and feed real corpora into `harness/corpus.py`. Everything
downstream (metrics, drift, adversarial, report, telemetry, CMMC mapping) works
unchanged. The items in `GATED.md` then become measurable instead of illustrative.

## Honesty rule

Figures produced on synthetic/surrogate inputs are illustrative of the harness,
not NeurPac claims. The report carries this banner on its first page and in the
adversarial section — do not strip those labels.
