---
name: FAM-SCO Sovereign Composer Orchestration
description: 10-invention chain defining the Sovereign Composer — the non-trademarked orchestrating authority for white-label Change Orders and Software Agreements. GP-#1603–#1612. Includes SCOAG-CR enforcement, stage timeline, and brand guard for Sovereign Composer™ symbol.
---

# FAM-SCO — Sovereign Composer Orchestration

**GP range:** GP-#1603–#1612  
**Next free GP:** #1613  
**Page:** `/sovereign-composer` in guardian-qs (sidebar: "Sovereign Composer", Layers icon)  
**Hub section:** Inserted in hub.tsx between VSF section and DOE×BFS section — indigo/violet theme

## Key files

- **Frontend page:** `artifacts/guardian-qs/src/pages/SovereignComposer.tsx`
- **Route:** `artifacts/guardian-qs/src/App.tsx` — `/sovereign-composer`
- **API router:** `artifacts/api-server/src/routes/wlg.ts` (handles both WLG and SCO endpoints; registered in routes/index.ts)
- **WLG admin inbox:** `artifacts/guardian-qs/src/pages/WhiteLabelGovernance.tsx`

## API endpoints (all in wlg.ts)

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/sco/agreement-ack` | requireAuth | Check if current user has acked current agreement |
| POST | `/sco/agreement-ack` | requireAuth | Partner acknowledges agreement; issues SCOAG-CR receipt |
| POST | `/wlg/change-order` | none | Submit CO — **rejected with 409 SCOAG_HASH_MISMATCH if no ack on file** |
| GET | `/wlg/change-orders` | super admin | List all COs with `partner_has_ack` via LEFT JOIN on sco_agreement_acks |
| POST | `/wlg/change-order-approve` | super admin | Approve/deny; appends stage event + issues SCOSK-CR receipt |
| POST | `/wlg/advance-co-stage` | super admin | Advance approved CO: patch_issued → verified → archived |
| GET | `/wlg/change-order-status` | requireAuth | Partner's own COs with full stage_events timeline |

## DB tables

- **`wlg_change_orders`** — includes `stage_events JSONB DEFAULT '[]'` and `deployment_id`
- **`sco_agreement_acks`** — `(partner_email, agreement_version, agreement_hash, acked_at)`; unique on `(partner_email, agreement_version)`

## Agreement enforcement (SCOAG-CR)

- `AGREEMENT_VERSION = "1.0"`, `AGREEMENT_HASH = SHA-256("SCO-AGREEMENT|version=1.0|GP-FAM-SCO-SCOAG-CR|2026-08-01")`
- Both constants live at top of wlg.ts — bump version string to invalidate existing acks
- `POST /wlg/change-order` runs `hasActiveAck(email)` before insert; returns `{ code: "SCOAG_HASH_MISMATCH" }` on failure
- SovereignComposer.tsx modal shows **"Acknowledge Agreement" step (with AGREEMENT_SECTIONS accordion)** before the CO form whenever `hasAck === false`

## Stage timeline (task #702)

Stage events are stored as `JSONB` array on the CO row: `[{ stage, at, actor? }, ...]`

| Stage | Who records | Receipt |
|-------|-------------|---------|
| submitted | CO insert | SCOCO-CR |
| approved / denied | approve endpoint | SCOSK-CR |
| patch_issued | advance-co-stage | SCOPS-CR |
| verified | advance-co-stage | — |
| archived | advance-co-stage | — |

SovereignComposer.tsx `/sovereign-composer` page has a **"My Change Orders" section** (visible when logged in) with:
- 6-stage horizontal progress bar per CO (submitted → review → approved → patch → verified → archived)
- Stage dot colors, timestamps from `stage_events`, SCOPS-CR / SCOSK-CR receipt hashes inline
- Refresh button re-fetches `GET /wlg/change-order-status`
- The effect dep array includes `submitted` so the list reloads after a new CO is submitted

WLG admin inbox (`WhiteLabelGovernance.tsx`) shows a **SCOAG-CR ack badge** on each CO row:
- 🔴 "no SCOAG-CR ack" — partner never acknowledged the current agreement version
- 🟢 "SCOAG-CR acked" — `partner_has_ack = true` from LEFT JOIN in the admin query

## Brand guard (task #701)

`check-atombeam-brand.sh` now has a **second guard** for `Sovereign Composer™` (Unicode ™ U+2122 = `\342\204\242` in awk octals):
- Exemption annotation: `sovereign-composer-tm-ok`
- `test-atombeam-brand-guard.sh` tests 47–52 cover: violation detected, exemption passes, no-™ variant allowed, // comment ignored, /* */ block comment ignored
- All 52 tests pass ✅

## Concept

The "Sovereign Composer" is the non-trademarked orchestrating entity:
- ≠ "Sovereign Site Composer™" (FAM-VSF, a product)
- Manages CO lifecycle, Software Agreement binding, and full patch governance

## Software Agreement (§§ 1–6)

6 sections, each summary displayed in the ack modal:
1. Scope of License
2. Change Order Obligation
3. Governance Chain Preservation
4. Audit Access (72h window)
5. SLA Commitment (Standard 5d / Priority 2d / Emergency 24h)
6. Agreement Hash Binding (SCOAG_HASH_MISMATCH auto-rejects stale-ref COs)

## CO Lifecycle (7 stages)

Draft → Submitted → Under Review → Approved/Denied → Patch Issued → Verified → Archived

## Fusion formula

SCOGF-CR = HMAC-SHA256(K_partner, SCOID-CR ‖ SCOAG-CR ‖ SCOCO-CR ‖ SCOSK-CR ‖ SCOPS-CR ‖ SCOVF-CR ‖ SCOST-CR ‖ SCOAR-CR)

## Important distinction

- "Sovereign Composer" = this process authority (FAM-SCO, non-TM)
- "Sovereign Site Composer™" = FAM-VSF product (trademarked, separate)
- Never conflate; brand guard enforces the ™ boundary

**Why:** Partners needed a cryptographically-enforced record of the change process they agreed to. SCOAG-CR hash-binds the agreement text to every CO so neither party can claim scope ambiguity after onboarding.
