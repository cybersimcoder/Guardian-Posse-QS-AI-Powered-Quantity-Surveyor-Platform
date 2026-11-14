# Governor, SIEM and Hub Logs sandbox refresh

## Scope

This branch includes the Nucleus/session recovery and compact approval/navigation
candidate, followed by the completed Governor request-logging, SIEM/session,
desktop sender, native Hub log, log-explanation and audit-verification changes
needed by the updated interfaces.

The separate Mac production dependency/release preparation work is excluded.
Unfinished iCAM workbook corrections and report adjustments are also excluded.
Existing hosted identity, subscription, tenant and receipt-verification controls
are retained; this is not a wholesale replacement with the development workspace.

## Sandbox import

1. Checkpoint the sandbox and preserve its existing database, private files,
   local configuration and device credentials. Do not reset an existing checkout
   or replace its data with this branch's fixtures.
2. Fetch and check out `feat/governor-siem-sandbox-refresh` from the canonical
   Guardian Posse QS repository. This branch is based on `master` and includes
   the earlier Nucleus/session candidate, so importing that candidate separately
   is unnecessary.
3. Use Node 22 and the repository's pinned pnpm version, then install with the
   frozen lockfile. Follow the repository's normal application startup procedure.
4. Verify the sandbox **development** database schema using the existing
   `@workspace/db` schema update flow. In particular, the Governor proposals
   table requires the already-declared nullable `executing_at` timestamp column.
   Review schema changes before accepting them; do not drop or recreate populated
   tables. No production database change or publication is performed by this PR.

## Expected behavior

- Governor source reads use the API bearer session and actor-specific caches.
  Anonymous queries are disabled, superseded reads are cancellable, and failed
  requests show the affected source and HTTP status rather than an empty registry.
- Registry, policy and proposal loading failures never imply readiness or grant
  approval/execution authority. Retry remains an explicit read-only operation.
- Governor route logging does not mask a database failure with a second failure
  when a request logger is absent.
- The existing root Hub Logs link remains; Sovereignty also links to the same
  `/log-agg?view=native` view. Native files remain restricted to the installed Hub's
  verified local session, not exposed by publishing the navigation link.
- SIEM transport follows the verified API session. Generated desktop senders use
  bounded queue recovery, pause on rejected credentials, and do not fabricate
  compression ratios.

## Qualification limits

Workspace Governor/navigation checks passed before this candidate was assembled.
Canonical checks must qualify this branch's exact head; older checks on another
branch are not qualification of this combined candidate. A signed-in browser and
physical Mac/Pi devices were not available for end-to-end acceptance.

Installing this source does not update an already installed desktop sender or
repair a device's rejected credential automatically. Retain and reconcile its
queue and enrollment through the established device procedure.
