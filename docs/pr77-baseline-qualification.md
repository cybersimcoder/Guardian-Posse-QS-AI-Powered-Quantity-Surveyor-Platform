# PR77 baseline reconciliation — qualification record

## Scope and authorization

The approved work is to reconcile and qualify the existing draft PR77. It
does not authorize marking it ready, merging it, migrating an operational
database, activating a backend, or changing native execution authority.

The reviewed starting head was
`793255e71b303d42ffb92f8f02686f81cac9e440`. The integration target was
master `2b0db5d791dc0e66d63f891b6946edfcd4b30b14`.

This is a coordinated workspace integration, not a small history-only merge:
the starting PR contained 969 changed paths, including generated contracts,
application source, tests, offline tooling, documentation and project notes.
The separate BFS reference application is retired; Talent Scout remains.
Classifying that scope and reviewing selected authorization, publication,
private-storage and deployment boundaries is not an exhaustive security audit.

## Reconciliation decisions

- A normal merge preserved the current baseline. Only the unsigned source
  inventory conflicted; it was regenerated from eligible tracked bytes.
- The enrolled and local-only canonical VeriGate paths, host exchange and PCM
  sandbox from the recent baseline were preserved.
- The selected deployment profile remains unchanged. The static Vercel
  configuration still refuses API requests; this PR does not make hosted
  workspace creation, real Clerk exchange or a production API operational.
- QS and Composer retain their dedicated hosted-auth resolvers. A CRM
  source-shape test now checks their maintained wiring rather than requiring
  obsolete inline ternaries. No authentication runtime was changed.
- After separate explicit approval, the acceptance overlay was rebound to
  reviewed source revision `a0d2cb7adde3df63e13ae7ba055a0493fb43d759`.
  Its exact input-set checks, byte-hash checks and refusal-only guard were
  retained. This does not apply an overlay or authorize running its output.

## Fixture repairs

Collect now renders project-scoped cybersecurity sources, not the historical
Export Pack control. Its page tests use the real QueryClient provider and
exercise signed-out/no-fetch behavior, navigation, authorization denial and
recovery to a genuinely empty authorized inventory. Evidence-pack download
behavior remains covered by its separate existing tests.

Collection automation fixtures now declare a synthetic session scope and clear
the stored project preference between tests. Production session requirements
were not relaxed.

Offline fixture portability repairs keep security guards intact:

- The Linux worker fixture compiles into an owned temporary build directory,
  then uses a private fixture copy. It neither reuses a stale tracked Nix
  executable nor bypasses the bridge's ownership check.
- Ownership diagnostics assert the precise active product inspection list,
  including absence of the retired reference application.

## Validation and limits

Completed locally:

- Fresh frozen installation for all 37 workspace projects with hooks disabled.
  Offline-only installation lacked cached packages; the same frozen lockfile
  installed successfully with downloads enabled.
- Full workspace typecheck, shared declarations and Nucleus SDK build passed.
- API, AI Governance Evidence, CRM and QS production builds passed. CRM's
  initial build lacked its required local PORT/BASE_PATH inputs; supplying
  those build inputs fixed setup without editing deployment configuration.
- 300 deployment, source-export/inventory and dependency-policy Node tests
  passed.
- Before the approved pin review, the 41-file changed offline Node fixture
  set finished with 443 passes and one failure: the old overlay binding
  correctly refused three changed preimages. After rebinding, all 23 focused
  acceptance preparation tests passed, including two added refusal cases.
  The complete 41-file offline set then passed in one final command:
  **446 tests passed, zero failed and zero skipped**.
  Initial runs as root or with an incomplete tool PATH were unsuitable for
  the non-root controls. The final run used an unprivileged user with the
  installed tools and a private freshly compiled Linux worker. It did not
  execute a Mac installation or grant native acceptance.
