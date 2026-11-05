# Twelve-frontend Mac rebuild — handoff review

**Status: BLOCKED_SOURCE_PUBLICATION. Preparation only; no Mac execution.**

This is an engineering handoff review, not an installer or permission to run a
build. The operator starting point remains the
[Guardian Posse Operations Manual](GUARDIAN_POSSE_OPERATIONS_MANUAL.md).
Use the full inventory and acceptance boundaries in
[First-party Hub runtime acceptance](HUB_FIRST_PARTY_RUNTIME_ACCEPTANCE.md).

## Verified source identities

- Canonical private repository:
  `https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git`
- Observed default branch: protected `master`.
- Observed live master:
  `9594a359056d3832594510fd39cd407b08bd48bd`.
- Tested workspace revision containing the twelve-frontend changes:
  `9b78ec60a82cb97d0bc55bd3b5f2eebafe064a85`.
- Previously built Mac source:
  `9a13ca0787b002ae3d96d820ef9bf08b664fbd06`.

The observed live master still omits the BFS frontend from startup and lacks the
short private compiler-temporary-directory fix used by the retained successful
Mac build. The desired workspace revision was not available through the
canonical repository's commit API during this preparation. A local checkpoint
is not a downloadable, reviewed GitHub release.

**Do not use live master or the unpublished workspace pin as a new Mac
clone/build command. No executable Mac command is released by this handoff.**

## Source admission needed before releasing the build command

1. Recheck live master and its current protection/check requirements.
2. Prepare a separate private review branch from that live baseline. Reconcile
   the twelve-frontend change set and the previously proven short-temp compiler
   fix. Preserve newer live installer/proof behavior; do not overlay the entire
   workspace, restore removed uploads or copy unrelated application changes.
3. Run the relevant source, build-fixture, startup, source-completeness,
   port-collision and routing gates on the reconciled candidate. Prior workspace
   tests are not results for a newly reconciled tree.
4. Record the candidate's immutable commit/tree, exact file hashes and modes,
   twelve frontend identities/base paths, and build/helper inputs. Verify that
   this exact commit is available from the canonical private repository.
5. Bind a newly generated staging/build handoff to that exact candidate. An
   independently reviewed branch is distinct from merging protected master;
   neither permits physical Mac execution.

No review branch, pull request, remote commit, merge or release was created by
this handoff preparation. These are separate source-admission actions.

## Proposed future compilation-only scope

After separate approval, stage the exact admitted source into a new, unoccupied,
private review location and build in a newly allocated owned stage. Reuse the
existing admitted Node 22+ and private pnpm 10.26.1 only after verifying their
actual identities and retained manager inventory. Do not install/relink global
tools, select a different Node or invoke a package-manager fallback.

Require at least 10 GiB available before staging and a safe short private
compiler temporary sibling under the approved build parent. Validate the full
UTF-8 compiler socket path; do not inherit arbitrary TMPDIR or reuse the old
stage. Frozen hook-disabled dependency installation may download dependencies.
Compiler/build-generator code still executes with ordinary user authority:
**the existing compilation procedure does not provide a network sandbox**.
A clean environment is not native containment.

Expected outputs are **twelve frontends and fifteen build targets**:
the twelve frontend outputs, API server, Nucleus SDK and governance monitor.
Type/declaration work and dependency installation are additional build steps,
not extra application targets. Any failed target or missing output is a failed
full build, even if other targets finish successfully.

Keep build receipts, logs, exact source/output inventories and failure records
in the new private stage. Compare source after compilation, allowing only the
already reviewed exact generated-input exceptions. Record signing, native
field binaries, installation, runtime configuration, schema execution,
application start, device actions and production acceptance separately; they
must not be promoted from a compilation result.

## Protected state and explicit exclusions

Preserve the working Mac installation, retained successful build and private
temporary sibling, original review checkout, accounts, credentials, database,
Nucleus/model custody, Pi identities, supervisors and listeners.

Do not run the installer or shared startup script, start an API/frontend/browser
or PostgreSQL, migrate schema/state, enroll devices, copy credentials, modify
launchd/nginx/firewall configuration, replace an existing directory, delete old
evidence, enable the acceptance lane or cut over services.

All twelve source outputs and their future serving configuration are in scope.
Serving them is **not** part of the compilation-only build. Authentication and
owner boundaries stay unchanged; the BFS deck remains a reference frontend,
not an invented authenticated workflow.

## Review completion

The downloadable review records the observed source identities, scoped
workspace hashes, expected targets and publication blocker. Hashes are
checksums, not signatures. It is not a signed release or a runnable Mac package.

Only after source admission can a final handoff name the verified download
commit and exact fresh destination and include a complete compilation command.
Successful compilation would still mean **COMPILED, NOT ACCEPTED**, not
installation readiness, native enforcement or twelve working authenticated
Mac applications.
