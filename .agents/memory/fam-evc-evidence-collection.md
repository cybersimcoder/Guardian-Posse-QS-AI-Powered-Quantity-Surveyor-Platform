---
name: FAM-EVC Evidence Collection Chain
description: GP-#1448–#1457; Evidence Collector page in ai-governance-evidence; 10 invention routes appended to otcomply-intelligence.ts
---

## GP Range
GP-#1448–#1457. Next free: **GP-#1458**.

## Receipts
| ID | GP | Route | Auth |
|---|---|---|---|
| EVCC-CR | #1448 | POST /otcomply/intelligence/evidence/capture | requireAuth + requireAdmin |
| EVFD-CR | #1449 | GET  /otcomply/intelligence/evidence/feed | public |
| EVHL-CR | #1450 | GET  /otcomply/intelligence/evidence/health | public |
| EVGP-CR | #1451 | GET  /otcomply/intelligence/evidence/gaps | public |
| EVSS-CR | #1452 | POST /otcomply/intelligence/evidence/snapshot | requireAuth + requireAdmin |
| EVPK-CR | #1453 | GET  /otcomply/intelligence/evidence/pack | requireAuth + requireAdmin |
| EVSF-CR | #1454 | GET  /otcomply/intelligence/evidence/search | public |
| EVTL-CR | #1455 | GET  /otcomply/intelligence/evidence/timeline/:controlId | public |
| EVDS-CR | #1456 | GET  /otcomply/intelligence/evidence/display-spec | public |
| EVCR-SD | #1457 | GET  /otcomply/intelligence/evidence/chain-declaration | public |

## Storage
File: `~/.local/state/otcomply-intelligence/evidence-captures.json` (max 2000 entries)
File: `~/.local/state/otcomply-intelligence/evidence-snapshots.json` (max 200 entries)
Chain state: `evccPrevTag`, `evssPrevTag` in module scope, loaded at startup.

## Frontend
- Page: `artifacts/ai-governance-evidence/src/pages/Collect.tsx`
- Route: `/collect` (added to App.tsx)
- Nav: "Collect" with Zap icon (added to Navigation.tsx)
- Three-panel layout: Evidence Feed (left) · Quick Capture (middle) · Gap Patrol (right)
- Health ring shows % of 110 controls covered in last 90 days
- Family sparklines in feed footer (click to filter by family)
- Gap Patrol threshold: 30 days; click any gap → pre-fills control input
- Author persisted to localStorage under key `evc-author`
- Feed auto-refreshes every 20s

**Why:** Evidence capture needed to be sub-5-second friction; control autocomplete, gap pre-fill, and author persistence eliminate the three biggest slow-downs in audit prep.
