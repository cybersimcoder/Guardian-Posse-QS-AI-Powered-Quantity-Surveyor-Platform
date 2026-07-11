---
name: PCM Family K + L inventions
description: Ten new PCM invention proposals in two families — Family K (CMII bridge) and Family L (Zero Trust Architecture) — plus live WebCrypto chain demo.
---

## Family K — CI Integrity (CMII bridge)
6 inventions in `preparing` stage, all in `pcm-cmii.tsx` PROPOSALS array:
- CIA (PCM-CMII-I): CI Anchor — CRTA chain enrollment at first baseline
- BSR (PCM-CMII-II): Baseline Seal Receipt — Merkle root over all CI chain-heads at audit time
- ECP (PCM-CMII-III): Engineering Change Provenance — before/after CRTA pair per ECO
- SALA (PCM-CMII-IV): Status Accounting Ledger Attestation — append-only HMAC ledger
- MBCG (PCM-CMII-V): Multi-Baseline Consensus Gate — Merkle sync across baselines
- RMR (PCM-CMII-VI): Regulatory Mapping Receipt — citation bundle embedded in CRTA tag

## Family L — Zero Trust Architecture (NIST SP 800-207)
4 inventions in `preparing` stage:
- SPA (PCM-ZTA-I): Session Policy Anchor — access decision + policy version in CRTA chain
- MPR (PCM-ZTA-II): Micro-Perimeter Receipt — Merkle seal at PEP↔PDP boundary
- CVC (PCM-ZTA-III): Continuous Verification Chain — re-evaluation chain over session lifetime
- IAB (PCM-ZTA-IV): Identity Attestation Binding — OIDC assertion + PUF device key in CRTA receipt

## Live Chain Demo
The "Live Chain" tab in guardian-qs pcm-cmii page runs real WebCrypto HMAC-SHA-256 (no server):
- CIA → ECP_OPEN → ECP_APPROVE → BSR_SEAL → Verify (5 steps)
- Device key via `crypto.getRandomValues(32)` (simulates PCM-IV PUF seed per run)
- Honest scope label present: non-FIPS browser context, not real PUF hardware

## Regulatory matrix
pcm-cmii.tsx CMII_PRINCIPLES now has 5 columns: CMMC, NIST 800-53, ISO 27001, NERC CIP.
MatrixRow and InventionCard both render NERC CIP tags (orange color band).

**Why:** Family K/L inventions are NOT in patent.ts (still "preparing") — do not auto-increment the portfolio count until they flip to "submitted".