- 32 focused Collect/download/navigation/cybersecurity workflow tests passed.
- Governance's broad run initially had 436 passes and six failures. Four
  collection failures were repaired by declaring the fixture session; the
  two mocked Clerk cases passed unchanged on the focused rerun. All 47 tests
  in those two files then passed. This is cumulative evidence, not a claim
  that the original broad command exited successfully.
- CRM's broad run had 293 passes and one stale cross-app source-shape failure.
  After its compatibility repair, all five Clerk configuration cases passed.
  The unchanged QS hosted-auth resolver's 13 tests and Composer's 12 Node
  configuration tests also passed.
- The initial route-boundary run had 98 passing tests, 16 skips and
  project-file-governance setup/cleanup failures without a configured database.
  After separate explicit approval, 68 changed API test files ran against a
  newly initialized private Unix-socket PostgreSQL cluster with no inherited
  database configuration. Schema writes were confined to that disposable
  cluster. The first attempt stopped on a local Vite cache permission error;
  its cleanup was verified before retry.
- The completed database-enabled run had 578 passes, one failure and 15 skips.
  The sole failure was the private-key guard: Git refused the root-owned
  checkout under the unprivileged database user. All four private-key tests
  then passed under the checkout owner without changing Git trust settings.
  Cumulatively, 579 unique cases passed and 15 remained skipped; this is not a
  claim that the original aggregate command exited zero. Both temporary
  clusters were removed.
- The 15 skips are explicitly live cases: eight air-maintenance, two private
  air-upload, one audit-live qualification, two audit-archive and two
  radiological cases. Their extra live prerequisites were not activated or
  substituted with invented results.

The browser journey exercised the actual Collect and source-inventory
components with mocked API responses and a synthetic session: project
selection, collection-not-assessment copy, denial, recovery, mobile refresh
and sign-out passed. At a 390-pixel viewport, document/body width was 375
pixels with no horizontal overflow. The initial browser attempt found an
ignored harness CommonJS import error; correcting that harness allowed the
journey to run. No production application fix was inferred from that error.
The recording is component-level evidence, not a real Clerk, database or
full-app authorization test.

## Approved source-overlay binding review

The former binding was revision
`9a13ca0787b002ae3d96d820ef9bf08b664fbd06`. Every one of its 13 recorded
hashes was verified against that Git revision before reviewing the differences.
Ten current inputs remain byte-identical. Three changed:

- API entry: additional audit-evidence/clock and public-telemetry/timing schema
  startup initialization. These startup effects were inspected, not executed
  by this source-only qualification.
- Governance Vite configuration: removal of the development banner plugin.
- QS Vite configuration: the existing opt-in frontend acceptance plugin,
  compile-time flag and CSP header.

Only these three hashes and the source revision were rebound. No API entry,
database module, Vite configuration or native refusal-guard implementation was
edited to achieve that binding. The retired reference app is not admitted:
there are exactly 13 preimages, including 11 Vite configurations, and 26
in-memory output files (one preserved preimage plus one refusal guard per
input).

Tests verify every original file remains unchanged, the precise first guard
import, the complete output path set and the exact guard bytes. Every input
individually rejects changed bytes and non-buffer data. Missing inputs,
unknown additions and the retired reference app reject before preparation.
The real ESM sentinel fixture still refuses every present marker value
before an imported effect can run. Outputs remain
`PREPARED_NOT_APPLIED_OR_QUALIFIED`, with native launch and production readiness
false and no newly applied source commit.

## Remaining gates

1. **Live storage/service coverage:** the disposable database checks above
   do not qualify the 15 skipped live cases. No existing database was migrated
   or intentionally connected, and no live storage/service was activated.
2. **Exact-head hosted checks:** must be evaluated on the published
   reconciliation, not inherited from the original PR head.
3. **Approval to mark ready/merge:** not granted by the reconciliation request.

Native Mac/Pi, real Isabelle/RTOS acceptance, independent human approval,
live peer enrollment, production custody and real Clerk sign-in remain
unverified. The inventory is unsigned source-candidate metadata, not a release
signature or production-readiness attestation.
