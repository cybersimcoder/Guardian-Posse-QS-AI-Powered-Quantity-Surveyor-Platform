---
name: FAM-SPN Sovereign Platform Network
description: 10-invention mesh network where every routing edge, heartbeat, and federation event is a GP receipt. SPNSD-CR embeds VGSSD-CR — the network cannot be declared without the VGS bridge. GP-#1633–#1642.
---

# FAM-SPN — Sovereign Platform Network

**GP range:** GP-#1633–#1642  
**Next free GP:** #1643  
**Page:** `/sovereign-platform-network` in guardian-qs (sidebar: "Sovereign Platform Network", Network icon)  
**Hub:** Woven into the Sovereign Site Composer™ section (VGS+SPN callout strip) and as a standalone two-column narrative section before "Book a call"

## Core concept: Receipt-native mesh networking

Every structural element of the mesh is a GP receipt:
- Each node registration = SPNMR-CR
- Each routing table entry = SPNPR-CR  
- Each heartbeat = SPNHB-CR (PoW liveness)
- Each multi-hop path = SPNRC-CR
- Each cross-org federation event = SPNFC-CR

## Terminal dependency on VGS

```
SPNSD-CR = SHA-256(SPNGF-CR ∥ VGSSD-CR ∥ meshRoot ∥ siteCount)
```

SPNSD-CR includes VGSSD-CR as a literal field. This is the "meta-meta-chain" property:
- SPN embeds VGS (VGSSD-CR)
- VGS embeds VTG × VG2 × VSF × SCO (Ω₁–Ω₄)
- Therefore SPNSD-CR transitively binds all four inner-chain codewords

## 10 inventions

| Code | GP | Title |
|------|----|-------|
| SPNDI-CR | #1633 | Sovereign Platform Discovery Inventory Receipt |
| SPNMR-CR | #1634 | Mesh Registration Receipt |
| SPNPR-CR | #1635 | Peer Route Receipt |
| SPNCW-CR | #1636 | Cross-Chain Codeword Routing Receipt (includes VGSSD-CR as parent_receipt) |
| SPNHB-CR | #1637 | Liveness Heartbeat Receipt (PoW, ACTIVE→DEGRADED→REVOKED ladder) |
| SPNRC-CR | #1638 | Route Certificate Receipt (max 7 hops) |
| SPNFC-CR | #1639 | Federated Chain Receipt (dual co-signature, topology concealment) |
| SPNRL-CR | #1640 | Receipt Relay Receipt |
| SPNGF-CR | #1641 | Sovereign Platform Fusion Receipt |
| SPNSD-CR | #1642 | Sovereign Platform Network Declaration |

## API endpoints

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/spn/discover` | requireAuth | SPNDI-CR → SPNMR-CR enrollment; returns all 10 receipts |
| GET | `/spn/nodes` | requireAuth | List active mesh nodes |
| POST | `/spn/heartbeat` | requireAuth | SPNHB-CR liveness attestation |
| GET | `/spn/registry` | super admin | Full SPN chain registry |

## DB tables

- **`spn_nodes`** — one row per site_id; stores all enrollment receipts + status/heartbeat state
- **`spn_heartbeats`** — append-only heartbeat log

## DB import pattern

Uses `db` from `@workspace/db` and `sql` from `drizzle-orm` — NOT `pool` from `../db.js` (that module does not exist in this codebase).

## Cross-site links added

- **guardian-qs hub.tsx**: VGS+SPN two-panel callout strip woven into VSF section; SPN two-column narrative section before "Book a call"
- **verified-legal-ai GovernerBridge.tsx**: GP Innovation Suite footer (VGS Bridge + SLI + Guardian QS hub)
- **ai-governance-evidence Primitives.tsx**: "These primitives power GP receipt chains" 4-card grid (QS hub + VG2 + SPN + ARCS)

## Files

- Frontend: `artifacts/guardian-qs/src/pages/SovereignPlatformNetwork.tsx`
- API: `artifacts/api-server/src/routes/spn.ts`
- Patents: `artifacts/atombeam-grid/src/lib/patent.ts` (PATENT_1633–1642 appended)

**Why the VGS dependency matters:** Any audit of the platform network automatically pulls in the full VGS bridge codeword lattice (Ω₁–Ω₄). A single SPNSD-CR is sufficient for a FedRAMP or CMMC auditor to verify the entire platform governance stack — no need to trace individual inner chains.
