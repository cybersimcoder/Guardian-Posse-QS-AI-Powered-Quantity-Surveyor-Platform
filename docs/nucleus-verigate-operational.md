# Enrolled Nucleus–VeriGate host exchange

## Baseline reconciliation qualification — November 11, 2026

PR44 was merged into master as
`65ce0934dae2020c436f8793b84d7d3ded9f0d7a`. This candidate was reconciled
against that baseline without changing exchange, approval, authentication or
activation behavior. Only the source inventory conflicted. Source promotion
under the operator's protected-merge approval is separate from installing or
activating these adapters.

Current local checks passed:

- Fresh frozen offline installation across 37 workspaces, with install hooks
  disabled; shared-library and maintained Nucleus SDK builds.
- Full API typecheck and API production build.
- A separate API-policy TypeScript check including the new services, optional
  router, test files, exercise command and receiver child. Its ignored local
  configuration resolves Node types from this checkout's API dependencies.
- 54 focused exchange/broker/enrollment/wire/operator/safe-command tests.
  The actual HTTPS case used a separate local receiver child and disposable
  identities, retained the exact acknowledgement through restart and signing-key
  rotation, and denied repeat execution.
- 68 neighboring canonical-governance, approval, PCM route and local-account
  authority regressions.
- After explicit operator approval, all four guarded disposable PostgreSQL
  integration cases passed against the actual keyed canonical reader and
  session middleware, including the separate transfer decision, wrong-owner
  denial and tampered result-MAC rejection. The isolated cluster had no TCP
  listener or inherited application credentials and was removed afterward.
  These were synthetic test actors, not witnessed human approval.

The current total is 126 unique passing tests across ten files, not a
whole-monorepo or live installation acceptance claim. Earlier verification
statements below remain historical; the four database cases above were
explicitly rerun for this reconciliation.
No normal application, operator router, live authority/receiver, operational
database, Mac Keychain item or production identity was activated. No GUI changed;
the actual HTTPS/process tests are more direct evidence than an invented browser
surface. Existing host-only, synthetic-authority and hardware limitations remain.

Ready marking and merge additionally require final source-inventory verification,
current remote-state confirmation and all six exact-head protected CI contexts
plus Vercel. A local test result is not a hosted CI or deployment result.

## Current acceptance

**Software candidate, not production-ready.** No real operator enrollment,
human job/transfer decision, installed Mac Keychain invocation, or independently
operated receiver was witnessed. The test receiver is a separate local child
process, not a separately administered production service.

This remains `gp.verigate.nc2-host.v1`. Native RTOS dispatch, generated-codebook
CRTA, certification, hostile-process confinement and installation READY are
not established. The existing false readiness fields are intentionally retained.

## Implemented boundaries

- `verigateNucleusCanonical.ts` reads the retained broker state through read-only
  capabilities and authenticates the exact historical approval, request owner,
  committed admission and result publication against the canonical keyed audit
  stream. Each returned row's MAC is checked directly, not only membership in a
  previously verified list. Missing, unsigned, corrupt or truncated history denies.
- `verigateNucleusEnrollment.ts` requires an independently pinned administrator's
  Ed25519 signature over owner, workspace, source, requester, receiver, exact HTTPS
  endpoints and public credential history. Roles and issuer use different keys.
  Inventory updates preserve old keys, prohibit reassignment and one-way revocation
  reversal, and require the immediately preceding signed inventory digest.
- `retainNucleusEnrollment` verifies and retains the inventory lineage in a private
  local journal. Ordinary operational factories reject non-retained inventories.
  The journal is inside trusted local custody; it is not WORM or external rollback
  protection. Loss/replacement of it requires a separate enrollment decision.
- `loadEnrolledKeychainSigner` reads an existing operator-selected Mac Keychain item,
  checks correspondence with the enrolled public key, and keeps PEM in process memory.
  It never provisions a key, rotates one, falls back to files/environment credentials,
  or logs Keychain diagnostics. Public-key correspondence is not hardware attestation.
