# Audit signing qualification — Mac Hub and existing Pis

**Work instruction:** GP-WI-AUDIT-001 · **Issued:** 2026-11-12  
**Status:** PREPARED — NOT EXECUTED ON INSTALLED HARDWARE  
**Entry point:** Part III of the Guardian Posse single operator manual.

This is a targeted work instruction, not a competing installer or permission
to change a working machine. It qualifies specific signing components; it
does not certify CMMC, the whole enclave or a FIPS-validated deployment.
The organization-selected minimum audit retention is **one calendar year**.
No automatic purge is authorized.

## 1. Establish the authorized qualification scope

Record the existing change/SOW authority, named key custodian, installation
administrator, operator, independent reviewer, maintenance window and rollback
owner. Preparing this procedure does not authorize key creation, config edits,
service restart, reboot, active testing, database changes or downtime.

Use the existing installation site card. Identify the actual:

- MacBook Pro decoder Hub, or separately scoped Mac mini/Mac Studio.
- Sovereign Pi 1: defensive observation/governance.
- HaK5/Pen Testing Pi 2: separately authorized assessment.
- Installed runtime roots, approved source identity, native services, database,
  local URLs, protected evidence destination and working recovery copy.

Do not assume another Pi exists or replace Pi 1/Pi 2 enrollment. Hardware
addresses, service names and source pins must come from the installed target,
not a diagram, workspace checkout or invented example.

Start every check **NOT_STARTED**. Use **PASS / FAILED / BLOCKED / NOT_APPLICABLE**
only with retained observations and a reason. Do not grant overall PASS while
one required component is blocked.

## 2. Separate the three key families

| Family | Supported mechanism | Boundary |
|---|---|---|
| API audit event chain | Local HMAC authority: `AUDIT_SIGNING_KEY`, non-secret `AUDIT_SIGNING_KEY_ID`, verify-only `AUDIT_SIGNING_KEY_RING`; `AUDIT_HMAC_ALG` supports `sha256`, `sha384`, `sha512` and defaults to `sha384` | Symmetric authenticated integrity, not a public signature or proof of human authorship. Historical verification uses each stored algorithm/key ID. |
| AUR audit-trail receipts | Independent `COMPLIANCE_RECEIPT_KEY`; HMAC-SHA256, at least 32 characters; v2 signs serial, key ID, predecessor commitment and historical snapshot boundary | `COMPLIANCE_RECEIPT_KEY_ID` selects the current key. `COMPLIANCE_RECEIPT_KEY_RING` is verify-only. `COMPLIANCE_RECEIPT_LEGACY_KEY_ID` identifies the original v1 key. Never silently overwrite IDs or discard history. |
| Pi source receipts | Existing owner-bound enrolled Ed25519 device identity and receiver admission | Independent from both Hub HMAC keys. Preserve original private keys, public fingerprints, enrollment, role and receipt continuity. |

Never reuse Hub audit/AUR material as Pi credentials, or copy Pi 1's identity
to Pi 2. `ADMIN_KEY`, login/session secrets, relay secrets and Nucleus codec
keys are not replacements for these signing keys.

`AUDIT_KEY_AUTHORITY=local` is the offline path. Use the exact supported value:
unknown authority names currently fall back to local and must not be interpreted
as an approved downgrade. The optional `aws-kms` path introduces network
dependencies and separate authorization. It is not an offline repair and does
not move the independent AUR writer into that HSM.

Node HMAC is not evidence of a deployed FIPS-validated module. Where validated
cryptography is required, leave that deployment requirement BLOCKED until the
actual approved cryptographic boundary is qualified.

## 3. Capture the baseline without exposing secrets

Using authorized local interfaces and effective service configuration, retain:

- Source identity, host asset/OS/architecture and observed UTC collection time.
- Current event key ID/authority/algorithm and retired key IDs, without values.
- Event and AUR keyed/unkeyed state separately.
- Last stored event/receipt references, chain stream, head and predecessor tags.
- Each Pi's existing node/owner/role, public-key fingerprint and last accepted
  receipt reference; distinguish local enrollment from receiver acceptance.
