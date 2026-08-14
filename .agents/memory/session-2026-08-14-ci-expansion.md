---
name: CI expansion and enclave coverage — Aug 14 2026
description: 9 artifact suites in CI; 6 enclave smoke tests; hub-ta/status 404 fix; verify-hub-ports wired; About.tsx duplicate key fixed; Aug-14 cont #7 adds 6 new drift tests + brand-guard gp-mastery fix.
---

## CI test workflow now covers 9 artifact suites (was 6)

Added to `.replit` test workflow:
- `guardian-crm` — 4 smoke files (Dashboard, DealList, DealDetail, not-found)
- `kojie-talent-scout` — full `test:ci` (11 files, 31 tests)
- `kojie-tools` — 2 representative smoke files (About, AdminAnalytics)

Also expanded `ai-governance-evidence` from 1 to 5 files: +CmmcScoreCard, Home, CmmcEvidence, CmmcMonitor.

Final confirmed counts (all green):
- api-server: 592 files / 1974 tests
- guardian-qs: 2 / 6 | forward-plan-engine: 3 / 16 | ai-governance-evidence: 5 / 14
- verified-legal-ai: 1 / 1 | gp-mastery: 2 / 2 | guardian-crm: 4 / 4
- kojie-talent-scout: 11 / 31 | kojie-tools: 2 / 3

## 6 new enclave smoke tests (now 10/10 coverage)

Files added to `artifacts/api-server/src/enclave/`:
- `anchor-cli.smoke.test.ts`, `config.smoke.test.ts`, `securityEvents.smoke.test.ts`
- `routes.smoke.test.ts`, `enclaveBootstrap.smoke.test.ts`, `server.smoke.test.ts`

**Why:** Prior coverage was 4/10 implementation files. All 6 had side-effects or module-level calls needing careful mocking.
**Key mock pattern:** `isEnclaveOffline` must be mocked as `vi.fn(() => false)` — it's called at module level in enclaveBootstrap.ts, so mocking it as a plain boolean throws "is not a function".

## hub-ta/status live 404 fix

Added `GET /api/hub-ta/status` to `artifacts/api-server/src/routes/hub-token-authority.ts` (no admin auth required). Returns: `{ online, piCount, lastAuditAt, tablesReady }`. Called by `SovereignHubPage.tsx:125` for "Hub Connected" indicator. Updated smoke test to assert 10 routes (was 9).

## post-merge.sh additions this session

- `scripts/offline/test-verify-hub-ports.sh` — 13/13 pass, no live infra needed. Tests port-checker script logic with mocked output.
- Many others added in prior turn (see session summary in conversation memory).
- post-merge.sh now ends at line ~565 (was 557).

## Backlog sweep results

All 20 originally-listed PROPOSED tasks confirmed done. Specific confirmed:
- #374, #404, #488, #508, #553, #585, #590, #673, #745, #758, #808, #809, #814, #932, #1018 — all have implementation + tests.
- #148, #265, #275, #292, #419 — all have script coverage wired into post-merge.sh.

## Route coverage: 100%

All 300 api-server route files have a matching `.smoke.test.ts`. No orphan routes.

## Enclave bootstrap mock pattern (non-obvious)

When testing modules that call `vi.mock("./config.js")`, the `isEnclaveOffline`, `enclaveAllowlist`, and `enclaveInfo` exports must all be mocked as `vi.fn()` returning values — NOT plain values — because the real module calls them as functions at the top level.
