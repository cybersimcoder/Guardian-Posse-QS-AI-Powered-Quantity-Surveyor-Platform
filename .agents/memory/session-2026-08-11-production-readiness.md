---
name: Session 2026-08-11 production readiness (continuation 10+)
description: Key decisions and pitfalls from the multi-session backlog push through the test suite
---

# Session State — 2026-08-11 (continuation 10+)

## Current Test Counts
- api-server test:ci: **471/471** test files, **1,519** individual assertions
- guardian-qs hub.smoke.test.tsx: **2/2**
- forward-plan-engine fleetStatusPanel + simulation.tablet: **9/9**
- verified-legal-ai vitest run: **41/41**
- guardian-qs full smoke sweep: **196 test files, 556 tests**

## Confirmed Backlog Tasks Already Satisfied (do NOT re-implement)
374, 419, 508, 553, 585, 590, 673, 745, 758, 808, 809, 814, 932, 265, 292, 404, 488, 148, 1018, 275, 29, 60, 61, 25, 144

## Key Test Additions This Session

### api-server — 110 new service module-integrity smoke tests
All services in `src/services/` now have smoke tests. Pattern: `import("./{name}.js")`, assert typeof===object and keys.length > 0.

### api-server — legalVerifyStabilityScheduler.test.ts (task #25)
- Result shape: `{ ran: boolean }` discriminated union (not `status`)
- `ran: true` → replayed/skipped/failed counts
- `ran: false` → reason: "inflight" | "error"
- Mock `./legalVerifyReplay.js` with `vi.mock()`

### verified-legal-ai — bundleVerify.test.ts (tasks #60, #61)
- `BundleVerifyReport` uses `ok` (not `valid`) and `BundleCheck.ok` (not `pass`)
- `verifyDisclosure` checks `bundle.leafPrefix/nodePrefix/root` — must build full VerifiableBundle fixture
- Must include `leafHash` on each DisclosureProof (not derived automatically)
- Malformed bundles throw rather than returning a graceful error — test accordingly

### forward-plan-engine — 2 new smoke tests
- `upgrades.smoke.test.tsx` — needs react-query mock (component uses useQueryClient)
- `simulation.smoke.test.tsx` — needs @/lib/api mock, recharts mock, useParams with `{ id: "1" }`

### slides-manifest drift guard (ref #932)
- `scripts/test-slides-manifest.sh` — already existed and passes
- `scripts/check-slides-manifest.sh` — new wrapper script created
- `slides-manifest` workflow configured

## Key Pitfalls (carry forward)

| Issue | Fix |
|---|---|
| `project/` subdir pages need `useSearch` in wouter mock | Always add `useSearch: () => ({})` |
| `ProjectToolLauncher` requires `tool` prop | Render with `<C tool="rwp" />` |
| `RoleLanding` reads role data from `@/lib/roleLandings` | Mock `getRoleBySlug` |
| FPE upgrades page uses useQueryClient | Must mock `@tanstack/react-query` |
| bundleVerify.ts uses `ok` not `valid` | BundleVerifyReport.ok, BundleCheck.ok |
| legalVerifyStabilityScheduler uses `ran` not `status` | StabilityTickResult.ran discriminated union |
| Service smoke tests for services with DB imports | Module-integrity-only (await import, check keys) |
| Slide deck packages don't have vitest | Use scripts/test-slides-manifest.sh shell script |
| GQS page test naming: project/foo.tsx → project-foo.smoke.test.tsx | Slash becomes dash |
