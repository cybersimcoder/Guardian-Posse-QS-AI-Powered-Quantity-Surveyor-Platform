# Signed Google VM — installation and remaining acceptance

## Latest API promotion result

The approved API upgrade ran once on the existing VM and returned
`UPD_RC=0`. The authenticated Cloud Shell launcher log reported:

- Status: `SIGNED_PRIVATE_API_UPDATED_BROWSER_ACCEPTANCE_PENDING`.
- New API manifest:
  `a7338909369d16d916b7cd9c286ba6bc81747646d0afa8de1bc461b3bf2a737a`.
- Previous API / retained rollback manifest:
  `a9a8f784c155802ba96cf687f01f808d3dbf8efe793b6b24b858304dce94d4e4`.
- Preserved browser manifest:
  `ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072`.
- Rollback rehearsal: `API_UPDATE_ROLLBACK_REHEARSAL=OLD_API_RESTORED`,
  followed by final new-API promotion. That rehearsal marker is not a report
  that the old API remained selected.
- The controller reported unchanged account identity/role and schema
  snapshots, preserved environment file and browser process, a readable
  private backup archive, and successful API rollback rehearsal.

The exact controller emits this final success report only after native/runtime
qualification, new-API-active/old-API-inactive readback, binding verification,
and the stated preservation checks. This is affirmative target promotion
evidence. It is not an independently signed acceptance receipt, a database
restore rehearsal, or complete-product qualification.

The small private download helper successfully fetched the full handoff;
Cloud Shell independently verified its exact 80,424,994-byte size and SHA-256
`2e92074a0f7c02961ca387b229c186f48b2aa9f1fa8ac06d7c6f3c7daee64fc0`
before extraction and execution. No initial account/database provisioning or
data import ran.

The Cloud Shell connection subsequently expired. Reconnecting recovered the
successful exit marker. Initial independent IAP service queries failed with
expired credentials, but the later owner-only acceptance check below
successfully read the actual service states. Signed-in Projects verification
remains pending; do not rerun the successful launcher to fix access.
Host boot is still disabled, no projects were imported, and the installation
is not yet production-qualified. The temporary private transport object and
local grant-bearing helper were removed after the verified download.

Evidence:
`generated-artifacts/cloudshell-browser-qa/project-api-live-installation.json`.

## Owner-only launch stage

The operator selected **You only** for the first launch stage. This does not
admit internal operators or customers, open public access, enable host boot,
or waive the existing gates before the separately approved project import.

Fresh authenticated IAP readback independently confirmed, in command order:

1. Previous API `gp-cloud-app-a9a8f784c155.service`: **inactive**.
2. Current API `gp-cloud-app-a7338909369d.service`: **active**.
3. Browser `gp-cloud-browser-ecb1419c8427.service`: **active**.

A Cloud Shell loopback-only forward returned HTTP 200 from `__gp_health`,
status `private-web-ready`, with the expected browser manifest. The actual
private preview then rendered the Guardian QS VM-local login gate. Anonymous
`/api/projects` returned 401, as expected. This is service/access-path evidence,
not successful authentication or Projects acceptance.

The operator subsequently reported that login was flawless and authorized
continuing. That login is accepted. Independent browser observations also
showed an app-owned `/api/platform/me` HTTP 200 and the authenticated local
account gate retained after reload. The earlier handoff timeout is not an
application login failure.

The tester reported an earlier app-owned `/api/projects` HTTP 200 before and
after reload, but could not reproduce that request in the final focused reload.
The Projects navigation correctly points to `/dashboard`; a heading and static
tool cards do not establish loaded project data. Current findings also include
`/api/white-label-registry` HTTP 500, `/api/kev/stats` HTTP 500/503 and an earlier
session-read 503. The final session read returned 200. The error responses
were initially not classified as app versus proxy responses. The subsequent
consolidated diagnosis below established application/database failures for the
two public metadata routes. Intermittent 503 causes remain unresolved.
No speculative installed-file or authentication change was made.