- Current logging-failure indicators, authoritative-time observation, database
  retention guards and the actual diagnostic-log location.

Do not run `printenv`, display or source an unreviewed environment file, paste
tokens into Terminal history, or attach raw configuration, private keys, key
rings, cookies, credentials or connection strings to evidence. A boolean
"configured" is not a successful signing or verification test.

On the Hub computer, the landing page's **Hub Logs** link opens
`/log-agg?view=native`. It is intentionally restricted to the native Hub's
verified local session. A cloud/LAN denial is not proof of a broken signer.
Native installation-operator access is not human/admin authority.

## 4. Check historical continuity before provisioning

Locate the relevant account audit streams and AUR history. Preserve all originals.
Determine whether a required stream includes unsigned rows, missing records,
unavailable historical keys or an untrusted starting head.

**STOP gate:** setting a key today cannot authenticate yesterday's unsigned
records. The current complete-stream verifier will not make an unsigned prefix
valid. Do not delete rows, rewrite tags, invent a predecessor, switch accounts,
reenroll devices or silently start a replacement stream to manufacture a pass.

The new AUR v2 writer records an explicit prefix-snapshot digest at the v1-to-v2
boundary and when signing resumes after an unsigned interval. It binds the exact
retained historical bytes from that boundary forward; it does not rewrite rows,
authenticate their original collection or record a human approval.

The verifier reports the unsigned interval separately from the authenticated
suffix. An authorized reviewer may qualify the explicitly named suffix only;
the whole historical stream must remain NOT_AUTHENTICATED where gaps exist.
Event-HMAC streams remain a separate mechanism: an AUR boundary does not repair
their unsigned prefix. A separately approved event-stream epoch migration is
separate release work, not authorized by this procedure.

## 5. Prepare recovery and custody before any approved edit

An authorized custodian must first protect the existing configuration and
signing material using the organization's encrypted, access-controlled recovery
process. Verify owner-only file/directory permissions and a witnessed isolated
restore. Store recovery material separately from receipts and from ordinary
source backups; never include it in a customer bundle or this manual.

Document non-secret custody references, authorized custodians, backup location
identifier, recovery test result and access restrictions. Never record key
values or a password-derived fingerprint. Do not remove retired verification
keys while retained evidence still depends on them.

Key-compromise recovery is distinct from routine rotation: record the suspected
exposure interval, revoke inappropriate access and preserve independently
protected anchors. Possession of an HMAC secret allows new MAC creation;
historical tags alone cannot prove that a compromised key was never abused.

## 6. Provision only under the existing approved local change

If the signing key already exists, preserve it and qualify it first. If absent,
the authorized custodian generates **separate cryptographically random secrets
on the assigned native host** using approved native tooling/secret storage.
For this software path, use at least 32 random bytes encoded as 64 hexadecimal
characters; the AUR writer's 32-character check alone is not an entropy standard.

Inject the event secret, unique non-secret event key ID, exact authority and
selected supported algorithm into the **existing native service's protected
configuration**. Inject the independent AUR secret separately. The Hub launcher
loads its existing `.env.offline`; preserve its path, owner, permissions,
existing variables and secret-loading syntax. Do not create a competing service
or assume a new Terminal's environment reaches an already-running daemon.

Do not print a generated secret, send it through chat/Replit, place it in a
command argument, echo it into logs, or claim a file-based/Keychain audit-key
loader exists merely because another product uses Keychain. This work adds no
new key loader and performs no provisioning.

An authorized configuration check must validate presence, permitted non-secret
settings, unique key IDs and readable recovery material without printing values.
Activation/restart uses only the target's separately approved native SOP and
maintenance window. Record before/after observations and the collection gap.
An unavailable custodian, unapproved change or unknown job is BLOCKED.

