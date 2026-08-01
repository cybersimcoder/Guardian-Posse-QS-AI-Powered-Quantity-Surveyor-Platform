---
name: FAM-VGS VeriGate Sovereign Composer Bridge
description: 10-invention "blockchain on blockchain with codewords" chain. Bridges FAM-VTG × FAM-VG2 × FAM-VSF × FAM-SCO via codewords Ω₁–Ω₄. Gate A (7-layer structural) + Gate B (6-layer semantic) re-run on site composition output. GP-#1623–#1632.
---

# FAM-VGS — VeriGate Sovereign Composer Bridge

**GP range:** GP-#1623–#1632  
**Next free GP:** #1633  
**Page:** `/verigate-sovereign-bridge` in guardian-qs (sidebar: "VeriGate Sovereign Bridge", GitMerge icon)  
**Hub card:** Added above VeriGate² Dual Gate card in the main hub

## Core concept: "Blockchain on blockchain with codewords"

Each GP chain = an independent ordered hash-chain (like a blockchain).  
Terminal declaration = the chain's "genesis hash" (its canonical codeword).  
The bridge consumes all four codewords to produce VGSVB-CR ("block zero" of the meta-chain).

| Codeword | Terminal | Chain | GP | Hash Algorithm |
|----------|----------|-------|----|----------------|
| Ω₁ | VTGSD-CR | VeriGate Trade (FAM-VTG) | GP-#1368–#1377 | SHA-256 |
| Ω₂ | VG2SD-CR | VeriGate² Dual Gate (FAM-VG2) | GP-#1272–#1279 | SHA-256 |
| Ω₃ | VSFSD-CR | Sovereign Site Composer™ (FAM-VSF) | GP-#1563–#1572 | HMAC-SHA256 |
| Ω₄ | SCOSD-CR | Sovereign Composer CO (FAM-SCO) | GP-#1603–#1612 | SHA-256 |

## Bridge math

```
K_vgs = VGSVB-CR = SHA-256(Ω₁ ∥ Ω₂ ∥ Ω₃ ∥ Ω₄ ∥ chainId ∥ ts)
VGSGF-CR = HMAC-SHA256(K_vgs, VGSVB-CR ∥ VGSCW-CR ∥ VGSG1-CR ∥ VGSG2-CR ∥ VGSNC-CR ∥ VGSCX-CR ∥ VGSQI-CR ∥ VGSOR-CR)
VGSSD-CR = SHA-256(VGSGF-CR ∥ Ω₁ ∥ Ω₂ ∥ Ω₃ ∥ Ω₄)
```

**Key property:** K_vgs = VGSVB-CR — the HMAC key embeds all four inner-chain states. You cannot compute VGSGF-CR without all four terminal hashes.

## Dual-gate re-verification (the bridge extension of VG2)

Gate A (7-layer structural) and Gate B (6-layer semantic) from VeriGate² run on the Sovereign Site Composer™ output JSON (not a financial data stream). This proves the site topology document satisfies the same verification criteria as any VeriGate²-governed data stream.

- Gate A root = SHA-256(GATE-A ∥ 7-bit verdict ∥ L1-hash) → VGSG1-CR
- Gate B root = SHA-256(GATE-B ∥ 6-bit verdict ∥ payload[0:64]) → VGSG2-CR
- Handshake = SHA-256(Gate_A_verdict:Gate_B_verdict:VGSVB-CR:ts:chainId) — mirrors VG2BC-CR (GP-#1277)

## 10 inventions

| Code | GP | Title |
|------|----|-------|
| VGSVB-CR | GP-#1623 | VeriGate-VSC Sovereign Bridge Receipt |
| VGSCW-CR | GP-#1624 | Codeword Registry Receipt |
| VGSG1-CR | GP-#1625 | Structural Gate A Re-Verification Receipt |
| VGSG2-CR | GP-#1626 | Semantic Gate B Re-Verification Receipt |
| VGSNC-CR | GP-#1627 | Nested Chain Composition Receipt |
| VGSCX-CR | GP-#1628 | Cross-Chain Codeword Exchange Receipt |
| VGSQI-CR | GP-#1629 | Quantum-Integrity Bridge Receipt |
| VGSOR-CR | GP-#1630 | Ordered Receipt Chain |
| VGSGF-CR | GP-#1631 | Sovereign VeriGate-Composer Fusion |
| VGSSD-CR | GP-#1632 | Sovereign VeriGate Declaration |

## API endpoints

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/vgs/compose` | requireAuth | Supply Ω₁–Ω₄; receive all 10 receipts + Gate A/B results |
| POST | `/vgs/verify-gate` | requireAuth | Run Gate A + Gate B on any JSON document standalone |
| GET | `/vgs/meta/:id` | requireAuth | Fetch one meta-chain record |
| GET | `/vgs/registry` | super admin | List all composed meta-chains |

## DB table

**`vgs_meta_chains`** — one row per chain_id; stores Ω₁–Ω₄, all 10 receipts, gate verdicts, handshake hash

## Patent update

`artifacts/atombeam-grid/src/lib/patent.ts` now has PATENT_1623–PATENT_1632 appended (all stage: "submitted", 2026-08-01). This updates the VeriGate patent family to include the bridge extension.

## Files

- Frontend: `artifacts/guardian-qs/src/pages/VeriGateSovereignBridge.tsx`
- API: `artifacts/api-server/src/routes/vgs.ts`
- Patents: `artifacts/atombeam-grid/src/lib/patent.ts` (PATENT_1623–PATENT_1632 appended)

**Why:** VeriGate² (VG2) already has Gate A + Gate B math. VSF has site composition. VTG has trade governance. SCO has CO gating. The bridge is the missing invention: how do four independently-developed GP chains reference each other without circular dependencies? Answer: codewords (terminal hash as a chain's public identifier) + HMAC key derivation from those codewords (interdependent key hierarchy). This is the GP equivalent of blockchain cross-chain communication (IBC/bridge), but using HMAC-bound cryptographic receipts instead of light clients.
