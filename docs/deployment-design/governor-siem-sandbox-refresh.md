# Governor, SIEM and Hub Logs sandbox refresh

## Scope

This branch includes the Nucleus/session recovery and compact approval/navigation
candidate, followed by the completed Governor request-logging, SIEM/session,
desktop sender, native Hub log, log-explanation and audit-verification changes
needed by the updated interfaces.

The separate Mac production dependency/release preparation work from PR86 is
inherited unchanged through reconciliation with the merged baseline; it is not
new native execution or release authority in this candidate.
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

### Current baseline reconciliation

The combined candidate was normally merged with master
`aaed4183ad325d471301855ca9119a5a487a7030`. The landing-page conflict preserves
the simplified hero and release controls while retaining this candidate's
Nuclear Waste Management headline. The source inventory is regenerated, not
resolved by discarding either branch's source changes.

The failing SIEM test mixed a hosted-authentication fixture with local-token
transport. Its repaired fixture exercises both selected transport modes and
places a different token in the other mode's storage, without changing
production authentication. The complete Guardian QS UI suite passed 2,550
tests in 506 files; 178 focused API tests and 37 Governor UI tests passed.
API, Guardian QS and Evidence type checks, API production build, shared
declarations and SDK build passed. OpenAPI regeneration reproduced the checked-in
generated output. The Mac source gate passed 210 Node checks and 32 UI checks;
one unavailable UTF-8-locale case remains explicitly skipped. Five grid-header
navigation contract checks and nine hosted Governor profile checks passed.

Browser qualification found that expanded action details could put decision
controls outside a mobile viewport. The scoped dialog now has a dynamic
viewport maximum height and internal scrolling, with one regression test.
All 42 tests across the dialog and its three direct consumer suites passed
after that fix. At 390px the browser verified both decision buttons and Close
are reachable without dispatching a decision. Mocked approval receipt and
lost-acknowledgement/no-retry journeys, SIEM single-event transport, API-session
expiry/recovery and the actual public root headline were also exercised.
Early cold development-page loads were blank before a later successful mount;
their cause was not established and this is not installed startup acceptance.

Audit-hardening documentation is corrected to distinguish the proposed API
completion collector and retention design from implemented receipt/custody
helpers. Collection callbacks are not wired to a completion collector in this
candidate; the process-health response now explicitly reports that limitation.
Zero counters do not establish healthy collection, and this candidate does not
implement `gp.api-audit.v2` retention guards or establish policy approval.

The new compact-decision PostgreSQL integration case requires the hosted
disposable-database suite; no operational database or local PostgreSQL cluster
was used during this qualification. Exact-head protected CI remains a separate
merge gate. Browser component fixtures use synthetic identities and mocked APIs,
not real Clerk, installed log files, database custody, or physical-device evidence.

Workspace Governor/navigation checks passed before this candidate was assembled.
Canonical checks must qualify this branch's exact head; older checks on another
branch are not qualification of this combined candidate. A signed-in browser and
physical Mac/Pi devices were not available for end-to-end acceptance.

Installing this source does not update an already installed desktop sender or
repair a device's rejected credential automatically. Retain and reconcile its
queue and enrollment through the established device procedure.
