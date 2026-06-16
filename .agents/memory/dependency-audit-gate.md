---
name: Dependency-advisory CI gate
description: Honest design + boundaries of the atombeam-grid security gate (pnpm audit baseline+threshold) and how it maps to the readiness model.
---

# Dependency-advisory CI gate

The "wire up the periodic scan" / `ci-gated-scan` work resolves to a **dependency-advisory gate only**, because that is the only genuinely shell-runnable scanner here.

**Rule:** only `pnpm audit` is a real CLI/CI-blockable gate. SAST and dataflow scanning are agent-only tool callbacks (code_execution), NOT shell commands — never claim they are CI-gated. "Periodic" is CI/operator-owned (a GitHub Actions schedule that only runs if the repo's CI is enabled).

**Why:** STRICT-HONESTY posture; claiming a full CI-gated SAST/dataflow gate would overclaim a capability that does not exist as a shell command.

**How to apply:**
- The gate lives in `@workspace/scripts` (`security:audit` / `security:audit:baseline`), runs `pnpm audit --json` at the workspace root, threshold default `high` (override `SECURITY_AUDIT_LEVEL`).
- It passes against a committed, time-boxed **baseline** (`security/audit-allowlist.json`) of currently-known advisories. The baseline is **tracked debt, NOT a safety determination** — never reword it to imply the advisories are unexploitable. A passing gate means only "no NEW, un-triaged high/critical dependency risk."
- `--update-baseline` IS the review action: it stamps `reviewedAt`=today and **refreshes** `expires` (90d), preserving `addedAt` (first-seen). Do not make it preserve a stale `expires`, or an expired-but-still-present advisory dead-ends the gate (it can never pass and can't be renewed via the tool). This was a real bug caught in review.
- Readiness model: gate is a published machine artifact `machine-dep-audit-gate`; `ci-gated-scan` stays `missing` (rescoped to SAST/dataflow + scored RA program); RA stays **L2** — a scan gate is not a scored, org-owned risk-assessment program, so it does not promote a rung. After any readiness.ts edit, re-run `gen:oscal` (see oscal-export-honesty).

## Remediation gotchas (shrinking the baseline)

When patching fixable advisories via `pnpm-workspace.yaml` overrides, prefer **same-major range-keyed** overrides so you never silently jump a major: e.g. `'form-data@<2.5.6': ^2.5.6` AND `'form-data@>=4.0.0 <4.0.6': ^4.0.6` (two ranges, both consumers stay on their major); `'ws@>=8.0.0 <8.21.0': ^8.21.0` (bare `<8.21.0` would also drag a 7.x consumer to 8). Bare blanket overrides are only safe when a single major is present.

**vitest's transitive `vite` is NOT catalog-governed.** Bumping the catalog `vite` pin fixes frontend artifacts but api-server (no declared vite) still pulls a vulnerable `vite` via `vitest > vite-node`. Needed a separate targeted override `'vite@>=7.0.0 <7.3.5': ^7.3.5` to clear it (range-scoped to leave the unrelated vite-5 consumer alone).

**`@vitest/ui` must move in lockstep with `vitest` major** — a vitest 2→3 bump leaves a stranded `@vitest/ui@^2` declaration (was in guardian-qs); bump both.

**Permanent vs temporary debt:** `xlsx` (SheetJS) has **no npm-registry fix** (advisory `patched: <0.0.0`, project moved off npm) → it stays baselined indefinitely, not a TODO. `electron`/`tar` advisories live only in `desktop/field-toolkit` (electron-builder), which is **not part of the deployed grid/api surface** → baselined as desktop-only scope, not grid risk. After remediation the baseline went 26→12 (only those three packages remain).

**Why:** STRICT-HONESTY — a green gate must mean "no NEW risk," and the residual baseline must be genuinely-unfixable or out-of-deployment-scope debt, with the distinction (no-upstream-fix vs desktop-only) explained in the readiness narrative, not buried.
