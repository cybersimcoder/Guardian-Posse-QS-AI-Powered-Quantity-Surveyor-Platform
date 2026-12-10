---
name: Sovereign release integrity generation
description: Release-order rule for keeping the Sovereign Package trust root aligned with production build outputs.
---

Regenerate the Sovereign Package delivered-file integrity inventory after the final API, governed SDK, and AI Governance Evidence production builds. Treat any build-input, delivered-file, or trust-root drift as a release blocker rather than bypassing verification. Keep generated runtime files in one authoritative inventory; component records must not duplicate their hashes.

**Why:** Content-hashed frontend and API filenames change during production builds. A stale inventory can reference deleted chunks or even preserve an invalid compiled import after source is fixed. Duplicate declarations can disagree with the authoritative inventory, and an offline archive can boot-fail if runtime-loaded manifest data is omitted.

**How to apply:** Use one ordered release build: SDK, governed web, API, build-input fingerprint, delivered-file inventory, trust-root drift check, production readiness boot, then archive inspection. Include runtime-loaded governance data in offline packages. Re-evaluate on-disk archive freshness after every completed build rather than retaining a resolved in-memory build promise.

Release-build package selectors must fail if no package matches.

**Why:** pnpm can return success for a nonexistent filtered package, silently
skipping its build while later release steps continue with old outputs.

**How to apply:** Verify the package's actual name and use
`pnpm --fail-if-no-match --filter <package> run build` in release chains.
Do not generate the shared inventory concurrently with any build that clears
or rewrites its inputs.

After syncing to a newer baseline, rebuild workspace TypeScript declarations
before generating API and Pi frontend provenance. Keep the generated Grid
source inputs produced by the build until its provenance has been validated.

**Why:** Rebuilt declarations and restored Grid source exports can invalidate
otherwise successful output fingerprints, leaving the Pi bundle at HTTP 503.

After a rebase, accepting an incoming generated inventory does not establish
that this workspace's retained build outputs match it. Revalidate the merged
source and local output graph before reusing any pre-rebase delivery result.

**Why:** Concurrent repairs can supply a newer, valid source inventory while
the local API and Pi frontends still contain outputs compiled from the older
tree. Hand-merging hashes or copying freshness markers would hide that mismatch.

**How to apply:** Preserve incoming generated evidence during conflict
resolution, rebuild affected outputs from the merged inputs, and regenerate
checksums only after their producing builds finish. Retain unchanged generated
document companions rather than regenerating them merely to change timestamps.
Task completion can sync newly merged work before running validation. If the
Pi bundle endpoint starts rejecting a build that passed preflight, compare the
task's new base and reverify the frontend provenance before rebuilding the API
or changing the guard.

Check the compiled copies of the inventory and trust-root manifest against
the generated source copies. A workspace boot can prefer the source copies
and hide stale metadata that will be used when the compiled API is moved
without its source tree. Publish neither copy as evidence of release signing.

Finish shared-library declaration generation before starting provenance-tracked
Pi frontend builds. Do not run a library rebuild concurrently with those builds.

**Why:** Frontend provenance includes the shared library tree, including generated
declarations. A concurrent type-build can change the exact input digest during
Vite compilation even when no tracked source changed; the guard correctly
withholds provenance rather than certifying unstable inputs.

**How to apply:** After syncing source, build the shared declarations first,
then build the Pi frontends against stable inputs, then refresh release integrity.

Routine post-merge reconciliation is intentionally lighter than release
qualification. Do not infer artifact freshness from a successful routine merge.

**Why:** The lightweight path prepares dependencies and schema, but release
validation also checks the installed dependency inventory and actual built bytes.

**How to apply:** Refresh those inputs through explicit qualification when
needed. Keep regeneration ahead of the drift guards; do not make the guards
rewrite the evidence they validate.

Output-dependent validation must prepare against the source **after**
completion-time synchronization, not rely on a passing build made beforehand.
Serialize that preparation across the monitor, bundle probe and native-delivery
tests; otherwise a test can inspect outputs while another check rebuilds them.

**Why:** Synchronizing newer shared branding changed both dependency-manifest
and source fingerprints after a successful local release build. Rebuilding
before the next synchronization repeated the failure without repairing the
validation ordering.

**How to apply:** Use an explicit preparation entrypoint before unchanged
acceptance commands. Under one bounded lock, verify current inputs/outputs,
rebuild through maintained generators only if needed, and recheck before
releasing consumers. Keep the actual acceptance guards read-only and do not
equate regenerated unsigned inventories with release signing.