## 7. Qualify new Hub events and paired receipts

In the authorized local session, perform a benign read already in scope and a
separately approved representative allow/deny or change operation. Do not use a
destructive action merely to obtain an audit sample.

Retain the server-generated `X-GP-Audit-Correlation-ID` when available and locate
the corresponding `gp.api-audit.v2` event. Check:

1. Verified actor provenance; installation operator is not labeled a person.
2. Method/resource, UTC start/completion times, elapsed duration and HTTP outcome.
3. No request bodies, credential headers, query-string secrets or raw user agent.
4. `metadata.audit.retention.minimumPeriod` is `P1Y`; no automatic disposal.
5. Event `metadata.integrity.keyed` is true, with expected key ID/algorithm.
6. For an account-attributed request, the paired AUR receipt references
   `api-audit:<actual-event-id>` and independently has `keyed=true`.
7. Its action hash matches the canonical `metadata.receiptPreimage` bytes.

An anonymous/unverified request can have an authenticated event but intentionally
has no account-attributed AUR receipt. This is not a missing-person workaround.
HTTP success is not independent verification of the business effect.

Wait for asynchronous completion capture before reading back. Pending, absent,
unsigned or mismatched evidence is not PASS. The process counters are diagnostic,
reset at restart and do not replace retained rows or receipts.

## 8. Verify integrity, scope and access

Use an approved authenticated local client. API routes are relative to the
actual API origin from the site card; do not use guessed cloud/native ports.
Credentials must be supplied from approved protected storage, never URL
parameters, command history or an evidence screenshot.

| Existing interface | Actual scope and limitation |
|---|---|
| `GET /api/audit-evidence/chains` | Lists the authenticated account's retained stream references; listing is not verification. |
| `GET /api/audit-evidence/chains/verify?stream=<URL-encoded-actual-stream>` | Bounded account-exclusive verification; inspect its verdict, count, truncation, reason and anchor limitations. Do not pass an empty/truncated result as complete. |
| `GET /api/admin/audit/<actual-id>/verify` | Read-only event verification; requires the route's configured `X-Admin-Key` in addition to any enclosing authentication gates. A normal local operator session does not supply it. |
| `GET /api/admin/audit/chain/<URL-encoded-actual-stream>/verify` | Complete-stream verification subject to reported caps and historical keys; inspect all limits. Same additional admin-key requirement. |
| `GET /api/audittrail/chain` | Admin-gated retrieval of only the latest 100 AUR receipts. **Not** a cryptographic AUR verifier or complete-chain export. |
| `GET /api/audittrail/verify` | Authenticated administrator-only full consistent AUR verification. Separately reports original MACs, missing keys, unsigned history, prefix snapshots, signed suffix and API-source bindings. |
| `GET /api/audittrail/verification-bundle` | Authenticated administrator-only private full snapshot including source preimages and its checksum. Never contains signing keys. |

Treat event HMAC verification, canonical receipt-hash matching, AUR cryptographic
verification, Pi signature verification and receiver acceptance as separate
results. HMAC verification needs secret custody; it is not publicly verifiable.

Open **Hub Logs → Verify AUR receipts** with a verified administrator session.
The installation-operator session alone does not grant this access. Verification
is read-only. Exported bundles contain account identities and source preimages;
keep them in the approved private evidence destination, not public downloads or
chat. Preserve the displayed bundle digest separately under independent custody.
An exported checksum is not itself a signature or proof of independent custody.

The source-delivered standalone command uses only Node built-ins and performs
no network calls or installation:

```sh
test -n "${GP_AUR_BUNDLE:-}" && test -n "${GP_AUR_PRIVATE_KEYS:-}" && test -n "${GP_AUR_EXPECTED_SNAPSHOT:-}" || exit 1
node scripts/offline/verify-aur.mjs \
  --bundle "$GP_AUR_BUNDLE" \
  --keys "$GP_AUR_PRIVATE_KEYS" \
  --expected-snapshot "$GP_AUR_EXPECTED_SNAPSHOT"
```

