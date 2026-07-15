---
name: PCM Lifecycle Evidence Spine family
description: LES architecture (GP-#322) + four sub-inventions (CPR/WPR/PBC/CTR) binding all guardian-qs modules into one cross-platform hash spine.
---

# PCM Lifecycle Evidence Spine — GP-#322–#326

## The family

| Patent | PCM | Abbr | Name | Source Module |
|---|---|---|---|---|
| GP-#322 | PCM-CCIX   | LES | Lifecycle Evidence Spine        | Cross-module architecture |
| GP-#323 | PCM-CCX    | CPR | Calculator Provenance Receipt   | /calc/* (DCGL/ALARA/EVM) |
| GP-#324 | PCM-CCXI   | WPR | Work Permit Receipt Chain       | /projects/:id/rwp |
| GP-#325 | PCM-CCXII  | PBC | PSDAR Budget Chain              | /psdar-builder, /ltp-builder |
| GP-#326 | PCM-CCXIII | CTR | Compliance Trail Receipt        | /projects/:id/compliance-trail |

**Next free: GP-#333 · PCM-CCXX**

## Drone-Maritime Chain (GP-#330–#332)

| Patent | PCM | Abbr | Name | Key novel claim |
|---|---|---|---|---|
| GP-#330 | PCM-CCXVII | ASEFR | Air-Sea Evidence Fusion Receipt     | Drone sensor position + target vessel AIS MMSI + violation evidence in one HMAC — closes two-chain prosecution gap |
| GP-#331 | PCM-CCXVIII | VLDAR | Vessel-Launched Drone Auth Receipt  | Vessel MMSI as C2 root; comms-loss ROE inheritance; autonomous action accountability; ICAO+COLREGS+SOLAS binding |
| GP-#332 | PCM-CCXIX  | MEZDR | Maritime Exclusion Zone Drone Receipt | Maritime authority (not FAA) as zone declaring entity; temporal zone validity; observation chain inside zone |

Routes in atombeam-grid:
- `/air-sea-evidence-fusion` — ASEFR
- `/vessel-launched-drone-auth` — VLDAR
- `/maritime-exclusion-zone-drone` — MEZDR

All three wired under "Drone & UAS" section in Header.tsx.
Companion inventions already live: VRC/SCR (GP-#289/#290) in MaritimeMeshRelay covers drone→vessel relay with AIS cross-validation.

## Distributed Trust Chain family (GP-#327–#329)

| Patent | PCM | Abbr | Name | Key novel claim |
|---|---|---|---|---|
| GP-#327 | PCM-CCXIV | DRAR | Data Release Authorization Receipt | Bilateral HMAC — both releasing + receiving authority bound before first data flow |
| GP-#328 | PCM-CCXV  | CLI  | Cross-site Lineage Imprint           | DRAR head is root anchor of lineage — authorization and lineage are one chain |
| GP-#329 | PCM-CCXVI | CSNR | Cross-Spine Normalization Receipt    | Each site commits peer_spine_head to own spine — mutual attestation without shared infrastructure |

Routes in atombeam-grid:
- `/data-release-authorization` — DRAR
- `/cross-site-lineage-imprint` — CLI
- `/cross-spine-normalization` — CSNR

All four (WPR+DRAR+CLI+CSNR) wired under "Nuclear D&D Compliance" section in Header.tsx.

## Key files
- `artifacts/atombeam-grid/src/pages/LifecycleEvidenceSpine.tsx` — full invention spec page
- `artifacts/guardian-qs/src/pages/project/pcm-spine.tsx` — live WebCrypto browser demo
- Route in atombeam-grid: `/lifecycle-evidence-spine`
- Route in guardian-qs: `/projects/:id/pcm-spine` (behind PaywallGate, same as all project sub-pages)
- Header.tsx entry: under "Nuclear D&D Compliance" section in chains tab, starred (★)

## Core invention

spine_head = SHA-256(event_type ∥ prev_spine_head ∥ event_type_head ∥ payload_hash ∥ spine_seq ∥ issued_at)

All five event types (CALC/PERMIT/BUDGET/FINDING/SURVEY) share one monotonic spine_seq per project.
Cross-type temporal ordering is cryptographically preserved — PERMIT at seq=47 is provably before SURVEY at seq=51.

**Why:** guardian-qs has 263+ calculators, 30+ project sub-pages, PSDAR/LTP builders, compliance trail — all siloed.
No existing nuclear PM system binds these into a single verifiable sequence. LES is the architecture that makes the sub-inventions coherent.

**How to apply:** when adding a new guardian-qs module that generates safety-critical outputs, add a new event type to the LES taxonomy (a new sub-invention filing). The spine constructor pattern is invariant: always bind prev_spine_head + payload_hash + monotonic seq.
