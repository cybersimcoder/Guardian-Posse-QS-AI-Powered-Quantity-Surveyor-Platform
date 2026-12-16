# Hub source integration review — 2026-11-03

## Baseline reconciliation — 2026-11-11

The operator subsequently approved qualifying PR 51 for the protected baseline.
The November 3 review below is retained as historical evidence, not current
authorization or current CI status. This reconciliation incorporates master
`fa7d243267e16c6c05645dcc27f703a73520ab6d` with a normal merge. The only merge
conflict was the unsigned source inventory, which was regenerated.

Fresh checks on the reconciled source passed:

- Frozen offline installation across 37 workspaces, with package hooks disabled.
- Shared-library and Nucleus SDK builds; API and CRM TypeScript checks.
- API and CRM production builds.
- CRM parser: 15 tests; frontend import/list/auth routes: 15 tests, including
  new Escape/Close focus-return regressions.
- CRM transactions: 5 tests against a new disposable, Unix-socket-only PostgreSQL
  cluster, including concurrent import serialization and rollback on audit failure.
- Retained diagnostic fixtures: 179 tests under an unprivileged Linux account.
  Running them as root initially failed their intended normal-user guards.
- The previously incomplete broad Mac/Nucleus source command now completed:
  165 Node tests passed, one skipped, and 32 frontend tests passed.
- Linux native-admission fixtures: 17 tests with disposable identities and a
  freshly built Linux executable. These are not physical Mac/Pi acceptance or
  real operational approval.
- Passive capture-policy fixtures: 27 tests; four additional temporary offline
  Layer 2 checks covered scope/time/VLAN bounds, malformed capture rejection,
  HTML/CSV escaping, private outputs and refusal to overwrite existing reports.
- Deployment topology/profile source models: 140 tests. The selected deployment
  configuration remains unchanged; these tests are not live routing proof.

Fresh GitHub checks and Vercel status must qualify the exact pushed head before
merge. Backend activation, real contact imports, production authentication,
database repair, signing and physical-device acceptance remain separate gates.
The local CRM browser fixture uses synthetic contacts and an in-memory API;
it cannot establish real Clerk sign-in or production database behavior.
Its initial journey verified duplicate preview, explicit import, registry
readback and invalid-row blocking. It exposed missing return focus and crowded
mobile dialog guidance; the reconciliation adds an explicit trigger focus target
and reserves header space for the Close control.
The final 390-pixel browser check found no guidance/Close overlap and confirmed
Escape returned focus to the import trigger after the roughly 200-millisecond
exit animation. The desktop synthetic preview/import/readback journey passed;
its short recording is attached to the PR. These are local fixture observations,
not signed-in production acceptance.

## Status and authority

This is a review candidate, not a release or an installation instruction.
The operator starting point remains `GUARDIAN_POSSE_OPERATIONS_MANUAL.md`.
No default-branch merge, installation, restart, schema repair, data import,
credential transfer, backup restoration, or physical-device cutover is authorized
by this candidate.

## Source provenance

- Canonical repository:
  `cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`.
- Reviewed GitHub `master`: `d30b650779ea9d18ce08fee46c7bd745cbe80889`.
- Workspace integration parent: `e058086d8a259d33ab29d3ac278758d80b57726a`.
- Review branch: `integration/hub-readiness-20261103`.
- Both histories were reconciled with a merge, not an export overlay or force push.
- The protected default branch had eight successful checks at source inspection.
  Those results do not apply to the candidate.

## Preserved and corrected

1. Preserve GitHub's strict failure handling for explicitly requested Isabelle
   verification, its fixture controls, and its current operator manuals.
2. Include the workspace CRM CSV preview/import path, reviewed import metadata,
   retained-Hub diagnostics, and the other source changes from the workspace parent.
3. Keep duplicate handling based on individual plus company; preserve existing
   records and reject conflicting email identities. No contacts are imported here.
4. Correct the CRM OpenAPI input component naming collision and regenerate clients
   and validators from the specification.
5. Restore exact summarizer parity in the standalone catalog diagnostic and
   update its launcher and dependent CRM probe hash pins. Update the startup-log
   launcher's stale pin. These candidate bytes do not replace historical
   downloaded files or authorize running new commands on the Mac.
6. Run the retained diagnostic byte/boundary tests in the existing source CI job.
7. Exclude unrelated deletion of 138 historical uploaded assets and changes to
   the Replit asset-library metadata. Retain the exact live-master versions.
   Files already absent from live master are not resurrected.

## Local verification

Checks were run inside an isolated checkout, with frozen offline dependency
installation and package hooks disabled. No existing application workflow or
operational database was changed.

- Shared-library TypeScript build: passed.
- API TypeScript check, Nucleus SDK build, and API production build: passed.
- CRM TypeScript check and production frontend build: passed.
- CRM importer/parser and Isabelle download tests: 20 passed.
- Authenticated CRM import transaction tests: 5 passed against disposable
  PostgreSQL, including full-batch rollback on audit failure.
- CRM import/list/auth frontend tests: 13 passed.
- Hub installation guidance frontend tests: 29 passed.
- Grid welcome/home tests: 4 passed.
- Grid Header navigation contract: 5 passed.
- Mac diagnostic, installer-boundary, and Isabelle synthetic regression suite:
  passed with targeted reruns after pin repairs. These are not Mac execution.
- Linux native-admission tests: 17 passed using explicit existing OpenSSL headers
  and libraries plus Node 22. These are not Mac native acceptance.
- Operator-manual and RTOS candidate packaging/signing test fixtures:
  25 passed. Synthetic signing tests are not a publisher-signed release.

The broad `pnpm run test:mac-nucleus-build` command exceeded its local 120-second
budget without a completion result. It is not a pass and remains an open
verification item. No attempt was made to bypass that gate.

Builds emitted frontend chunk-size/sourcemap warnings. The signed-in UI was
tested through automated component tests, not visually verified in a signed-in
production browser.

## Remaining acceptance gates

- Run and review candidate GitHub checks; keep the request in draft while
  verification is incomplete.
- Complete the broad Mac/Nucleus source regression command.
- Independently build/qualify the complete installed product set as required by
  the existing full-Hub installation scope.
- Resolve the retained Mac's missing CRM schema through a separately reviewed,
  approved repair; creating empty tables is not recovery.
- Import/reconcile the ETEBA set through the normal signed-in production CRM
  path and verify actual admin-account visibility.
- Obtain exact signed release bytes and physical Mac/Pi acceptance evidence.
  This repository had no published GitHub Releases at inspection.

Preserve `~/GuardianPosseHub`, its records, field fixes, keys, Pi identities,
nginx ownership, and supervisor configuration. Source review does not establish
native readiness, network enforcement, or compliance certification.