- `verigateNucleusWire.ts` signs owner-scoped requests and exact request-bound replies
  with separately enrolled source, receiver and authority keys. HTTPS is mandatory;
  redirects and ambient browser credentials are refused. Wire JSON is canonical-only,
  capped at 32 KiB and UTF-8 checked; duplicate keys are rejected. Each request has a
  five-second cancellation deadline. Issued-at and key validity windows are checked.
- `verigateNucleusOperational.ts` composes actual network clients with the outbox,
  canonical authority endpoint and receiver. The receiver's EvidenceReader queries
  the separately authenticated authority service, never sender-supplied expectations.
- `verigateNucleusHttp.ts` serves only the exact configured HTTPS path. It requires
  TLS on the actual socket, not a forwarded header. It adds no public application
  route or authentication exemption. Authentication failures disclose no private data.
- `verigate-nucleus-operator.ts` is an explicitly mounted optional router using the
  existing session authentication, admin gate and exact enrolled requester identity.
  It exposes review request, enqueue and delivery-only retry; never job execution.
  Browser responses contain digests/status only, not reconstructible artifacts.

## Separate execution and transfer approval

The ordinary job approval does **not** authorize raw-data export. The operator
router's transfer-review operation creates only a PENDING canonical action
(`verigate.nc2-host.transfer`). It binds:

1. Exact completed job digest.
2. Exact transfer evidence digest (including the receipt/encoded artifact).
3. Owner, workspace, source, receiver and exact HTTPS destination digest.

The existing authenticated Governance Operations approval surface must decide
that action separately. No new endpoint approves it automatically. The canonical
reader returns no transfer grant while it is pending, missing or corrupt.

Both sender and receiver require that exact retained grant before artifact
delivery/readback. Before the grant, the source's authority request contains
only the job ID, not encoded bytes. Default canonical publication remains hashes
and references only. Do not expose either private SQLite store through downloads.

## Operator-controlled installation procedure

These are integration steps for the installation administrator, not permission
to modify the existing physical Hub or to deploy a cloud service.

1. Pin the reviewed PR source and maintained SDK/toolchain. Keep this host profile
   separate from native RTOS acceptance, telemetry profiles and codebook CRTA.
2. Identify the actual owner/workspace/source and canonical authenticated requester.
   Do not infer hosted ownership from a local token or rebind another owner's job.
3. Select independently administered receiver and canonical-authority HTTPS endpoints.
   Provision normal certificate/hostname validation; never disable TLS validation.
   The receiver needs network access to the separately authenticated authority reader.
4. Have the authorized administrator approve and sign the public enrollment inventory
   using its separately pinned existing issuer credential. Record the real approver
   and approval reference. Self-signed inventory with a self-supplied issuer pin is
   not operator-approved enrollment.
5. Independently install the approved public inventory and issuer pin at each role.
   Call `retainNucleusEnrollment` against that role's private persistent journal.
   Do not delete the journal to bypass a rejected rollback or missing-key-history update.
6. On the Mac source, load only the explicitly approved existing Keychain credential
   with `loadEnrolledKeychainSigner`. Authority and receiver signing credentials must
   use their own separately approved native custody. The factories accept an enrolled
   in-memory signer for installations whose existing custody is not macOS Keychain;
   this does not itself implement or qualify that platform's credential store.
7. Compose the authority with the installed broker's **read-only** retained evidence
   methods and the exact historical approval reader used by that broker. For local
   account approvals, retain the historical local-authority stamp; never substitute
   the live eligibility reader or recreate an approval from its email label.
   `canonicalNucleusReader` uses the real canonical PostgreSQL reader and verifier.
8. Serve `createCanonicalAuthorityEndpoint` and `createEnrolledNucleusReceiver`
   separately through `nucleusHttpsHandler` on operator-managed HTTPS listeners.
   For example, an installation can pass the handler to Node's `https.createServer`
   with its approved TLS options. Configure bounded header/request timeouts and
   supervision at installation level. No module starts those listeners automatically.