Stage 1 is **login accepted; Projects and recovery acceptance incomplete**.
No installation rerun, service restart, new user, project-data write, project
import or boot change was performed during these checks.

### Independent recovery and access preflight

- The root-owned private pre-upgrade archive and receipt are regular,
  non-symlink files with mode 0600, within a root-owned mode-0700 directory.
  Independent streaming SHA-256 matched the receipt; its manifest identity
  matched the new API. `pg_restore --list` returned zero and included the
  expected account and project tables. This is backup readability/checksum
  evidence, **not a database restore or off-host recovery rehearsal**.
- API and web units remain active, persistently boot-disabled, with
  `Restart=no`. PostgreSQL is active and `enabled-runtime`, not persistently
  boot-enabled. Automatic application restart recovery is not established.
- The web listens on `127.0.0.1:8080`. **The API listens on `0.0.0.0:3100`**,
  independently matched to the current API service's cgroup. It must not be
  described as a loopback-bound API. Its configured systemd address filter
  allows loopback and denies other addresses; enforcement was not tested.
- VM metadata reports no external NAT. The returned effective ingress rules
  show enabled IAP SSH only, plus a disabled PostgreSQL rule; no returned allow
  covers 3100, 8080 or 5355. Hierarchical-policy coverage and external
  reachability were not independently qualified. This is not a completed
  session/exposure reconciliation.

Evidence:
`generated-artifacts/cloudshell-browser-qa/owner-stage-one-preflight.json`.

### Confirmed service-schema omission and tested repair

The operator explicitly authorized fixing all observed errors, not only the
previously listed gaps. A single read-only diagnostic ran on the VM and returned
zero. Its retained Cloud Shell output was recovered and strictly parsed; stale
terminal scrollback was not accepted as evidence.

- Both loopback ports, 3100 and 8080, returned HTTP 500 for the white-label
  registry and KEV stats routes. The direct KEV error classified as a missing
  database object, eliminating the access proxy as the cause of those 500s.
- PostgreSQL confirmed that `white_label_partners`, `kev_catalog` and
  `kev_control_map` were missing from `public`; the admitted core account,
  project and schema-admission tables existed and the runtime could read them.
- Canonical route source queries those service tables, while the original
  schema exporter explicitly includes only Drizzle-declared tables. Cloud
  startup deliberately skips separately initialized service DDL. This explains
  the confirmed public-route failures; it does not explain every observed 503.

The additive repair is `scripts/cloud/owner-stage-catalog-schema.sql`.
It has **not been applied**. It preserves the historical public-schema
snapshot and uses an owner-controlled service schema resolved by the existing
default PostgreSQL search path. It refuses public-name collisions, existing
service schemas, nondefault runtime search paths and excess runtime privileges.
It grants SELECT only, inserts no sample/business data, and changes no existing
account or application record. This is explicitly operator-admitted schema
work, not a publisher-signed application change.

Seven real disposable-PostgreSQL regressions passed. Eight diagnostic safety
tests and seven restore-runner safety tests also passed. The restore runner
takes a fresh private backup, restores only into a uniquely named disposable
database, and removes only its owned scratch database/role. It has **not run
on the VM** and does not establish off-host recovery.

The final Google authentication handoff timed out before the repair upload or
execution. No further state-changing action was attempted. Resume with the
already tested repair, not a new account, installation or permission request.
Google authentication is still necessary; the user's successful app login
must not be repeated or reset.

Detailed operation boundaries and verification:
`docs/deployment/GOOGLE_CLOUD_OWNER_STAGE_REPAIR.md`.

The verified preview origin is:
`https://8080-cs-909785144938-default.cs-us-central1-pits.cloudshell.dev/`.
It depends on the owner's authenticated Cloud Shell session and private
forward; it is not a permanent public launch URL.

Evidence:
`generated-artifacts/cloudshell-browser-qa/owner-stage-one-acceptance.json`.

