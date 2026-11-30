---
name: Jacob unified product release
description: User direction for one Jacob experience and reduced customer-facing signing burden.
---

The user now wants actual consolidation into one simple Jacob application/codebase, using the Guardian Hub tabs and their destination pages as the reference. Jacob is the entry point, not merely a launcher for separate apps. Preserve the actual page information, actions, calculations, integrations and permissions as modular internals.

**Why:** The user is preparing signing and cloud deployment, considers ten separately signed applications too burdensome, and explicitly directed a strong consolidation attempt even though it changes the previous incremental approach.

**How to apply:** Consolidate the active frontend and common experience rather than adding more cross-app launch links. Keep recoverable compatibility paths while migrating real implementations. Distinguish one frontend codebase from native signing requirements; this direction does not authorize signing, publishing, customer-data migration or changes to working native installations.

Do not automatically adopt legacy unscoped browser drafts into the unified Jacob entry. Preserve the original import tools until an account-bound migration is separately reviewed.

**Why:** A shared browser draft can belong to a different signed-in account or workflow. Unifying navigation does not establish ownership of imported material, and preserving existing integrations does not require silent cross-account reuse.

**How to apply:** Require attributable inputs and explicit review before carrying legacy browser material into a new project or identity.

Legacy module credential globals can survive SPA unmounting; clearing query
caches alone does not reset them. However, a transient null SDK session is not
proof that remote sign-out has finished.

**Why:** Immediate document navigation on the null-session event interrupted
real SDK sign-out. Browser verification succeeded after allowing revocation
and its configured redirect to finish.

**How to apply:** Clear caches promptly, retain the last verified session across
transient null states, and reset dormant credentials on a different verified
session without interrupting first sign-in or sign-out. Do not infer native
identity compatibility from hosted-session testing.

Compatibility source symlinks do not preserve the apparent directory for
relative imports inside a relocated module.

**Why:** Node and Vite resolved the canonical source location; legacy feature
suites then failed on sibling test imports even though the unified frontend
built successfully.

**How to apply:** Review cross-module relative imports against their real source
locations and run the retained feature suites, including standalone Node tests.
A production build does not exercise test-only imports.

Run the Grid export producer before the unified frontend consumers.

**Why:** Grid exports update canonical shared source/public bytes, including
generation metadata. Running that producer after Jacob compiled immediately
invalidated Jacob's exact-input build provenance.

**How to apply:** Keep producer-before-consumer order in both release and
validation preparation. Preserve the byte-hash guard; do not exclude changing
inputs or refresh historical acceptance pins to conceal a stale build.
