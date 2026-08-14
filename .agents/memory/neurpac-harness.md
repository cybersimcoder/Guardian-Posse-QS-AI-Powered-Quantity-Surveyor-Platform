---
name: Nucleus measurement harness design
description: Non-obvious design constraints for testbed/nucleus-harness (synthetic data + zstd surrogate codec standing in for AtomBeam NeurPac). Read before changing corpus/drift/codec. Directory was renamed from neurpac-harness during the NeurPac→Nucleus rename.
---

The harness must run end-to-end on SYNTHETIC telemetry with a SURROGATE codec and
emit NO NeurPac performance claims. Honesty banners live in report.py (HONESTY
const + adversarial section) and compliance.py — never strip them.

## Payloads must batch samples
A telemetry sample is ~43 bytes. zstd's per-frame overhead dominates a single
small frame, so the surrogate codec *expands* lone samples (reduction < 1.0x).
**Why:** an example report showing negative reduction is useless and misleading.
**How to apply:** corpus batches SAMPLES_PER_PAYLOAD (16) samples per payload
(realistic — links batch samples). Real corpora then show ~1.3–1.4x; negative
controls (random, zlib-precompressed) correctly stay ~0.98x and are rejected.

## Generator must be stationary under no-drift
The synthetic generator must NOT carry a global trend across the run (no
cumulative `alt` random walk, no seq-dependent `vbat` decline).
**Why:** train/val/operational are disjoint *sequential* splits. Any global trend
makes two undrifted splits differ by construction, so the no-drift control
falsely flags. **How to apply:** sample `alt` around a fixed base and keep `vbat`
trend-free. Drift is injected only via lat0/lon0 offset, alt base, ibat spread.

## Drift compares semantic per-field features, not raw bytes
drift.compare_features (used by the pipeline) unpacks payloads and compares the
stationary channels [lat,lon,alt,vbat,ibat,mode,flags], EXCLUDING the monotonic
seq/timestamp fields (Corpus.features). It reports the most-divergent channel.
**Why:** byte-histogram JS folds in monotonic index/time bytes → control flags.
The old drift.compare (byte-level) is kept only for completeness — do not wire it
back into the pipeline for telemetry.

## JS threshold is calibrated, not arbitrary
Per-channel JS has a finite-sample noise floor (~0.04 at these split sizes); the
injected-drift signal is ~1.0. Threshold is 0.10 (config.py) — above the floor,
far below the signal. Histogram bins=16 in _feature_js keep variance low.
**How to apply:** if you change split sizes or bin count, re-check that the
control stays unflagged via `.venv/bin/python testbed/nucleus-harness/selftest.py`.

## Verify with the acceptance self-test
selftest.py (no pytest dependency) asserts: all corpora bit-perfect, real corpora
>1.0x, negatives <=1.02x and rejected, control NOT flagged, drift+cohort flagged.
Run after any corpus/drift/codec change. Env: project `.venv` has
numpy/scipy/reportlab/zstandard (installed via `uv pip`; system pip is blocked as
externally-managed). PDFs render via poppler `pdftoppm` for visual checks.
