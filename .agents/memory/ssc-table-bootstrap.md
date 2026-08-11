---
name: SSC runtime-bootstrapped table pattern
description: ssc_bundle_access_requests is bootstrapped at import time (not drizzle schema); tests need to await the exported promise.
---

## Rule
`ssc.ts` creates `ssc_bundle_access_requests` via a fire-and-forget `db.execute()` chain at module import time.
Tests that seed or query this table must `await sscTableReady` in a `beforeAll` — otherwise the test runs before the table exists.

## Why
The ephemeral test DB is built from the drizzle schema push, which does NOT include this table (it's runtime-only).
Without `await sscTableReady`, the INSERT in test setup races the async creation and hits "relation does not exist".

## How to apply
- `ssc.ts` exports `sscTableReady: Promise<void>`
- Any test that touches `ssc_bundle_access_requests` directly must import `sscTableReady` and call `beforeAll(async () => { await sscTableReady; })`
- Other runtime-bootstrapped tables (e.g. `sco_agreement_acks`, `wlg_change_orders`) use the same inline bootstrap pattern; if tests are added for those, apply the same fix.
