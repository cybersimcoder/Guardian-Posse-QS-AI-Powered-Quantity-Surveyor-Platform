---
name: Compliance Posture Repository — VeriGate CRTA
description: VeriGate CRTA-anchored compliance doc integrity system with ECO change order workflow; SpiderClaw + OTComply evidence treated identically; GP sync via MARKETING_API_KEY.
---

## What was built

### API Route: `artifacts/api-server/src/routes/compliance-repo.ts`
Mounted at `/api/compliance-repo/*` in `routes/index.ts` (after pi-telemetry block).

**DB tables (auto-created on first request):**
- `compliance_doc_anchors` — one row per doc; stores content_hash, crta_tag, crta_root, crta_prev_tag, crta_serial, crta_receipt (JSONB), anchored_at, gp_synced, status
- `compliance_change_orders` — ECO workflow; states: pending → approved → (re-anchor executes) → executed | rejected

**CRTA receipt shape (compatible with VeriGate / OTComply / LECR chains):**
```
root    = SHA-256(docId | contentHash | anchoredAt)
tag     = HMAC-SHA256(root | anchoredAt | prevTag, CRTA_KEY)
prevTag = prior tag or "GENESIS"
CRTA_KEY = ADMIN_KEY ?? SESSION_SECRET ?? fallback
```

**Routes:**
- `GET  /docs` — list all anchored docs
- `POST /anchor` — admin: commit CRTA receipt (first time: no CO needed; re-anchor: approved CO required)
- `GET  /verify/:docId?content=` — re-derive root+tag to prove chain intact; optional content drift check
- `POST /drift-scan` — admin: re-verify all docs; marks broken ones status='drift'
- `POST /change-order` — any auth: request change order (pending)
- `GET  /change-orders` — list all change orders
- `PUT  /change-order/:id/approve` — admin: approve (enables re-anchor)
- `PUT  /change-order/:id/reject` — admin: reject
- `POST /sync-gp` — admin: POST unsynced receipts to gpcybersecurity.com/api/compliance-repo/ingest via MARKETING_API_KEY Bearer

**Admin check:** `x-admin-key` header === ADMIN_KEY, OR Clerk publicMetadata.role === "admin"/"superAdmin"

### Frontend: `artifacts/guardian-qs/src/pages/SpiderclawComplianceRepo.tsx`
- Route: `/spiderclaw-compliance-repo`
- Sidebar: "Posture Repository" under "AI Governance through Alignment" section (after "Compliance Portal")
- Two tabs: Repository (anchored docs list) + Change Orders (ECO workflow)
- Doc rows: source badge (SpiderClaw/OTComply/Manual), framework, truncated SHA-256, status pill (✓ Anchored / ⚠ Drift / Superseded), GP sync dot, timestamp, "View Receipt" drawer, "Change Order" button
- CRTA receipt drawer: shows full JSON receipt + derivation note
- Modals: Anchor Document (first-time or with CO ID), Change Order request
- Admin inline: approve/reject pending orders; "↑ Sync to GP" + "Drift Scan" header buttons
- Auto-refresh every 30 s

## Key design rules
- **Why:** No compliance doc should change without a traceable, admin-approved ECO gate — same discipline as PCM-CMII in nuclear/OT environments.
- **SpiderClaw = OTComply:** Both use identical CRTA anchoring; `doc_source` differentiates origin but the chain math is identical.
- **GP sync:** Uses `MARKETING_API_KEY` (env secret) — Bearer token to gpcybersecurity.com. If unreachable, receipts queue locally with `gp_synced=FALSE`.
- **Drift detection:** Re-derives root+tag from stored fields; any mismatch flags status='drift' without a new CO — tamper-evident.
