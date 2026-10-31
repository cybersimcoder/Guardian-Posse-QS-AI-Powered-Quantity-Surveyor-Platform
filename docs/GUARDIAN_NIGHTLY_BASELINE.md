# GuardianPosse integration baseline — 2026-10-31

## State and boundaries

Candidate branch: `integration/guardian-nightly-baseline`.
Original master: `ed0c23b7d9da98a804ab6e11556bc320d14476e6`.
This candidate is NOT a claim that GitHub master has been updated or deployed.
Final merges must be performed in GitHub after review and green required checks.
No proof run, GP_RTOS harness execution, device command, installation of Mac/Pi
services, service activation, release tag or deployment is part of this work.

## Included feature heads

The original feature commits are retained as ancestors through local integration
merges, not GitHub PR merges. Original PRs remain open at preparation time.

| PR | Included work |
|---|---|
| #34 | Nucleus Grid welcome/home port |
| #35 | Sandbox-local authentication transport |
| #36 | Mac offline Isabelle download/dependency/proof gates |
| #37 | Evidence-pack download error reporting |
| #38 | Local VeriGate navigation and Pi enclave fixes |
| #39 | Default-deny VeriGate fixture acceptance harness |
| #40 | Fixture-only LSOA human review, separate Isabelle and GP_RTOS panels |

Generated source inventories conflicted between independent branches. Each was
regenerated over the combined tracked files; no handwritten source conflict was
resolved by discarding another feature's code.

## Failed-check diagnosis and dependency correction

The observed audit failure and a representative `qs-source-and-build` failure
both ended at the dependency-advisory gate, not a demonstrated source-build
error. The advisory is GHSA-mrwp-f3q8-3g9p. Versions 1.16.0 and 1.16.1 of
`follow-redirects` are affected; GitHub identifies 1.16.2 as the first patched
version. Existing master already pins 1.16.1, so older PR #31 does not fix this
advisory.

The candidate pins the root pnpm override and lockfile to 1.16.2. The lockfile
was generated without install scripts or replacing the shared installed sandbox
dependencies. One registry deprecation annotation also refreshed; it does not
change another package's version. The local security gate passed with the
existing advisory allowlist unchanged. This is not a claim of zero advisories
or validation of a fresh production installation.

## Evidence distinctions

Isabelle/HOL checks formal proofs when an actual proof session is executed and
its result is validated. This page has not connected that adapter.

`native/gp-rtos-harness` contains GuardianPosse NC2-LZ77 and CRTA receipt-chain
C code over MIT-licensed FreeRTOS GCC/POSIX. It is a host simulator boundary,
not an independently written GuardianPosse scheduler/kernel or target RTOS
qualification. Committed sample receipts and source inspection are not fresh,
independently validated execution evidence.

The LSOA page shows both layers separately, blocks proof/runtime/import controls
and grants no execution authority. No runtime receipts are accepted by this UI.

## Review and continuation

The evidence app's navigation test did not match its Vitest include patterns.
The candidate adds the navigation pattern and explicitly runs the evidence
download, collection and local-navigation cases in CI. The 21 focused evidence
tests passed with the navigation case actually discovered.

1. Review the integration PR diff and compare its ancestry with PRs #34–#40.
   Do not separately merge the stale source-manifest snapshots as a shortcut.
2. Require green required checks on the integration PR's latest head. Pending
   checks are not passes. Do not waive the advisory gate to force a merge.
3. Keep deployment separate. Repository desktop release workflows are tag/manual
   scoped; no release tags are created here. External deployment/auto-deployment
   configuration is a separate state and must not be inferred from source.
4. If approved and deployment boundaries are satisfied, perform the final merge
   in GitHub. Then verify master contains the intended feature heads before
   closing any original PR not automatically recognized as merged.
5. Tomorrow's feature priority: authenticated, read-only receipt intake with
   artifact-byte hashes, source/build provenance and host/target scope. Keep
   real approvals, repairs, proof runs and Hub service activation disabled until
   independently authorized and enforced by the backend.

Local check results and remote CI checkpoint are recorded in the integration
PR description; do not infer them from this plan.
