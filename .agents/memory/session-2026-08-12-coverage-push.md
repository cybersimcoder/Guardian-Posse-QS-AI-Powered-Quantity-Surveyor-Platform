---
name: Coverage push 2026-08-12
description: GlobalNav offsetWidth fix, FleetDeployTab tab-navigation fixes, guardian-qs lib+component smoke tests batch
---

## Key lessons from this session

### GlobalNav jsdom overflow layout
**Rule:** When `offsetWidth` returns 0 for ALL elements (default jsdom), the GlobalNav overflow calculation sets `overflowStart = 0`, making `visibleMenus = []`. All dropdown buttons become invisible.

**Fix:** `test-setup.ts` stubs `HTMLElement.prototype.offsetWidth` with element-type-aware defaults:
- `div/nav/section/main` → 2000px (container)
- `button` → 80px
- `a` → 90px
- `span/img/svg` → 24px

**Why:** This makes `available = 2000 - 90 - 2 - 80 - 2 = 1826px` and 8 menus × (80+2) = 656px < 1826 so all menus are visible.

### FleetDeployTab node table is behind "Nodes" sub-tab
**Rule:** The node table, topology banner, inline badge, and all node-related DOM content in `FleetDeployTab` are ONLY rendered when `subTab === "nodes"`. The component defaults to the "install" tab.

**Fix pattern for ALL FleetDeployTab tests:**
```js
function switchToNodesTab() {
  const btns = screen.getAllByRole("button", { name: /Nodes/i });
  fireEvent.click(btns[0]);  // use getAllByRole — badge text creates a second match
}

render(<FleetDeployTab {...BASE_PROPS} />);
switchToNodesTab();
await waitFor(() => { ... }, { timeout: 3000 });
```

**Why:** `getByRole("button", { name: /Nodes/i })` throws "found multiple" because the Nodes tab button contains badge text (node count) which also matches /Nodes/i in accessible name computation. Use `getAllByRole(...)[0]`.

### aiConfig drift test exemptions
File: `artifacts/guardian-qs/eslint-rules/ai-panel-shared.mjs` — `KNOWN_NON_AI_FALSE_POSITIVES` dict.
Add an entry when a page calls `/api/` but NOT an AI inference endpoint (e.g. CRUD, fleet-status, loot-captures).

## Test counts after this session (2026-08-12)

| Suite | Files | Tests |
|---|---|---|
| api-server | 532 | 1580 |
| guardian-qs pages | 210 | 940 |
| guardian-qs components | 77 | 153 |
| guardian-qs lib | 34 | 162 |
| guardian-qs TOTAL | 333 | 1345 |
| forward-plan-engine | 19 | 68 |
| verified-legal-ai | 18 | 54 |
| guardian-crm | 33 | 74 |
| atombeam-grid | 305 | 340 |
| kojie-tools | 356 | 357 |
| kojie-talent-scout | 10 | 10 |
| ai-governance-evidence | 22 | 84 |

## Files added this session
- `artifacts/guardian-qs/src/test-setup.ts` — added element-type-aware `offsetWidth` stub (+20 lines)
- `artifacts/guardian-qs/src/components/FleetDeployTab.tsx` — added `data-testid="hub-service-badge"` to badge span
- `artifacts/guardian-qs/src/components/__tests__/FleetDeployTab.topologyBanner.test.tsx` — fixed (Nodes tab nav)
- `artifacts/guardian-qs/src/components/__tests__/FleetDeployTab.meshFallback.test.tsx` — fixed (Nodes tab nav)
- `artifacts/guardian-qs/src/components/__tests__/FleetDeployTab.inlineBadge.test.tsx` — fixed (Nodes tab nav)
- `artifacts/guardian-qs/src/lib/__tests__/*.smoke.test.ts` — 29 new lib smoke tests
- `artifacts/guardian-qs/src/components/__tests__/*.smoke.test.tsx` — 32 new component smoke tests
- `artifacts/guardian-qs/eslint-rules/ai-panel-shared.mjs` — added LootCaptures.tsx exemption
- `scripts/test-install-windows-derivation-sync.sh` — new drift guard
