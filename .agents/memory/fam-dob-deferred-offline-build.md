---
name: FAM-DOB Deferred Offline Build
description: GP-#1105–#1114 — 10-invention Isabelle harness chain; space-constrained deferred-tarball install; OPHV-CR + DOBSD-CR receipts.
---

## Inventions

| GP#  | Code  | Title                               | Where                          |
|------|-------|-------------------------------------|--------------------------------|
| 1105 | DOBS  | Daily Ops Briefing Synthesis        | sc-daily-briefing.ts           |
| 1106 | DOBF  | Deferred Offline Build Fetcher      | install-isabelle-harness.sh    |
| 1107 | DOBV  | Own-Harness Isabelle Splice         | install-isabelle-harness.sh    |
| 1108 | DOBP  | Governed Proof Gate Pipeline        | install-isabelle-harness.sh    |
| 1109 | DOBO  | OPHV-CR Receipt Emitter             | install-isabelle-harness.sh    |
| 1110 | DOBX  | Cross-Platform Harness Adapter      | install-isabelle-harness.sh    |
| 1111 | DOBR  | Reproducible Proof Re-run Scheduler | install-isabelle-harness.sh    |
| 1112 | DOBIA | Isabelle-Agnostic Audit Bridge      | install-isabelle-harness.sh    |
| 1113 | DOBSC | Space-Constrained Bootstrap Protocol| install-isabelle-harness.sh    |
| 1114 | DOBSD | FAM-DOB Sovereignty Declaration     | sc-pi-deploy.ts                |

## Key design rules

**DOBSC (GP-#1113):** Pre-extraction gate — checks ≥8 GB free BEFORE any download begins.
On failure: aborts with operator guidance (mount external, use --skip-proofs, set INSTALL_DIR).
Decrements run counter on abort so DOBR monotonic counter stays clean.

**DOBF (GP-#1106):** Set ISABELLE_TARBALL=/path/to/tarball.tar.gz for pre-staged offline deploy.
DOBF+DOBSC jointly check: (1) tarball expands within free space, (2) SHA-256 matches ISABELLE_SHA256
or built-in hash — both verified BEFORE tar -xzf runs. Never a partial extraction.

**DOBV (GP-#1107):** GP's SMT/proofs:check runs independently of Isabelle. Isabelle is OPTIONAL
at build time. DOBV splices in Isabelle session when present; DOBIA takes over when absent.

**DOBIA (GP-#1112):** GATE-01 (Isabelle build) is SKIPPED in receipt — not PASS. Receipt label
is "source-audit+smt". Honest coverage gap.

**DOBSD (GP-#1114):** 9-root Merkle declaration (one root per GP-#1106–#1114). Written as
DOBSD-CR alongside OPHV-CR. Stored in sc_dob_receipts via POST /pi-deploy/dob-receipt.

## API endpoints (sc-pi-deploy.ts)

- GET  /pi-deploy/fam-dob-inventions  — full invention manifest JSON
- POST /pi-deploy/dob-receipt          — store OPHV-CR or DOBSD-CR from Pi node
- GET  /pi-deploy/dob-receipts         — list stored receipts

## DB table

sc_dob_receipts — stores uploaded OPHV-CR and DOBSD-CR receipts from Pi nodes.

## Run modes

| Command                                        | Mode                |
|------------------------------------------------|---------------------|
| bash install-isabelle-harness.sh               | Full isabelle+smt   |
| bash ... --dry-run                             | Space check only    |
| bash ... --skip-proofs                         | DOBIA source-audit  |
| ISABELLE_TARBALL=/path/to/... bash ...         | DOBF offline        |
| bash ... --no-jdk                              | DOBR re-run         |
| bash ... --force-space                         | Override DOBSC gate |
