# Mac Hub governance telemetry — operator acceptance

## Delivered source

The Guardian QS frontend now provides `/hub-governance`, linked from KojieHub
and embedded in Mac Hub Readiness and Mission Operations.
The same source is used by the supported local browser and Hub desktop UI.
This is not evidence that either installed GUI has already received the update.

The view reads only:

- `/api/projects`: projects visible to the verified session.
- `/api/hub/health`: service probes on the API server, with explicit runtime
  platform/architecture. These are not independent Mac identity or protection.
- `/api/guardian-governor/evidence?projectId=...`: the existing project-access
  guard protects proposals, exact approval bindings and execution receipts.

No missions, approvals, executions, restarts, enrollment, updates or network
changes are triggered. Recorded execution means an adapter receipt, not a
verified physical-host effect; Governor v1 adapters remain bounded local actions.

## What the operator can inspect

- Independently updating source reads, last-success times, errors and stale data.
- Project-scoped proposals, awaiting approval and exact recorded approvals.
- Recorded execution, denial, failure, expiry and missing terminal outcomes.
- Last 20 receipts and the exported chain head.
- Client-side verification of the complete returned SHA-256 receipt chain,
  including project, genesis, sequence, predecessor, content and final head.

Hash consistency is **not a signature**, publisher authentication, external
anchor, or proof that a firewall/containment effect occurred. Empty evidence
does not pass readiness. Historical or future-dated evidence is labelled.
Queries stop exposing data when the verified session is unavailable.

## Acceptance on the installed Mac

Status: **NOT_VERIFIED — no physical Mac changes made**.

1. Preserve existing source, configuration, database, keys, enrolled identities,
   working GUI and supervision before any update. Select an exact reviewed
   source/build and obtain the required device/action approval.
2. Update through the existing native installation process only; do not copy
   an unreviewed bundle or replace the Mac's startup stack.
3. Sign in with the Mac Hub's existing verified account, open `/hub-governance`,
   and confirm the actual local API path returns JSON rather than a web page.
4. Check the displayed API runtime and existing independent host/source
   identity. Linux/cloud health must never be relabelled as Mac evidence.
5. Select a genuinely owned project. Confirm local account/project custody
   rather than matching a cloud account by email.
6. Observe existing receipts first. For an end-to-end exercise, obtain separate
   approval for a harmless exact action in an owned disposable workspace.
   Retain identity, policy, approval, execution, terminal result and receipt.
7. Verify failure/denial, stale/offline/session failure, wrong-owner, replay,
   expiry and tamper behavior; never relax authentication to get a green view.
8. Qualify boot, recovery, real protection and signed native release separately
   using `HUB_FIRST_PARTY_RUNTIME_ACCEPTANCE.md`. The telemetry view never
   promotes the installed Mac to production-ready.

## Limits and blockers

The physical Hub was not reachable from the cloud workspace's previous bounded
connection attempts. The interface here is source prepared for a reviewed
installation, not installed-hardware acceptance.

Reads time out after 12 seconds; the GUI rejects bodies over 4 MiB and exports
with more than 10,000 receipts/proposals/approvals. It reports an unavailable
source rather than partially validating a truncated chain. Large histories need
a bounded telemetry endpoint with an explicitly scoped verification contract.

Full workspace security, integrity and native hardware gates remain separate
from focused source regressions. Until those relevant gates and installed-Mac
acceptance pass, production readiness remains **NOT_READY**.

The inspected release logs report 15 unwaived high-severity dependency
advisories, stale delivery/SBOM integrity and broader suite failures. New full
frontend and API typecheck attempts timed out and are not counted as passes.
The existing Governor denial-path optional HTTP status error was corrected
fail-closed with HTTP 403 when no explicit denial status exists.