## Earlier browser-only correction (historical)

The operator-authorized browser session installed the signed application-authorization
transport correction on the existing `gp-cloud-pilot-1` VM in
`creatorvault-467515`, `us-central1-a`.

- New web release:
  `ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072`.
- Preserved API at that stage:
  `a9a8f784c155802ba96cf687f01f808d3dbf8efe793b6b24b858304dce94d4e4`.
- Retained web rollback target:
  `ce4ef360f5756246b97bf07b22483c510728cfa5a09159db7616b5c92fa5ad4c`.

The launcher ran once and returned exit code zero. VM verification reported the
publisher signature, 17 archive files, 11 components, and the extracted runtime
verified. Unchanged archives were reused on the VM. The web-only switch reported
the API process, accounts, database, and older installed controls unchanged.
No rollback was triggered.

The publisher authorizes the signed release and gateway template. The staging
and installation controllers are independently pinned, operator-admitted controls;
they must not be described as separately publisher-signed.

## Live browser observations

The actual Cloud Shell port-8080 preview returned HTTP 200 from `__gp_health`
with the new web manifest. Its JavaScript and stylesheet returned HTTP 200 with
the correct MIME types. The VM-local sign-in form rendered.

An early empty viewport resolved without changing any files or services. Do not
diagnose an early screenshot alone as a broken application: corroborate with
mount state, module status, and console evidence.

After a browser-session reset, Google transport authentication was restored.
Guardian QS then remained blank after bounded loading checks. The smaller
installed Customer Workspaces app rendered the same VM-local sign-in gate.
The operator signed in there, and after a normal reload the app's own
`/api/platform/me` request reported HTTP 200 and the verified account gate
remained visible. That result establishes the Customer Workspaces VM-local
gate/session reload only; it does not establish complete QS or workspace
functionality. The status was observed through browser resource timing and the
rendered verified gate; no credentials, bearer values, or response bodies were
extracted.

A separate cookie-only diagnostic request returned HTTP 401, as expected.
That was not an authenticated application request and was not evidence of a
UI/server identity disagreement.

The Customer Workspaces main panel still rejects workspace creation through
its unavailable hosted-identity path. That restriction was not weakened.

### Unresolved Guardian QS browser delivery

The signed main module `/assets/main-DaYGjuDn.js` contains 18,064,730 bytes and
has SHA-256
`ea049d35a4c2461d4419b6e5ef24413a95907c436efcda2a6d04e1778c689dc5`.
Read-only HTTP checks on both the VM loopback and existing Cloud Shell tunnel
returned that exact digest.

Browser-side probes reported different lengths and digests, while the QS root
remained empty. A final unique-query/no-store request was aborted at its
45-second bound without a verified body result. No cause was established:
proxy, cache, encoding, or browser-instrumentation effects remain unresolved.
Do not label this tampering, change signed files speculatively, or substitute
server-only checks for browser acceptance.

Further probe retries stopped. The authenticated Customer Workspaces session,
existing tunnel, services, and signed release were preserved. No live project
data was copied, and host boot remains disabled.

### Subsequent execution checkpoint

The operator approved proceeding through correction and full qualification.
A new independent local check served the exact pinned QS archive through the
signed Python gateway over real loopback HTTP, rather than fulfilling JavaScript
requests through a browser mock. Chromium rendered the VM-local login form in
2,751 ms, fetched all 18,064,730 module bytes with the expected SHA-256, and
reported no page errors. External requests were blocked by the local harness.
This establishes a local startup/delivery baseline, not Google-path or
authenticated API acceptance.

Reproduce that local check with:

```sh
node scripts/cloud/qualify-cloudshell-http-delivery.mjs \
  generated-artifacts/gp-cloud-application-auth-candidate \
  ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072
```