Have the authorized custodian supply actual absolute file paths and the separately
retained digest through the existing approved local process. The keys JSON file
must be a regular, owner-private file with no group/other permissions, symlink
or hard-link aliases. It supports `currentKey`, `currentKeyId`, `legacyKeyId` and
`retired` (an array of `keyId`/`key` objects). Do not put secrets in the command,
manual, chat or ordinary evidence bundle. The source checkout contains both the
command and its shared core at `lib/governance-documents/aur-integrity.mjs`;
moving the command alone is not a complete transfer.

Exit **0** means the requested cryptographic scope matched the exact pinned
snapshot. Exit **2** means it was not qualified (including missing pin, unsigned
history, missing keys/sources, tampering or empty data); exit **1** means unsafe
inputs or the verifier could not run. Without a pin the result is never complete.
Only after independent scope approval, `--scope authenticated-suffix` can qualify
the specifically reported suffix; the whole-history verdict still exposes its gaps.

Use the exact exported bundle for repeatable pinned verification. A new legitimate
receipt changes a live head digest; a live mismatch alone is not proof of an
attack. Both online and offline tools reject silently truncated captures. Safety
limits are 250,000 receipts and 64 MiB, with paginated database reads inside one
repeatable-read transaction. Exceeding a bound or a DB timeout produces an explicit
failure, never a successful partial export. Requalify capacity against actual
one-year volume before calling the installed system ready.

**AUR verification gate:** a successful MAC alone is not enough. Require the
approved exact snapshot pin, available historical keys, required source preimages,
the reported scope and a nonempty complete capture. `keyed=true`, an unanchored
chain or a chain listing must never substitute for those gates. Non-API action
hashes are authenticated declarations; their original business inputs/effects
need separate domain evidence.

Test unauthorized reads/admin calls and normal operator separation without
exposing a credential. Retain denied outcomes. A valid event MAC does not prove
that a privileged database owner cannot delete a tail; retain an independently
protected chain head and test the verifier's anchor behavior.

## 9. Qualify the existing Pi identities independently

For each already-enrolled Pi, compare its retained public fingerprint, role and
owner/workspace binding with the pinned Hub enrollment record. Preserve the
private key and original custody store. A recent shared-bearer heartbeat or LAN
presence is not source identity.

Collect an already-authorized passive signed source receipt. Retain its exact
signed bytes, source signature/key ID, monotonic sequence or predecessor,
source and receiver times, enrollment reference, and durable receiver admission/
acknowledgement where that protocol supports one. Independently verify the
signature using the pinned public key and the actual delivered protocol.

If exact bytes, a signature verifier, trusted enrollment or receiver evidence
are unavailable, record the particular missing capability as BLOCKED; do not
create a synthetic substitute. Test bounded disconnect/reconnect recovery only
with explicit authority. Neither re-enrollment nor active Pi 2 scanning is part
of this qualification.

## 10. Exercise negative cases in an isolated recovery clone

Do not remove keys, edit production evidence, fill the production disk or stop
the working Hub to demonstrate a failure. With separate explicit test authority,
use a disposable, isolated restore with no live command/receiver authority:

- Alter a copied event/preimage/signature: verification must reject it.
- Remove an interior copied record: link verification must fail.
- Remove a copied tail: independent head-anchor validation must detect it, or
  the unimplemented detection remains a recorded gap.
- Remove signer access or make the cloned audit store unavailable: capture
  explicit unsigned/failure outcomes and independent retained alerts.
- Demonstrate designated-person delivery, acknowledgement and recovery;
  stderr output alone is not end-to-end alert delivery.
- Attempt premature deletion/rewriting with the actual scoped application
  database role; verify one-year guards and preserve the denied results.
- Restore protected evidence and keys; replay verification without reconnecting
  the clone as a live sender or granting active tool authority.

