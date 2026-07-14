---
name: OT Compliance L2 page
description: /ot-compliance-l2 in atombeam-grid — Purdue zone map, firewall boundary review, segmentation checklist, CNTA receipt, GQS bridge.
---

## Architecture

**Data:** `src/lib/otComplianceL2.ts` — all data models + `issueCntaReceipt()` browser receipt
**Page:** `src/pages/OtComplianceL2.tsx` — full interactive page

## What it covers

| Section | Detail |
|---|---|
| Purdue Model | L0–L4 zones, L2 highlighted, hover for examples |
| Firewall 1 | L1↔L2 control network — 8 rules (3 critical DENY: RDP/SMB) |
| Firewall 2 | L2↔DMZ↔L3 — 8 rules (OPC DA DCOM deny, direct SQL deny, RDP deny) |
| Checklist | 10 items: ISA/IEC 62443 SR-5.1/5.2, NERC CIP-005/007, NIST 800-82 SC-7 |
| CNTA Receipt | PCM-OT-III live WebCrypto demo: INTACT/CHANGED/BREACH scenarios |
| GQS Bridge | 6 guardian-qs tools: CVSS, NIST-800-171, Port Risk, IP Classifier, PQC Inventory, HTTP Headers |

## Cross-artifact links
GQS tools use plain `<a href="/guardian-qs/calc/...">` (not wouter Link) — cross-artifact pattern.

**Why:** L2 is the most targeted OT zone; bridges PCM-OT-III CNTA receipt chain work to real compliance workflow in GQS.
