# Mac Hub local-project Governor source review

**PREPARATION ONLY — unsigned source review, not an installer or native release.**
No installation, SQL execution, patch-application or service-control command is
provided. No mission is active. The previous frontend-only archive is historical,
unchanged and does not contain this backend/schema feature.

## Exactly what is included

- New operator-view source and focused tests, including the page-local legacy
  session bridge, Nucleus visibility and local-project registration UI.
- New owner-scoped local project API, registration-receipt store and tests.
- Four minimal baseline-relative patches: UI route, exact Clerk gateway
  exceptions, local API router mount before the protected wall, schema export.
- Additive SQL for `guardian_local_projects` and
  `guardian_local_governor_receipts`. It is included for review, not executed.
- Before/candidate snapshots, SHA-256 inventory, source validation receipt,
  private-repository observation and a read-only source checker.

This is not a complete replacement checkout or a compiled Mac application.
Generated OpenAPI clients are not required by this direct-fetch UI and are not
included. Shared packages, lockfiles and the existing auth provider are untouched.

## Identity and proof scope

Projects belong to an active, server-verified platform account UUID. Creation
requires its current database role to be operator, admin or superAdmin. Other
accounts, including superAdmin, cannot read these projects' receipts.
Caller-supplied ownership is rejected. Local requests use a bearer token and omit
browser cookies; mixed identity contexts are rejected. Retried requests are
owner/request-ID bound and do not duplicate creation.

The local protocol contains one hash-bound `local.project.create` registration
receipt. It is **registration only**: not a signature, approval, execution,
enforcement, journal import, compliance determination or physical-host acceptance.
Zero proposal/execution counts describe this registration-only protocol, not
existing app activity. Local numeric project IDs never identify QS/Clerk projects;
email and names do not transfer ownership.

## Preserve the working Mac

Do not replace the checkout, pull/reset Git, install or prune dependencies,
change the login provider, overwrite existing projects/receipts, or alter models,
keys or power supervision. Preserve the working startup and
`GQS_PORT="$GUARDIAN_PORT"` export, API 18080 and UI 5173.

The checked repository pin is recorded in `manifest.json`; its observed branch
tip and read timestamp are in `review/repository-observation.json`.
That observation does not prove the physical Mac still has those source bytes.
If a target preimage or new-file absence check differs, STOP and retain the Mac's
local changes for review. Do not force the patch or infer consent to overwrite.

## Read-only review checks

After obtaining this archive through the approved private workspace channel,
compare its SHA-256 with the separately supplied checksum. A checksum is not a
signature or independent trust anchor.

The included source checker reads only source files and the inventory:

    node verify-sources.cjs

Its optional target check also reads only source preimages and checks new-file
absence; it does not apply anything:

    node verify-sources.cjs --target-source /exact/operator-selected/checkout

Do not substitute an assumed Mac path. Source-preimage success does not inspect
the live database, process, served UI, model runtime or held power settings.

## Separate approval gates before any native cutover

1. Operator confirms the exact working source/runtime and preserves its dirty
   source, state and recovery materials. No blanket clean/reset requirement.
2. Review the four patches and all new files against that source. Changed
   preimages require reconciliation, not automatic replacement.
3. Review actual PostgreSQL version, platform UUID/role schema and catalog.
   Confirm the two new tables are absent or independently validate their exact
   columns, foreign keys and unique indexes. `IF NOT EXISTS` does not prove
   compatibility. SQL execution needs separate explicit approval.
4. Stage off the live directory and perform the complete native build with the
   Mac's actual dependency/toolchain set. Workspace type slices are not that build.
5. Separately approve exact source/schema publication and bounded restart with a
   verified recovery path. Preserve real projects, keys and journals.
6. On that Mac, verify its existing login, registration/retry/reload and owner
   rejection using disposable approved records. Reconfirm Nucleus visibility,
   startup, ports and source/UI freshness. Retain real target results.

Until those gates have retained evidence, native build and acceptance remain
**NOT_VERIFIED** and production readiness remains **false**. Required equipment-
first governance and SpiderClaw acceptance are not replaced by this review.