Compare tests with the organization's selected authoritative-time source and
capacity/backup procedures. Workspace tests are preparation, not native results.

## 11. Qualify rotation and recovery without stranding history

For the **event HMAC authority**, stage and test rotation in the isolated clone:
preserve the outgoing `{keyId,key}` privately in `AUDIT_SIGNING_KEY_RING`,
retain every earlier required entry, then select a fresh unique current key ID
and independent random current key. The ring is verify-only. Do not reuse key
IDs or overwrite old keys. Keep the actual JSON/shell encoding private and
validate parsing without displaying its contents.

Verify complete required historical streams and new records across the
boundary. A fresh new event is insufficient. Verify recovery after service
restart under its real configuration loader. Apply any production rotation
only under the approved change window and retain its bounded event gap.

For **AUR**, independently stage its supported v2 rotation:

1. Preserve the outgoing secret under its original key ID in
   `COMPLIANCE_RECEIPT_KEY_RING`; retain every earlier required entry. This ring
   uses the same private `keyId`/`key` JSON-array shape but is not the event ring.
2. For v1 receipts, pin `COMPLIANCE_RECEIPT_LEGACY_KEY_ID` to the actual original
   key's retained ID. The stable software default is `legacy`; never reinterpret
   it as whichever current key happens to be active after a rotation.
3. Assign the independent new secret and unique `COMPLIANCE_RECEIPT_KEY_ID`.
   A missing current key never borrows a retired key to sign. Duplicate IDs,
   malformed rings and short configured keys are explicit configuration failures.
4. Verify the predecessor and complete retained snapshot with old and new keys.
   The writer refuses a signed predecessor whose key is missing or mismatched.
   Reusing an outgoing ID for a different secret must fail, not produce a
   misleading transition.
5. Restore and verify the same pinned bundle in the isolated recovery clone.
   Test missing retired keys, secret/ID mismatches and unsigned-gap recovery.
   Retain separate verdicts for whole history and any specifically qualified suffix.

Only after those results and the approved native change may production activation
occur. If compromised, follow approved incident response; routine rotation never
retroactively resolves the exposure interval or supplies independent provenance.

For **Pi Ed25519 identity**, follow that device's supported owner-approved key
replacement/revocation protocol. This SOP never resets enrollment to make a
test pass and never treats an event-key rotation as device-key rotation.

## 12. Retain the qualification package and independent review

Use the existing private evidence destination and governed AI Governance
Evidence workflow. Record source hashes as checksums, not signatures. Include:

| Evidence/check | Retained result |
|---|---|
| Authority and scope | Existing change reference, hosts/roles, reviewers, UTC window; no credentials |
| Configuration | Non-secret authority/algorithm/key IDs and actual service loader; secret custody references only |
| Event traceability | Correlation, actor kind/subject, actual event IDs, source/time/outcome limitations |
| Event integrity | Verification result, bounds, historical keys/epoch gaps and independently protected head |
| AUR | Actual receipt references, canonical-preimage match and separate cryptographic-verifier verdict/gap |
| Pi 1 and Pi 2 | Distinct pinned public identities, exact signed bytes, verified source and receiver evidence |
| Retention/recovery | One-year effective guards, private backups, isolated restore and approved disposal limitations |
| Failure response | Injected condition, retained alert, named-recipient delivery/acknowledgement and recovery |
| Rotation | Separate event/AUR history verification, original v1 key mapping and Pi replacement restrictions |
| Final review | Reviewer identity, PASS/FAILED/BLOCKED per required check and unresolved actions |

Retain audit evidence for at least one calendar year, and retain protected
verification/recovery material for as long as retained evidence needs it.
Diagnostic log rotation is not assessment retention. Do not put secret recovery
material into ordinary assessment binders.

Close only the component gates actually demonstrated. Preserve remaining CMMC
AU requirements and organization-wide scope in the assessment gap record.
Overall **QUALIFIED** requires independent review and no required BLOCKED/
FAILED/NOT_STARTED check. No part of preparing this manual establishes that
the installed Mac, either Pi or the assessment has passed.