The remote browser notebook subsequently reported that its session had expired.
The prior Google, Cloud Shell, and VM-local browser sessions are no longer
available to the automation; this does not establish any change to the VM.
The planned independent browser-file download was **not performed**.
One freshly prepared Google sign-in handoff timed out. A read-only follow-up
still showed Google's empty identifier page, not an authenticated Console.
No additional handoff was opened automatically and no remote commands or
mutations followed. Google authentication must be restored before remote
qualification, signing, installation, or data transfer can continue.

### Google access restored and QS authenticated

Following an explicit request to reopen sign-in, a fresh browser completed
Google authentication. The Console showed the existing project and running VM;
the actual preview health route again returned the expected web manifest.
QS subsequently rendered its own VM-local sign-in form. Existing resource timing
reported approximately 38.7 seconds for the main module transfer and 18,065,680
encoded/decoded bytes. This is timing evidence, not verification of the
browser-delivered module against the signed archive.

The operator signed in on **QS itself**, not the Composer fallback. The app's own
`/api/platform/me` returned HTTP 200 before and after one normal reload.
The verified account and local role rendered. The initially pending inner
local-account check subsequently completed without code or account changes.
Nucleus also returned a later HTTP 200 and showed its account/API session as
connected. Neither result establishes hardware telemetry or codec qualification.

**Projects has not passed acceptance.** The dashboard's zero counter was not a
successful inventory. A bounded reload observed the app's own `GET /api/projects`
returning HTTP 401, with the project-list error remaining visible.

The corresponding signed API archive contains a protected-route verifier that
requires a Boolean `isAdmin` and rejects a `sub` claim. Platform account tokens
instead use their separate platform verifier and subject identity. The archived
verifier policy was found in `dist/chunk-FOWS7ABS.mjs` without executing the
module. This confirms an API authentication-contract incompatibility consistent
with the live rejection; request credential values were not extracted.

A corrective release therefore cannot assume the API archive remains frozen:
protected application access needs explicitly scoped VM-local identity and
ownership handling. Do not forge a legacy session in the gateway, join hosted
ownership by email, relax Clerk-only customer admission, or edit the installed
release. Keep the original API and database as the preserved rollback baseline.

The isolated cold-API qualification now requires an authenticated project-list
readback for both synthetic roles on both boot cycles and rejects anonymous
project access. A passing login/users test alone can no longer qualify a future
candidate. The complete disposable-database qualification was **not rerun**
against the installed VM or a new candidate in this checkpoint.

### Project-API successor and local qualification

An independently prepared API successor has manifest SHA-256:
`a7338909369d16d916b7cd9c286ba6bc81747646d0afa8de1bc461b3bf2a737a`.
Its directory is
`generated-artifacts/gp-cloud-project-audit-api-candidate`.
It was subsequently installed through the separately admitted API upgrade
controller; see the latest promotion result above.

The existing Google KMS publisher key signed this exact manifest once.
Cloud Shell verified the DER signature using its public key. Independent
workspace verification then checked the pinned public-key fingerprint, the
signature, all 11 components' manifested files, and rejection of an altered
manifest. Evidence:
`generated-artifacts/cloudshell-browser-qa/project-api-publisher-verification.json`.
This is publisher/file verification, **not** target-runtime qualification or
application promotion.

The canonical source correction:

- Admits active, currently unchanged VM-local account subjects for a deliberately
  restricted project adapter; it does not change the legacy token verifier into
  a universal platform-token verifier.
- Stores project ownership as `vm-local:<account UUID>`, not the account email.
  Identical hosted/local email addresses do not join project inventories.
- Rechecks account activation and role against the database on each admitted
  project request. Viewers cannot write; operators cannot delete; local roles
  never become hosted/legacy admin or Clerk identity.
- Dispatches these operations before unrelated legacy routers' unscoped admin
  middleware. The first exact-build test caught this second blocker after
  token-level tests had passed.
- Removes request-time audit schema creation from the dedicated cloud build.
  Its runtime role intentionally has no DDL authority. Actual audit/receipt
  inserts remain mandatory attempts and still report missing-schema/write
  failures rather than silently claiming collection.

