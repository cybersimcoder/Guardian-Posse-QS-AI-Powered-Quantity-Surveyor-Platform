---
name: FAM-BCI Brain-Computer Interface Security Chain
description: GP-#1308–#1317 — 10-invention BCI chain; sliding-window CRTA, hardware stimulation interlock, AI Medical Decision Receipt; highest-stakes command type in medical cybersecurity.
---

## Inventions

| GP#  | Code      | Title                                   |
|------|-----------|-----------------------------------------|
| 1308 | BCIST-CR  | Neural Streaming Telemetry Receipt      |
| 1309 | BCINE-CR  | Neural Entropy Binding Chain            |
| 1310 | BCISC-CR  | Stimulation Command Chain               |
| 1311 | BCIFW-CR  | BCI Firmware Update Attestation         |
| 1312 | BCIAI-CR  | AI Inference Attestation Receipt        |
| 1313 | BCIPH-CR  | Patient Harm Prevention Receipt         |
| 1314 | BCIEX-CR  | External Decode Session Receipt         |
| 1315 | BCIER-CR  | BCI Emergency Override Receipt          |
| 1316 | BCIPB-CR  | BCI Power-Budget Protocol (4-tier)      |
| 1317 | BCISD-CR  | BCI Sovereignty Declaration             |

## Key architectural decisions

**BCIST-CR (GP-#1308) — Sliding-window CRTA:**
At 20K+ samples/sec, per-sample HMAC is infeasible. Solution: 250ms rolling window root.
Effective cost: ~0.004 μJ per sample. Full stream verifiable from window roots.

**BCISC-CR (GP-#1310) — Hardware interlock:**
Stimulation driver is hardwired to require a valid BCIPH-CR flag at hardware level — not just
a software check. Cannot be bypassed by firmware vulnerability. Highest-stakes command type
in all of medical cybersecurity (BCIs write to neural tissue).

**BCIAI-CR (GP-#1312) — AI Medical Decision Receipt:**
Convergence of Verified Legal AI attestation + medical device security. Seals model version hash,
input neural window hash, inference output, confidence score, threshold applied.
Every stimulation command derived from AI must carry both BCISC-CR and BCIAI-CR.
BCISD includes full AI model lineage chain (every model version ever used).

**BCIPB-CR (GP-#1316) — 4-tier (extends CIEDPB's 3-tier):**
Tier 1: Rolling XOR-accumulator (~0.001 μJ/sample) — NOT collision-resistant, documented honestly.
Tier 2: SipHash-2-4 (~0.05 μJ) on 250ms window aggregates.
Tier 3: HMAC-SHA-224/96-bit (~0.1 μJ) for BCISC command receipts.
Tier 4: SHA-256 (~80 μJ) for firmware updates only.

**BCISD-CR (GP-#1317) — Tri-sig:**
device_manufacturer_key + gp_platform + treating_institution_key (3 co-signers for highest-risk
neural devices vs. 2 co-signers for CIED/CGM).

## Page

/bci-chain in guardian-qs. Sidebar: "Medical Device Security" (rose) section.
4 tabs: 10 Inventions · Streaming Demo (BCIST sliding-window sim) · Stim Safety Gate (6-gate panel) · Receipts.

## Next free GP-#

1318