## 13. Retain protected baselines and qualify passive monitoring

The **Retained custody and passive monitoring** section of Hub Logs → Verify AUR
receipts provides administrator-only retention, retrieval, manual checks and
acknowledgement. None of these actions generates keys or repairs history.

1. Under the existing private-evidence authority, select **Retain private
   snapshot**. This captures the full bounded bundle, creates an exclusive
   private archive object/file and verifies readback before saving its index.
   Hosted mode uses existing private App Storage with create-only generation
   preconditions; native local mode uses the existing approved Hub archive
   destination. There is no cloud fallback for a local installation.
2. Verify the returned size, count, source scope and digest. The index is not
   the archive. Readback is a retention-time observation, not ongoing integrity
   proof. Download the retained bundle and baseline manifest; both remain
   retrievable from the account's retained-snapshot list after a page reload.
   An empty or over-limit capture is refused rather than truncated.
3. Protect the manifest separately through approved configuration control.
   It contains hashes and the exact archive reference, not signing keys.
   Set `GP_AUR_MONITOR_BASELINE` to that manifest's JSON only in the existing
   protected service configuration. Do not put it in the audit database or an
   ordinary request body and call that independent custody. The monitor ignores
   mutable index values when resolving its configured baseline.
4. **Run passive continuity check** verifies the retained object hash and pinned
   historical prefix against a fresh consistent source snapshot. Legitimate
   appended receipts are reported as growth, not tampering. A shortened chain,
   changed protected prefix, invalid snapshot, missing keys or unsigned history
   stays visible. The monitor never silently adopts a new baseline.
5. Scheduled checks are **disabled by default**. Only under the existing site/
   maintenance authority, add `GP_AUR_MONITOR_ENABLED=1` to the existing service
   configuration and activate through its approved native SOP. The passive
   schedule is five minutes and serializes across API processes using a separate
   PostgreSQL monitor lock. It grants no active scan, repair, containment,
   key-management or device authority.
6. Retain a manual/scheduled result, check its timestamp and prove the next
   scheduled result arrived. Observations older than ten minutes, clock reversal,
   or a different configured baseline are not fresh. A disabled scheduler or
   absent baseline must not be labeled continuous coverage.
7. Review the retained alert list. Repeated observations of one active fault
   update its count instead of generating a new incident each time.
   **Record acknowledgement** with a meaningful note; first acknowledgement is
   preserved and does not clear an active fault. An actual recovery closes its
   active state; recurrence creates a new, unacknowledged incident. Changing the
   baseline does not clear unresolved faults from a previous baseline.
   An unavailable or failed comparison cannot establish recovery either.
8. Inject only separately authorized isolated failures: object readback mismatch,
   protected prefix change, tail removal, missing configuration/keys, DB outage,
   and a process restart. Verify retained results, independent stderr warnings,
   denied unauthorized requests and acknowledgement persistence. A DB outage can
   prevent durable alert storage; it is explicitly reported, not treated as a
   successful check. Do not alter production evidence for this test.

New custody references are application-immutable and no purge was introduced.
Archive, monitor-run and alert capacity/backup/retention still need site
qualification against the approved minimum one-year policy. Do not delete an
archive merely because its index write failed; the failure warns about the
retained orphan and requires controlled reconciliation.

Local archive roots, account directories and files must already be owner-private.
The implementation rejects unsafe permissions, aliases, symlinks, occupied files
and mismatched ownership; it never silently chmods a working installation.

Private storage and a configured pin are not proof of independently administered
WORM storage. The tool keeps `independentCustodyVerified=false` and
`recipientDeliveryVerified=false`. A console acknowledgement proves an account
action, not a unique human or end-to-end external delivery. Qualify separation of
duties, authoritative time, designated recipients, delivery/acknowledgement and
Mac/Pi operating effectiveness before claiming those objectives are met.

