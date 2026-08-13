---
name: FAM-SCM Sovereign Configuration Management
description: GP-#2180–#2189, GP-NP-129; HMAC-sealed baselines, drift detection, change order gate, FCC dispatch, CRTA attestation
---

## What it is
10-invention fleet-wide configuration lifecycle management suite. Creates HMAC-sealed baselines per Pi node, broadcasts them via FCC, detects unauthorized drift (multi-node correlation triggers fleet-pattern alert), gates all changes through an approval workflow before FCC dispatch, and seals post-change attestations with CRTA receipts. SCMQ capstone exports OSCAL-aligned posture.

## Inventions
- **SCMA** — Configuration Baseline Accumulator (config_payload HMAC-SHA256 + version increment; supersedes old active)
- **SCMB** — Baseline Broadcast (FCC-BASELINE-{id}-{ts} command ID; sets distributed_at)
- **SCMC** — Drift Correlation Chain (≥3 nodes drift in 60 min → fleet-wide pattern flag)
- **SCMD** — Deviation Detector (any unsigned delta → open drift event → panel alert)
- **SCME** — Evidence Package Emitter (OSCAL Component Definition fragment in SCMQ)
- **SCMF** — Change Order Gate (pending → approved/rejected; audit trail)
- **SCMG** — Governed Change Dispatcher (approved → FCC-CM-{id}-{ts} command ID)
- **SCMH** — Hub Rollup Aggregator (per-node baseline version + open drifts + change order summary)
- **SCMI** — Integrity Verification (CRTA seal; post-change hash comparison with live_hash vs sealed_hash)
- **SCMQ** — Sovereign Config Query (capstone posture export + full reg map + seal)

## Route & tables
- Routes: `/api/scm` — 15 endpoints
- Tables: `scm_baselines`, `scm_drift_events`, `scm_change_orders`, `scm_audit`
- All runtime-bootstrapped; export `scmTableReady` promise

## Panel
- `/sovereign-config` → `SovereignConfigPanel.tsx`
- 5 tabs: Posture · Baselines · Drift Events · Change Orders · Audit
- Posture: A–F grade (score = 100 − drift×15 − openChanges×5 − dispatched×2); CRTA-sealed
- Nav: "Config Management" (FileCheck2) in Hub Setup group of DEPLOY_MENU

## Regulatory coverage
NIST CM-2/3/4/6/7/8 · SA-10 · NIST SP 800-128
CMMC CM.L2-3.4.1/3.4.2/3.4.6/3.4.7
NERC CIP-010-4 · IEC 62443 SR 7.6 · EO 14028 §4(d)

## GP record
- GP-#2180–#2189 · GP-NP-129 (preparing)
- TOTAL_INVENTIONS = 1,189
- Next free GP: #2190

**Why:** Closes the detect→analyze→remediate→configure loop. STA surfaces threats, SVC finds the CVEs, SCM ensures the configuration state is signed, governed, and attested — no unauthorized change can occur without a CRTA receipt.
