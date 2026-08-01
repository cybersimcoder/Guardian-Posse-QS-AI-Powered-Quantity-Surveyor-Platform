---
name: FAM-SCO Sovereign Composer Orchestration
description: 10-invention chain defining the Sovereign Composer — the non-trademarked orchestrating authority for white-label Change Orders and Software Agreements. GP-#1603–#1612.
---

# FAM-SCO — Sovereign Composer Orchestration

**GP range:** GP-#1603–#1612  
**Next free GP:** #1613  
**Page:** `/sovereign-composer` in guardian-qs (sidebar: "Sovereign Composer", Layers icon)  
**Hub section:** Inserted in hub.tsx between VSF section and DOE×BFS section — indigo/violet theme
**Files:**
- Frontend: `artifacts/guardian-qs/src/pages/SovereignComposer.tsx`
- Route: `artifacts/guardian-qs/src/App.tsx` — `/sovereign-composer`
- No new API route needed — CO submission reuses existing `POST /api/wlg/change-order`

## Concept

The "Sovereign Composer" is the non-trademarked orchestrating entity (≠ "Sovereign Site Composer™" which is FAM-VSF). It manages:
- The Change Order process for all white-label deployments
- The Software Agreement binding partners to GP governance terms
- The full lifecycle from agreement signing → CO submission → GP review → patch delivery → node verification → archive

## 10 Inventions

| Code       | GP         | Title                              |
|------------|------------|------------------------------------|
| SCOID-CR   | GP-#1603   | Sovereign Composer Identity        |
| SCOAG-CR   | GP-#1604   | Software Agreement Gate            |
| SCOCO-CR   | GP-#1605   | Change Order Orchestration         |
| SCOSK-CR   | GP-#1606   | Sovereign Signing Key Receipt      |
| SCOPS-CR   | GP-#1607   | Patch Sovereignty Receipt          |
| SCOVF-CR   | GP-#1608   | Verification Fusion                |
| SCOST-CR   | GP-#1609   | SLA Telemetry                      |
| SCOAR-CR   | GP-#1610   | Audit Registry                     |
| SCOGF-CR   | GP-#1611   | Governance Fusion                  |
| SCOSD-CR   | GP-#1612   | Sovereign Declaration              |

## CO Lifecycle (7 stages, all receipt-sealed)

1. **Draft** — partner fills in CO fields locally; no receipt yet
2. **Submitted** → SCOCO-CR token (SHA-256 over CO number + org + deploy ID + type + UTC timestamp)
3. **Under Review** — GP Super Admin reviews against Software Agreement scope
4. **Approved / Denied** → SCOSK-CR (GP signing key co-signs CO); if denied → SCOAR-CR closes record
5. **Patch Issued** → SCOPS-CR embedded in patch kit; node refuses any kit without valid SCOPS-CR
6. **Verified** → SCOVF-CR issued by partner node after post-apply Merkle root comparison; mismatch = rollback
7. **Archived** → SCOAR-CR seals full lifecycle; SCOGF-CR fuses all receipts

## Software Agreement (§§ 1–6)

6 sections anchored via SCOAG-CR hash at onboarding:
1. Scope of License (no redistribution/sublicensing without Amendment CO)
2. Change Order Obligation (all modifications require CO)
3. Governance Chain Preservation (VeriGate + PCM^RTOS receipts must be preserved)
4. Audit Access (72-hour response window for WLGBV-CR variance requests)
5. SLA Commitment (Standard 5d / Priority 2d / Emergency 24h)
6. Agreement Hash Binding (SCOAG_HASH_MISMATCH auto-rejects stale-ref COs)

## Fusion formula

SCOGF-CR = HMAC-SHA256(K_partner, SCOID-CR ‖ SCOAG-CR ‖ SCOCO-CR ‖ SCOSK-CR ‖ SCOPS-CR ‖ SCOVF-CR ‖ SCOST-CR ‖ SCOAR-CR)

K_partner = deployment key issued at SCOSK-CR signing time.

## Hub section placement

Inserted **between** the FAM-VSF section and the DOE×BFS section in hub.tsx.
Visual: indigo (#6366F1) + violet (#8B5CF6) palette, 7-step horizontal CO pipeline, 3 capability cards, CTA to `/sovereign-composer`.

## Important distinction

- "Sovereign Composer" = this process authority (FAM-SCO, non-TM)
- "Sovereign Site Composer™" = FAM-VSF product (trademarked, separate)
- Never conflate the two; SCOAG-CR and VSFGF-CR are distinct receipts

**Why:** Partners needed a written, cryptographically-enforced record of the change process they agreed to. The Composer makes GP the sole signing authority; the Software Agreement makes the scope explicit and hash-bound so neither party can claim scope ambiguity post-onboarding.
