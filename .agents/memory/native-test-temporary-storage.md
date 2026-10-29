---
name: Native test temporary storage
description: Real free-space guards and ancestor pnpm workspaces can invalidate otherwise isolated native installer fixtures.
---

Keep package-manager fixture directories outside any existing pnpm workspace,
and distinguish free space on the temporary filesystem from workspace space.

**Why:** The workspace volume had ample free space while the container's
temporary/home filesystem was capped below the native source-staging guard's
minimum. Moving all temporary fixtures beneath the monorepo satisfied the
space guard but caused pnpm to discover the ancestor workspace instead of
producing the fixture's own lockfile.

**How to apply:** Check both filesystem capacity and workspace ancestry before
running these fixtures. Use an adequately sized temporary directory outside a
workspace when available. Do not weaken the production disk-space guard or
claim the full local gate passed when environmental prerequisites blocked it;
retain clean-runner CI results separately from individual compilation results.
