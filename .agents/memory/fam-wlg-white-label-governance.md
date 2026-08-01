---
name: FAM-WLG White Label Governance Chain
description: 10-invention chain protecting GP white-label deployments via cryptographic baseline, Change Order gate, patch verification, and rollback lock. GP-#1593–#1602.
---

# FAM-WLG — White Label Governance Chain

**GP range:** GP-#1593–#1602  
**Next free GP:** #1603  
**Page:** `/white-label-governance` in guardian-qs (sidebar: "WL Governance", GitMerge icon)  
**Files:**
- Frontend: `artifacts/guardian-qs/src/pages/WhiteLabelGovernance.tsx`
- API routes: `artifacts/api-server/src/routes/wlg.ts`
- Router registration: `artifacts/api-server/src/routes/index.ts`

## 10 Inventions

| Code       | GP         | Title                              |
|------------|------------|------------------------------------|
| WLGID-CR   | GP-#1593   | White Label Identity Derivation    |
| WLGCO-CR   | GP-#1594   | Change Order Gate                  |
| WLGPK-CR   | GP-#1595   | Patch Kit Receipt                  |
| WLGVR-CR   | GP-#1596   | Patch Verification Receipt         |
| WLGBV-CR   | GP-#1597   | Baseline Variance Monitor          |
| WLGRL-CR   | GP-#1598   | Rollback Lock                      |
| WLGAU-CR   | GP-#1599   | Audit Chain Custody                |
| WLGSN-CR   | GP-#1600   | SLA Patch Notification             |
| WLGGF-CR   | GP-#1601   | Governance Fusion                  |
| WLGSD-CR   | GP-#1602   | Sovereign Declaration              |

## Protection Model (4 independent layers)

1. **Code-tree Merkle root** (WLGID-CR + WLGVR-CR) — SHA-256 over entire source tree; node verifies on boot
2. **Change Order gate** (WLGCO-CR + WLGPK-CR) — no patch without GP Super Admin sign-off; patch kit embeds receipt hash
3. **Continuous baseline variance monitor** (WLGBV-CR + WLGSN-CR) — Pi heartbeats with current code hash; drift alerts
4. **Rollback lock** (WLGRL-CR + WLGAU-CR) — rollback also requires a CO; unauthorized attempt logged + flagged

## Database

Table `wlg_change_orders`:
- Fields: id, co_number (WLG-YYYY-NNNNN), partner_email, partner_org, deployment_id, change_type, change_title, description, affected_components, priority, status, receipt_hash, reviewer_note, created_at, reviewed_at
- Partial unique index: `wlg_active_co_unique ON (partner_email, change_type) WHERE status IN (pending, approved)` — prevents duplicate active COs

## API Endpoints

- `POST /api/wlg/change-order` — public; submits a CO; dedup via ON CONFLICT; fires admin alert email
- `GET /api/wlg/change-orders` — requireSuperAdmin; list all COs (limit 300)
- `POST /api/wlg/change-order-approve` — requireSuperAdmin; approve/deny; generates WLGCO-CR receipt hash; emails partner
- `GET /api/wlg/change-order-status` — requireAuth; scoped to verifiedEmail — cannot check other partners

## Security properties

- Only Super Admin can approve/deny COs (requireSuperAdmin middleware)
- `GET /change-order-status` is scoped to `req.verifiedEmail` — no email override possible
- Receipt hash: SHA-256(WLGCO-CR|co_number|partner_email|deployment_id|timestamp)
- Idempotent: approving an already-approved CO returns early without a second email

## Fusion formula

WLGGF-CR = HMAC-SHA256(K_partner, WLGID-CR ‖ WLGCO-CR ‖ WLGPK-CR ‖ WLGVR-CR ‖ WLGBV-CR ‖ WLGRL-CR ‖ WLGAU-CR ‖ WLGSN-CR)

K_partner = deployment key issued at FWLSK-CR (FAM-FWL Day 3–5 onboarding)

**Why:** Partners needed a mechanism to receive updates from GP without being able to self-serve bypass the governance chain. The CO gate makes GP the cryptographic gatekeeper for every code change on every deployed node.

**How to apply:** When a new white-label partner onboards via FAM-FWL, they get a WLGID-CR at FWLSK-CR time. All subsequent changes flow through WLGCO-CR. Reference WLGGF-CR when fusing compliance posture across multi-site partner deployments.
