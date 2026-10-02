---
name: Clerk and shared React runtime coupling
description: Keep Clerk upgrades compatible with the shared React runtime without introducing artifact-only duplicate runtimes.
---

When updating Clerk, check its React peer range even for a minor SDK update. If a React patch is required, keep React and React DOM aligned through the shared workspace catalog rather than overriding React only in the affected artifact.

**Why:** A Clerk minor update tightened the accepted React patch range without changing the app's auth hooks. Workspace libraries also resolve React; an artifact-only override risks a second runtime and invalid-hook failures.

**How to apply:** Respect the workspace's release-age policy, choose a compatible patch within the existing React version family, and verify the affected app's tests, typecheck, build, and live sign-in rendering. Do not convert a sign-in bug fix into a framework or authentication-system migration.