Admission currently covers project list/create, subject-owned project
read/update/delete, and subject-owned project statistics. Other project
subresources and unrelated protected operations return an explicit denial
pending their own ownership/authority review. This is **not** qualification of
the full QS workflow, Composer workspace creation, or all applications.
Imported projects will need an explicit approved local-subject mapping.

Verification completed:

- 85 focused API tests passed; API typecheck passed.
- The replacement cloud API build completed with closed public setup and
  automatic startup/schema/seed/worker suppression retained.
- The final exact archive passed two cold-boot cycles with a disposable
  PostgreSQL instance, a DML-only runtime role, and no external network route.
  Both roles read their own seeded projects and did not see matching-email
  hosted projects. Viewer writes and cross-owner read/write/delete were denied.
  Create/edit/restart/readback/delete and post-delete denial passed.
- Database schema and known seed counts stayed unchanged. Operational audit
  rows and local-subject receipts were actually retained. Audit signing was
  **not** qualified; no fixture signing authority was invented.
- Six successor-preparation guard tests and seven isolation/readback tests
  passed. The successor reuses the independently verified prior production
  dependency tree only after checking dependency declarations are unchanged;
  all ten browser payloads remain unchanged.

Retained local report:
`generated-artifacts/workspace-governance-pr/generated-artifacts/cloud-api-cold-boot-report.json`.
That report is bound to the exact candidate digest. Its local runtime was
Node `v20.20.0` and PostgreSQL `16.10`; it does **not** qualify the VM's separately
pinned Node binary or exact PostgreSQL version.

The previous automation browser session had expired. After a new operator
Google sign-in handoff, the existing project and running VM were freshly
observed. Cloud Shell reattached, the existing port-8080 listener remained
present, and its health route reported installed web manifest
`ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072`.
No tunnel/service restart or VM modification was needed for that access check.

At that checkpoint, the signed successor still needed a separately qualified
account/database-preserving **API-capable** promotion controller, target-runtime
checks, rollback qualification, and real browser acceptance. The subsequent
upgrade satisfied its controller/native/promotion checks; independent current
service and browser acceptance remain pending.
The existing web-only updater must not be used to imply or perform an API
upgrade, and first-install provisioning must not be repeated.

The source-only change export is retained at
`scripts/cloud/project-api-source.patch` for the pinned canonical source
worktree. It includes the repair and its tests without unrelated worktree
changes; it is not a signed installation controller.

### Account-preserving API upgrade preparation (historical)

The separate API-capable upgrade controller and exact-byte handoff were prepared
locally before the later successful run recorded above:

- Handoff: `generated-artifacts/gp-cloud-project-api-live-update.zip`
  (80,424,994 bytes).
- Handoff SHA-256:
  `2e92074a0f7c02961ca387b229c186f48b2aa9f1fa8ac06d7c6f3c7daee64fc0`.
- API candidate remains
  `a7338909369d16d916b7cd9c286ba6bc81747646d0afa8de1bc461b3bf2a737a`.
- The existing API and browser release identities remain distinct. The new
  controller retains the existing environment file, accounts, state, schema,
  browser process, sandbox and older immutable rollback controls. It does not
  rerun provisioning or enable host boot.
- Before an API switch, the controller requires a root-private local database
  dump with readable archive inventory and a synthetic Node/Sharp check using
  the exact new runtime on the target. It rehearses old-API restoration before
  final promotion and attempts restoration on failed switching or post-switch
  custody checks. Brief API interruptions are expected.
- Archive readability is **not** database-restore qualification, off-host
  recovery acceptance or signed audit-chain qualification. Local controller
  tests are **not** native target execution.
- 40 local checks passed: 15 controller failure/preservation tests, four exact
  handoff checks, 11 successor-staging tests, and 10 existing web-updater tests.
  The exact handoff reconstructed its pinned complete archive from the new API
  payload and unchanged predecessor archives. Its launcher also passed
  `--verify-only` without contacting Google.