9. Compose `createEnrolledNucleusSource` on the actual source host and explicitly
   mount `createNucleusVeriGateOperatorRouter` inside the existing authenticated API
   under a reviewed path, for example `/verigate-nucleus` **inside** the `/api` router.
   Do not mount before/bypass authentication, disable existing auth, or create a
   second unauthenticated execution route. This candidate does not auto-mount it.
10. Have the real operator request, inspect and approve the exact ordinary job using
    existing controls. Run it once and publish its hash-only canonical evidence.
11. Request the separate transfer review. Inspect its evidence and scope digests and
    destination through Governance Operations; approve only specifically permitted
    non-sensitive input. This is the raw-custody decision.
12. Enqueue once, then invoke delivery-only retry. Completion requires matching
    authenticated acknowledgement **and** exact receiver-retained readback.
    Never rerun a consumed/SPENT/UNKNOWN job to repair transport.

### Optional operator endpoint contract

When explicitly mounted under the example prefix above, all three operations
require an existing authenticated admin session whose verified email exactly
matches the enrolled requester. Bodies are strict empty JSON objects:

| Method/path | Result |
|---|---|
| `POST /api/verigate-nucleus/jobs/{id}/transfer-review` | Pending canonical review ID, scope and digest; not an approval |
| `POST /api/verigate-nucleus/jobs/{id}/enqueue` | Approved retained envelope's digests only |
| `POST /api/verigate-nucleus/jobs/{id}/deliver` | Delivery/readback result for the existing retained envelope |

Unknown body fields, caller authority, supplied envelope/owner/destination,
unverified email headers and wrong-owner admin sessions are rejected.
These optional routes are not part of normal startup or the public API contract
until an installation explicitly integrates them.

## Key history and recovery

Retirement and revocation differ. Retirement ends new use at `validUntil`, while
old envelope/acknowledgement signatures remain verifiable at their original
issuance time. Revocation denies that credential's history as well. Never rewrite
an old receipt or replace a retained acknowledgement with a new signature.

Changing signing keys requires an operator-signed inventory update that retains
all historical records. Fresh RPCs require currently usable credentials. The
receiver returns its originally retained acknowledgement, even when the active
source and receiver keys have changed. The outer readback reply uses the current
receiver key; the retained acknowledgement uses its historical key.

An outage, deadline, lost reply, malformed response or missing readback leaves
the source pending. The receiver may commit after a caller disconnects; the
exact retry recovers that record. Signed readback is historical acceptance, not
a continuing availability assertion. Private stores remain inside the trusted
process/filesystem boundary.

## Historical verification and remaining live gates

Earlier software checks performed with disposable, explicitly synthetic identities
(current-run results and omissions are recorded above):

- 54 focused tests: existing broker/exchange/safe-command plus operational,
  enrollment, wire and authenticated operator-route coverage.
- Actual HTTPS with a separate receiver child process; exact retention/readback,
  lost response after commit, outage/restart and simultaneous source/receiver
  signing-key rotation without re-executing Nucleus.
- Four guarded disposable-PostgreSQL integration tests, including the real keyed
  canonical reader, actual session middleware, separate transfer approval, owner
  denial and altered-result MAC rejection. API-session tokens remain test actors,
  not evidence that a human reviewed a real job.
- Focused strict TypeScript compilation, including the test child and operator router.

Before any production-ready claim, retain operator-witnessed evidence for every
installation-specific gate: approved native custody, public-pin enrollment,
actual human job and transfer approval, independently administered receiver
retention/readback, wrong-owner denial, historical-key recovery, outage recovery
and no repeat execution. None may be replaced with a fixture or label.

No live receiver URL, authority URL, owner/workspace enrollment, issuer public pin,
approved custodian, designated approver or permitted transfer input has been
provided for this session. These are explicit remaining blockers, not defaults
the code is allowed to invent.
