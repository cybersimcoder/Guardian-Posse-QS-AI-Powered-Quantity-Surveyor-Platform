---
name: FAM-AIR AI Intelligence Router
description: 10-invention AI routing chain where every inference decision, semantic match, quality gate, and SLA attestation is a GP receipt. AIRSD-CR embeds SPNSD-CR ∥ CRTA-CR — the mesh IS the AI governance layer. GP-#1643–#1652.
---

# FAM-AIR — AI Intelligence Router

**GP range:** GP-#1643–#1652  
**Next free GP:** #1653  
**Page:** `/sovereign-ai-router` in guardian-qs (sidebar: "AI Intelligence Router", Brain icon, under Sovereign Platform Network)  
**Hub weave:** Compact two-panel strip (AIR + SPN side by side) inserted between the AI Governer CTA section and the Sovereign Site Composer section

## Core concept: The mesh as the AI governance layer

AI inference requests routed through the SPN mesh with every routing decision as a cryptographic receipt. Routing and governance are architecturally inseparable.

## Terminal dependency

```
AIRSD-CR = SHA-256(AIRGF-CR ∥ SPNSD-CR ∥ CRTA-CR ∥ requestHash)
```

Both SPNSD-CR (sovereign mesh) and CRTA-CR (AI governance telemetry) are required inputs. Transitively binds Ω₁–Ω₄ via SPNSD-CR → VGSSD-CR.

## 10 inventions

| Code | GP | Title |
|------|----|-------|
| AIRDI-CR | #1643 | AI Routing Decision Receipt |
| AIRSM-CR | #1644 | AI Semantic Match Receipt (cosine ≥ 0.72) |
| AIRQA-CR | #1645 | AI Quality Attestation Receipt (PRODUCTION/EXPERIMENTAL/PROVISIONAL) |
| AIRMD-CR | #1646 | AI Model Dispatch Receipt (links MIA-CR) |
| AIRGV-CR | #1647 | AI Governance Verification Receipt (bridges CRTA-CR) |
| AIRLB-CR | #1648 | AI Load Balance Receipt (anti-concentration gate) |
| AIRFC-CR | #1649 | AI Failover Chain Receipt (max 3 failovers) |
| AIRRL-CR | #1650 | AI Response Latency Receipt (SLA attestation) |
| AIRGF-CR | #1651 | AI Intelligence Router Fusion Receipt (7-head HMAC) |
| AIRSD-CR | #1652 | AI Intelligence Router Declaration (terminal) |

## API endpoints

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/air/route` | requireAuth | Full 10-receipt inference routing chain |
| GET | `/air/registry` | super admin | List routed inferences |

## DB table

- **`air_inferences`** — one row per request_id; stores all 10 receipt hashes + SLA status

## Chain dependencies

- **SPNSD-CR** (FAM-SPN, GP-#1642) — mesh routing layer; AIRDI-CR embeds SPNPR-CR from active routing table
- **CRTA-CR** (AI Governance chain) — runtime telemetry; AIRGV-CR bridges the two chains
- **MIA-CR** (Model Identity Attestation) — AIRMD-CR requires model identity before dispatch

## Files

- Frontend: `artifacts/guardian-qs/src/pages/SovereignAiRouter.tsx`
- API: `artifacts/api-server/src/routes/air.ts`
- Router reg: `artifacts/api-server/src/routes/index.ts` (import + `router.use("/air", airRouter)`)
- Patents: `artifacts/atombeam-grid/src/lib/patent.ts` (PATENT_1643–1652 appended)
- Hub weave: `artifacts/guardian-qs/src/pages/hub.tsx` — two-panel strip before Sovereign Site Composer section

## Cross-links in SovereignAiRouter.tsx

4-card grid linking to: SPN (/sovereign-platform-network), VGS (/verigate-sovereign-bridge), AI Transparency (/ai-transparency), AI Governer (/ai-governer).

**Why the dual dependency matters:** A single AIRSD-CR proves to a FedRAMP/CMMC/EU AI Act auditor that the inference was (1) routed through an authenticated mesh, (2) run on an attested model, (3) governed by the AI transparency chain, and (4) met SLA. No separate lookups needed.