- The application release's publisher signature was verified again. The new
  installation controls are separately checksum-bound and operator-admitted;
  they are not represented as separately publisher-signed.

The subsequent restore-and-upgrade attempt restored Google sign-in and completed
a fresh read-only baseline: the expected project was active, existing
`activate-canonical.py --verify-config` exited zero, target Node was v24.22.3,
and both existing API/browser services were active, boot-disabled, with no
drop-ins or pending daemon reload. The new Cloud Shell session had no local
8080 tunnel; its connection refusal was not a VM failure.

The upgrade did not start. Direct browser attachment rejected the 80 MB ZIP
at its 50 MiB limit. A subsequent 40 MiB binary-part attachment lost the browser
connection; bounded same-context recovery failed. No confirmed upload,
extraction, launcher execution or VM mutation followed.

A replacement private transport was then prepared and locally verified:
`scripts/cloud/private-handoff-transfer.mts` uses the existing private storage
and tests anonymous denial with a harmless sibling object before uploading the
software. Only a roughly 3.5 KB, mode-0600 helper needs browser upload. Its
short-lived, object-specific download grant is never printed or committed; the
download checks the exact original ZIP size/checksum before atomic publication.
Seven downloader fixtures passed, including existing-file preservation,
corruption, size limits and redirect denial. This is transport preparation,
not VM upgrade evidence.

The replacement Google sign-in handoff timed out. The temporary software object
was subsequently deleted with its exact generation precondition, and the local
grant-bearing helper was removed. At that checkpoint, the target backup, native
probe, API promotion, rollback rehearsal, browser acceptance and project import
were unexecuted. The later successful promotion above supersedes those target
execution statuses; browser acceptance and project import remain pending.
Do not retry a timed-out handoff automatically or infer successful
sign-in. Restore authorized access before resuming the approved upgrade, and
prepare a fresh scoped download grant rather than reusing the revoked one.

## Not yet production acceptance

The installed correction is **not yet production-qualified**. Still required:

1. Resolve QS browser startup/delivery, then verify authenticated QS navigation,
   cross-application use, and sign-out. Customer Workspaces VM-local session
   readback/reload has passed; the complete product paths have not.
2. Session-exposure reconciliation before live data admission.
3. Source/target schema, dependency, and local-ownership checks before the
   authorized one-time QS project transfer. Hosted accounts and authority remain
   excluded; no data was copied in this installation.
4. Persistent-startup, recovery, backup, monitoring, and private-access-path
   acceptance. Host boot remains disabled.
5. Applicable service-boundary and information-handling acceptance. Neither
   publisher signing nor Google project selection establishes FedRAMP/CUI
   authorization.
6. Resolve or explicitly scope hosted-only workspace creation without treating
   VM-local account authentication as hosted customer-identity admission.

Preserve the existing VM, database, credentials, IAM, receiver isolation, and
immutable older releases. Do not rerun first-install account/database provisioning.
Do not rerun the successful launcher to resolve a browser sign-in problem.

## Retained evidence

- Sanitized live observations:
  `generated-artifacts/cloudshell-browser-qa/application-auth-live-installation.json`.
- Independent publisher verification:
  `generated-artifacts/cloudshell-browser-qa/application-auth-publisher-verification.json`.
- Exact handoff:
  `generated-artifacts/gp-cloud-application-auth-update.zip`.
- Local tests:
  `python3 scripts/cloud/test-stage-web-successor.py` and
  `python3 scripts/cloud/test-web-only-update.py` — 21 passing tests.
- Independent real-HTTP local startup evidence:
  `generated-artifacts/cloudshell-browser-qa/http-delivery/ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072/report.json`.
- HTTP-delivery harness rejection tests:
  `node --test scripts/cloud/test-cloudshell-http-delivery.mjs`.

The observations report is not itself a signed acceptance receipt.
