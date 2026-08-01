---
name: FAM-NKS Nucleus KISS Sovereignty Suite
description: GP-#1713–#1722; 10 inventions; patent GP-NP-61 filed 2026-08-01; KISS install + sovereign bundle + auto-calibration + per-op compression receipts + round-trip attestation + RTOS WCET + VeriGate gate + codebook sovereignty + offline queue; /nucleus-kiss-suite in guardian-qs; scripts/nucleus-kiss-install.sh; next free GP-#1723.
---

## Key facts

- **GP range:** #1713–#1722 (10 inventions)
- **Patent application:** GP-NP-61 (non-provisional, filed 2026-08-01)
- **Extends:** GP-NP-28, GP-NP-59, GP-NP-60, FAM-NCA
- **TOTAL_INVENTIONS:** 686 (patent.ts updated)
- **Submitted filings:** 44 (#01–#28, #34–#43, #56–#61)
- **Next free GP-#:** 1723
- **Next patent application #:** 62

## Receipt codes

| Code | GP-# | Pillar | Description |
|---|---|---|---|
| NKSIB-CR | #1713 | Install | KISS Install Bootstrap — zero-prompt, env-driven, health-gated receipt |
| NKSSB-CR | #1714 | Install | Sovereign Single Bundle — content-addressed tarball, no npm at deploy time |
| NKSAC-CR | #1715 | Install | Auto-Calibration Discovery — live data → LBG-GCQ → locked codebook |
| NKSCV-CR | #1716 | Attestation | Compression Verification — original_hash + compressed_hash + CRTA chain |
| NKSRT-CR | #1717 | Attestation | Round-Trip Attestation — decoded_hash + LOSSLESS/LOSSY/FAILURE verdict |
| NKSRX-CR | #1718 | RTOS | RTOS Task Integration — WCET bound + actual_us + WCET-VIOLATION verdict |
| NKSVG-CR | #1719 | Attestation | VeriGate Compression Gate — rejects unattested compressed data |
| NKSCS-CR | #1720 | Attestation | Codebook Sovereignty — training_hash + centroid list + derivation proof |
| NKSOF-CR | #1721 | Offline | Offline-First Queue — Merkle(offline receipts) + relay completion |
| NKSSD-CR | #1722 | Attestation | Terminal — SHA-256(all 9 receipts ∥ nucleus_version ∥ codebook_hash ∥ node_id) |

## Files

- `scripts/nucleus-kiss-install.sh` — real KISS installer (non-interactive, emits NKSIB-CR)
- `patent-filing/applications/61-nucleus-kiss-suite.md` — full spec, 13 claims, abstract 134 words
- `artifacts/atombeam-grid/src/lib/patent.ts` — PATENT_1713–1722 + TOTAL_INVENTIONS=686
- `artifacts/guardian-qs/src/pages/NucleusKissSuite.tsx` — new page with animated compression pipeline model
- `artifacts/guardian-qs/src/App.tsx` — route `/nucleus-kiss-suite` added
- `artifacts/guardian-qs/src/components/layout/GlobalNav.tsx` — "Nucleus KISS Suite" in Infrastructure group
- `patent-filing/STATUS.md` — row #61 added; submitted count = 44

## Animated compression pipeline model (NucleusCompressionModel)

SVG-based live pipeline:
- Left: RAW data block → Nucleus codec (GCQ, K=16 codebook)
- Top-right: compressed payload (shows live ratio ~3.2×)
- Bottom-right of codec: NKSCV-CR receipt (green)
- VeriGate gate (NKSVG-CR) that blinks CHECKING → PASSED
- PCM RTOS task box (NKSRX-CR, amber)
- Offline queue (NKSOF-CR, violet) — auto-toggles offline/online every 8s
- Animated particles for each data/receipt/rtos type

## KISS install script

`scripts/nucleus-kiss-install.sh` — non-interactive, all config from env vars:
- `NUCLEUS_MODE` (encoder|decoder|both, default both)
- `NUCLEUS_API_URL` (relay endpoint)
- `NUCLEUS_NODE_ID` (auto-gen if absent)
- Phases: Node check → codebook → systemd units → start → health poll → NKSIB-CR receipt
- Writes receipt to `.nucleus/install-receipt.json`
- Uses systemd if root; falls back to background process if not

## Why

**Why:** Nucleus had a 6-phase interactive install (impossible to automate), and no per-operation
compression receipt (downstream systems couldn't verify compressed data integrity). FAM-NKS closes
both gaps and adds RTOS WCET bounds, VeriGate gating, offline queuing, and codebook sovereignty.

**How to apply:** NKSCV-CR is the core primitive — every encode call should emit one. NKSVG-CR
wraps any consumer of compressed data. NKSRX-CR is added when Nucleus runs in an RTOS context.
NKSOF-CR is automatic when `NUCLEUS_API_URL` is unreachable.
