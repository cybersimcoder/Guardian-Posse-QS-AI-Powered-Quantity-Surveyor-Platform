---
name: FAM-WUP White Label Update Protocol
description: GP-#1683–#1692; KISS hub-to-Pi fleet update push; WUPSD-CR = SHA-256(WUPGF-CR∥bundleHash∥releaseId∥nodeId); next free GP-#1693
---

## FAM-WUP — White Label Update Protocol (GP-#1683–#1692)

**Built:** 2026-08-01 | **Next free GP:** #1693

### KISS design
- **Hub operator**: one form → "Publish Update" → done
- **Pi (end user)**: zero action. `update-checker.sh` runs in background from `start.sh` every 15 min
- **Apply sequence**: `/wup/check` poll → download token → `/wup/download/:id` → SHA-256 verify → backup → extract (no .env.offline, no logs) → systemd/launchd restart → health check → `/wup/ack`
- **Rollback**: automatic on health-check failure; reports `rolled_back` status
- **Security patches**: always auto-apply even when `AUTO_UPDATE=false`
- **Disable entirely**: set `DISABLE_AUTO_UPDATE=1` in environment before starting `start.sh`

### 10-receipt chain
```
WUPRL-CR → WUPBM-CR → WUPDS-CR → WUPNN-CR → WUPPI-CR → WUPVR-CR → WUPRD-CR → WUPAK-CR → WUPGF-CR → WUPSD-CR
```
WUPSD-CR = SHA-256(WUPGF-CR ∥ bundleHash ∥ releaseId ∥ nodeId)

### Files built
- `artifacts/api-server/src/routes/wup.ts` — 7 endpoints; `@workspace/db` + drizzle pattern; `"../middleware/security.js"` (NOT "auth.js")
- `artifacts/guardian-qs/src/pages/WhiteLabelUpdates.tsx` — hub dashboard
- `scripts/offline/update-checker.sh` — Pi polling loop (background from start.sh)
- `scripts/offline/apply-update.sh` — Pi apply script (download → verify → backup → extract → restart → ack)
- Both scripts `chmod +x`

### Integration points
- `scripts/offline/start.sh`: update-checker.sh launched after Guardian QS, before `wait` call. `UPDATE_CHECKER_PID` added to wait list.
- Route `/wup` registered in `artifacts/api-server/src/routes/index.ts`
- Sidebar: "Fleet Updates" (RefreshCw icon) between WL Governance and Sovereign Composer
- App.tsx: `/white-label-updates` route

### Bundle source
Uses existing `.pi-bundle-cache.tar.gz` (same as `GET /api/kojie/pi/dist-bundle`). The `POST /wup/release` endpoint reads the cache, computes SHA-256, seals receipts, and stores the path reference in DB. No separate build needed.

### DB tables
- `wup_releases`: id, version, update_type, notes, bundle_hash, bundle_size_kb, bundle_path, manifest_hash, operator, wl_id, published_at, 5 receipt columns
- `wup_node_states`: node_id (PK), wl_id, current_version, target_version, last_check_at, last_ack_at, ack_status, 5 receipt columns, ip_addr, hostname

### Key env vars (Pi .env.offline)
- `HUB_URL` — required; e.g. https://gpcybersecurity.com/api-server
- `NODE_ID` — unique Pi id; auto-generated from hostname+MAC if not set
- `WL_ID` — white-label deployment id (default "all")
- `GP_VERSION` — current version; bumped in .env.offline after successful apply
- `AUTO_UPDATE` — true (default) | false (non-security patches only)
- `UPDATE_CHECK_INTERVAL` — seconds between polls (default 900 = 15 min)
- `DISABLE_AUTO_UPDATE` — set to 1 to disable checker entirely (start.sh env)
- `GP_PORT` — port for health check in apply script (default 4000)

### wlg.ts merge artifact fixed
GET /sco/agreement-ack, POST /sco/agreement-ack, and GET /wlg/change-order-status all had triple-duplicate `scoagReceipt = createHash(...)` declarations. Fixed by keeping one per handler.

### wup.ts import gotchas
- DB: `import { db } from "@workspace/db"` + `import { sql } from "drizzle-orm"` — NOT `pool from "../db.js"`
- Auth: `import { requireAuth, requireSuperAdmin } from "../middleware/security.js"` — NOT "auth.js"
- Table creation: `void db.execute(sql\`CREATE TABLE IF NOT EXISTS...\`).catch(() => {})` at module top
