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
