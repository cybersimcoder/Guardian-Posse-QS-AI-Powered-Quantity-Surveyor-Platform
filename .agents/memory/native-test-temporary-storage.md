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

Installer fixtures that exercise chain-key provisioning must use the real
provisioner with temporary owner-only state and no inherited keys.

**Why:** Once the installer provisions its own session secret, appending a
second fixture value violates the ambiguity guard. Inherited workspace keys
can also make an otherwise isolated install fail or depend on real credentials.

**How to apply:** Replace a generated fixture value rather than appending a
duplicate. Keep the production ambiguity and private-file checks intact.

After a rebase, restore the frozen workspace dependency links before building,
then run release builds that generate shared inputs in sequence.

**Why:** A concurrent generator can change bytes captured by another build's
input fingerprint. The build correctly refuses to mark those outputs fresh.

**How to apply:** Finish the generators and web builds before verifying the
final API and bundle provenance. Never overwrite a failed freshness marker.