## 14. Azure Government audit adapter — available, disabled, not qualified

This optional adapter applies to the compliance audit **envelope** only. The AUR
receipt chain, its portable verifier and Pi signing remain unchanged. Installing
the dependencies neither creates an HSM/key nor selects this provider.

The following are configuration names, **not an activation instruction**.
Do not set them on a running installation without the existing maintenance,
egress, data-custody and target-acceptance authority:

| Setting | Meaning |
| --- | --- |
| `AUDIT_KEY_AUTHORITY` | Explicit `azure-government-hsm` selection; local remains the default |
| `AUDIT_AZURE_GOV_ENABLED` | Separate explicit `1` gate; absent means disabled |
| `AUDIT_AZURE_GOV_KEY_VERSION` | Exact HTTPS Government Managed HSM `/keys/name/version` identifier; no unversioned alias |
| `AUDIT_AZURE_GOV_TENANT_ID` | Expected managed-identity tenant UUID |
| `AUDIT_AZURE_GOV_MANAGED_IDENTITY_CLIENT_ID` | Optional user-assigned managed-identity client UUID; absent selects the host system identity |
| `AUDIT_AZURE_GOV_VERIFY_KEY_VERSIONS` | Protected JSON array of retained historical version identifiers; default `[]`, excludes current version |

Only canonical `*.managedhsm.usgovcloudapi.net` version URLs are accepted.
Public-cloud vaults, user information, alternate ports, URL escapes, query/
fragment overrides and arbitrary record-supplied destinations are refused.
Key identities bind HS384 and the SHA-256 digest of the exact version URL;
verification resolves them against the protected current/history registry.
Retain that registry independently of mutable audit rows. Do not recycle an
identity or destroy a historical key version needed for retention.

Authentication uses the host's Azure managed identity, never developer CLI or
environment-secret credential fallback. The adapter checks the SDK-issued
token's tenant; Azure validates the token signature and HSM authorization.
Separately qualify identity ownership, key-scoped sign/verify permissions,
network/private-endpoint controls and the absence of key-administration rights.
SDK metadata reads may be denied: the SDK then uses remote signing/verifying.
No application permission to export key material is required or added.

The adapter sends the exact canonical message bytes through remote `HS384`
sign/verify, not SDK `signData`/`verifyData` pre-hashing. Test vectors and the real
SDK wire-format test use simulated responses only; they do not establish the
actual service's semantics, module certificate or Government-region availability.
Live known-answer/interop qualification is still required before activation.

Each adapter operation has a ten-second caller deadline and cancellation signal;
HSM transport retries and redirects are disabled. Payloads over 4096 UTF-8 bytes
are refused. Measure normal audit payload sizes and target service latency before
acceptance. SDK/identity cancellation and actual network behavior require live
qualification; a deadline is not proof that an external service stopped work.

Failures produce explicit unsigned envelopes with static diagnostics, never a
local-key fallback or fabricated MAC. Existing operation-specific audit/PQC
policy still determines whether the associated operation must fail; this adapter
does not create a global shutdown or containment authority.
`ENCLAVE_OFFLINE=1` refuses Azure operations. Historical Azure verification also
requires explicit provider selection/enabling and live HSM access; this is not
an independent offline verifier.

Successful calls keep both `cmvpValidated` and `potentialCmvpValidated` false.
Neither configuration nor API success proves deployed FIPS qualification.
Retain applicable certificate/security-policy, service/region authorization,
tenant/identity/RBAC evidence and live rotation/outage/rollback results. The
platform FIPS readiness gap must remain open until the actual scope is qualified.
No key, provider setting, assessment score or installed-host setting was changed
by adding this adapter.

References: [Managed HSM algorithms](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/about-keys-details),
[Managed HSM JavaScript SDK](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/quickstart-javascript),
and [Azure Government endpoints](https://learn.microsoft.com/en-us/azure/azure-government/compare-azure-government-global-azure).
