---
name: FAM-STA Sovereign Threat Analytics Suite
description: GP-#2160–#2169, GP-NP-127; cross-chain threat aggregation, STIX 2.1, FCC-bridged response, CRTA-sealed posture
---

## What it is
10-invention threat analytics suite that aggregates signals from all five Hub→Pi sovereignty layers (PIA · HTA · FCC · HNC · PQR), correlates them, ingests STIX 2.1 feeds, dispatches FCC-bridged response actions, and exports CRTA-sealed posture attestations.

## Inventions
- **STAA** — Threat Signal Accumulator (per-layer ingest + normalization)
- **STAB** — Signal Baseline Engine (rolling 7-day adaptive; delta per signal)
- **STAC** — Cross-Node Correlation Chain (multi-signal → composite event; grouped by layer×signal_type)
- **STAD** — Drift-Trigger Detector (|baseline_delta|>2 → critical auto-escalation)
- **STAE** — Evidence Package Emitter (OSCAL-aligned evidence)
- **STAF** — STIX 2.1 Feed Ingestor (indicator matching + TTL eviction)
- **STAG** — AI Governor Bridge (ai_class / ai_confidence columns, placeholder for live model)
- **STAH** — Hub Response Dispatcher (FCC-bridged; actions: isolate/revoke/alert/escalate/patch/quarantine)
- **STAI** — Integrity Anchor (HMAC-SHA256 CRTA per correlation; re-anchor endpoint)
- **STAQ** — Sovereign Threat Attestation Query (capstone posture export + full reg map)

## Route & tables
- Routes: `/api/sta` — 14 endpoints
- Tables: `sta_threat_signals`, `sta_correlations`, `sta_response_actions`, `sta_stix_indicators`, `sta_audit`
- All runtime-bootstrapped; export `staTableReady` promise

## Panel
- `/sovereign-threat` → `SovereignThreatPanel.tsx`
- 6 tabs: Posture · Signal Feed · Correlations · Response · STIX Feed · Audit
- Posture: A–F grade (score = 100 − crit×20 − open×5 − pending×3); CRTA-sealed
- Nav: "Threat Analytics" (AlertTriangle) in Hub Setup group of DEPLOY_MENU

## Regulatory coverage
NIST IR-4/IR-6/SI-4/SI-7/AU-12 · CMMC IR.L2-3.6.1/2 · CMMC SI.L2-3.14.6/7
NERC CIP-007-6 R4 · IEC 62443 SR 6.1/6.2 · EO 14028 §7

## GP record
- GP-#2160–#2169 · GP-NP-127 (preparing)
- TOTAL_INVENTIONS = 1,169
- Next free GP: #2170

**Why:** Closes the Hub→Pi chain loop — all five layers now feed a single correlated threat picture, enabling Hub-level automated response and compliance posture export in one panel.
