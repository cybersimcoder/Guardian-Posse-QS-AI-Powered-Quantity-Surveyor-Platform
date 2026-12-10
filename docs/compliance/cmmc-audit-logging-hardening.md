# CMMC Level 2 — audit logging and receipted-event hardening

## Scope and decision

Baseline: the nine Audit and Accountability (AU) requirements in the CMMC
Level 2 / NIST SP 800-171 Revision 2 baseline. This document is an engineering
gap record, not an approved policy, assessment result, certification or claim
that any objective is MET. Contract, enclave and assessor scope must be confirmed.

Authoritative sources reviewed:

- [DoD CMMC Level 2 Assessment Guide, version 2.13](https://dodcio.defense.gov/Portals/0/Documents/CMMC/AssessmentGuideL2v2.pdf)
- [DoD CMMC Model Overview](https://dodcio.defense.gov/Portals/0/Documents/CMMC/ModelOverview.pdf)

The first implementation strengthens API operations reaching the shared audit
middleware. It is **not** proof of OS-wide, login-provider, early-middleware,
network-appliance, Mac/Pi, file-system, aborted-response or complete CUI-enclave event coverage.
Existing events and receipts remain unchanged; new schema-versioned records
are distinguishable from historical records.

## Implemented record contract

New completed API operations retain a server-generated correlation ID,
request start and completion times, monotonic elapsed duration, action/method,
resource path, response status, outcome, event classification, real socket peer,
and actor provenance. Query strings, request bodies and headers are not collected.
User-agent retention is disabled for this path. Paths are bounded, with truncation
explicitly recorded. The peer may be a proxy; untrusted forwarded headers are not
treated as the originating workstation.
The outcome describes the observed HTTP response, not independently verified
business effects or proof that a denied operation had no side effects.

Verified installation operators are explicitly distinguished from authenticated
accounts. Neither a device identity nor an account/session proves that a unique
human performed the action. Anonymous and unverified claims never receive
account-attributed AUR receipts.

The new audit event and its AUR receipt share one database transaction. The audit
chain uses the shared transaction appender, locking the stream in PostgreSQL
before reading its predecessor. Authenticated accounts have separate streams.
The exact canonical receipt-hash preimage is retained in the audit metadata;
the AUR resource reference binds the event's database ID.

Both authentication mechanisms remain explicit: an event HMAC does not
authenticate an unkeyed AUR receipt, and vice versa. Missing keys do not cause
generated/demo signing keys or retroactive signatures. Application-local HMAC
is not a public signature, externally trusted timestamp or proof of a deployed
FIPS-validated cryptographic boundary. A complete replay check still requires
the verifier, historical keys and independently retained head anchors.

## Complete AUR verification and controlled rotation

The new v2 receipt format signs its serial, key ID, original action declaration,
previous tag and full predecessor commitment. At first v2 capture or after an
unsigned interval it also binds a digest of every retained prefix receipt.
Original rows and tags are not rewritten. That boundary is an authenticated
snapshot of retained bytes, never retroactive authentication or human approval.

The administrator-only **Hub Logs → Verify AUR receipts** view uses a paginated
repeatable-read database snapshot, not the old latest-100 route. It verifies
v1/v2 HMACs, original legacy-key mapping, serial continuity, history boundaries
and API receipt/source preimages. Missing keys, missing sources, unsigned
intervals, structural errors and empty captures remain explicit. A missing or
mismatched independently retained snapshot pin cannot produce complete pinned
verification. Tail removal is detectable against that exact pin; newer legitimate
receipts also change a live digest.

The private bundle endpoint and offline `scripts/offline/verify-aur.mjs` command
use the same maintained cryptographic core. The tool requires owner-private key
files, never embeds or exports secrets, and has no network dependency. Its
default scope is the whole retained snapshot. Separately authorized
`authenticated-suffix` verification can qualify a specifically reported new
interval while the whole-history verdict still exposes earlier gaps.

`COMPLIANCE_RECEIPT_KEY_ID`, verify-only `COMPLIANCE_RECEIPT_KEY_RING` and stable
`COMPLIANCE_RECEIPT_LEGACY_KEY_ID` preserve old-key lookup across rotations.
Malformed configuration and a missing/mismatched signed predecessor prevent
misleading new signing. No production keys were generated or rotated by building
this feature. Database/CLI safety caps are explicit (250,000 receipts, 64 MiB);
timeouts or limits fail instead of returning successful partial evidence.

Source checks and disposable PostgreSQL tests do not establish actual installed
Hub/Pi qualification, independent anchor custody, validated cryptography,
one-year capacity or complete CUI-enclave event coverage. Event-HMAC streams and
Pi Ed25519 identities remain separate from AUR verification. Non-API action
hashes remain declarations until their domain-specific source evidence is checked.

### Protected baseline retention and passive observation

Administrator-owned complete bundles can now be retained to the existing private
archive destination, with create-only writes, exact-hash readback and an immutable
database reference. Account-scoped retrieval checks the authenticated owner's
expected file namespace, not just the index-supplied path. Native private
directories/files must have owner-only permissions; unsafe existing permissions
are rejected, not rewritten.

Optional monitoring uses a separately protected `GP_AUR_MONITOR_BASELINE`
manifest, never an automatically inferred database head. It compares the pinned
historical prefix and accepts legitimate append growth without silently
rebaselining. Five-minute scheduling requires explicit `GP_AUR_MONITOR_ENABLED=1`
and the appropriate activation authority; the default is disabled. Results are
stale after ten minutes or a configuration-baseline change.

Observations and alert lifecycles are retained in PostgreSQL, with separate
stderr failure warnings. Repeated active faults coalesce; first acknowledgement
is preserved, does not clear a fault, and recurrence after recovery opens a new
incident. A baseline switch never clears an unresolved prior-baseline fault.
DB/storage failures cannot produce a successful observation.

These controls do not demonstrate independent WORM administration, actual
designated-person delivery, unique human identity, trusted time or installed
operating effectiveness. Those gates remain explicit, and no automatic policy/
assessment score changes or external notifications were introduced.

Failures are emitted on an independent stderr path and appear in process-local
health, even if later writes succeed. The normal offline launcher captures
stderr in bounded private files. Neither emitting an alert nor reading counters
proves that designated personnel received or acted on an alert.

## Requirement-to-evidence gap record

| Requirement | Implementation support | Evidence or decision still required |
|---|---|---|
| AU.L2-3.3.1 — system auditing | Structured API records; transactional linked receipts; approved minimum one-year policy bound into new records; database early-deletion guards for new API audit events and API-linked AUR receipts | Approve the complete event catalogue and necessary record content. Demonstrate actual OS/enclave source coverage, installed retention safeguards, capacity, backup and restore. Small rotating service logs are not long-term retention. |
| AU.L2-3.3.2 — user accountability | Account subject/provenance, separate installation identity, server correlation and real peer | Unique personnel-account assignment, shared/service-account controls, authentication/session linkage and representative human traceability tests. |
| AU.L2-3.3.3 — event review | Versioned event classes and preserved historical records | Named reviewer, approved event-selection review procedure/frequency, completed reviews, approved changes and incident-driven event-catalogue updates. |
| AU.L2-3.3.4 — audit-failure alerting | Schema, event, receipt and transaction-commit failures emit independent structured warnings; failure count persists for process lifetime | Approve designated recipients and failure/capacity triggers; test end-to-end delivery, acknowledgement/escalation and independent durable incident retention during DB/process/storage outages. Counters reset at restart. |
| AU.L2-3.3.5 — correlation | Shared server-generated request ID, account streams, paired record/receipt references and event timestamps | Demonstrate joined review, analysis, reporting and response across actual authorized sources; preserve incident/work-item links and investigation records. |
| AU.L2-3.3.6 — reduction and reporting | Bounded read-only log tails; existing authorized search/export and evidence snapshots | Assessor-selected on-demand reports, source fidelity checks, access restrictions and evidence that reductions do not change originals. A tail is not a complete export. |
| AU.L2-3.3.7 — authoritative time | UTC ISO timestamps, monotonic request duration; existing read-only API-host clock collector | Approve and configure authoritative time sources for each in-scope device; demonstrate synchronization, drift monitoring and response. Host-generated timestamps remain un-attested. |
| AU.L2-3.3.8 — audit protection | Predecessor-bound HMAC envelopes, transaction locking, existing verification and native private-file protections | Provision and qualify independent event/AUR keys, restrict DB/file administration, protect tools/backups and retain independently protected head anchors. Test unauthorized read/write/delete, key recovery and backup restoration. Do not equate DB triggers or hashes with independently administered WORM storage. |
| AU.L2-3.3.9 — audit management | Native file viewer is read-only; does not grant service or key-management authority | Approve privileged audit-administrator subset; inspect all actual management paths, database/OS roles and service configuration; test allowed/denied changes and retain change approvals. |

All rows remain **assessment pending**. Software support is not an assessment
score and must not automatically update the CMMC catalogue to MET.

## Required event catalogue review

Inventory and test each source; a documented desired event is not a collected event:

- Authentication successes/failures, logout, session revocation and MFA changes.
- Access grants/denials, account/role/privilege changes and privileged operations.
- CUI-relevant reads, writes, exports, deletion and external transfer.
- Policy, security-tool, logging, retention, key and authoritative-time changes.
- Process/service start/stop, collector silence/failure, capacity exhaustion and recovery.
- Receipt/chain verification failures, missing references and key lifecycle changes.
- Device enrollment/revocation and denied commands.

Map expected fields, accountable owner, collection source, review triggers and
retention category for each. Service or installation identities must remain
distinct from the person approving or performing an action.

## Retention decision

The operator approved **a minimum of one calendar year** in this conversation.
The source policy records this as `P1Y`, not as a universal CMMC-mandated period.
New API-event receipt preimages bind the policy identifier and duration.

Database guards reject UPDATE of new `gp.api-audit.v2` audit originals and
API-linked AUR receipts, and reject DELETE until one calendar year has elapsed
from the database record's `created_at`. There is no automatic deletion,
retroactive signature or fabricated legal hold. Unrelated historic event families
are not silently relabeled as covered. The application database role still needs
independently tested privileges; a database owner/superuser can disable triggers,
truncate/drop tables or alter clocks. These guards are not independent WORM
storage and do not ensure backup retention or capacity.

After the minimum period, any disposal still requires an approved procedure
that preserves required archive/head-anchor evidence. No such purge was added.
Record readily retrievable periods, capacity planning, legal holds, archive
custody, disposal approvals and restore-test evidence in controlled organizational
policy, then qualify enforcement on each actual installation.

## Acceptance evidence before an assessment

1. On the installed Hub and every in-scope Pi, generate authorized representative
   allow/deny, write/read, privileged-change and collector-failure events.
2. Retrieve the exact retained bytes and canonical preimages, link request IDs
   to original rows and receipts, and verify each chain with authorized historical
   keys. Test alteration, missing interior records and external-head tail removal.
3. Inject controlled collector/schema/DB/storage outages. Show independent
   alert retention, delivery to designated personnel, acknowledgement, recovery
   and the explicit record of any collection gap.
4. Show approved retention/event-review/time/admin policies alongside observed
   effective settings, access-denial tests, completed reviews and recovery tests.
5. Place evidence and human-reviewed objective determinations in the existing
   **AI Governance Evidence** workspace. This document and the native log viewer
   do not create a second CMMC assessment system.

Source tests do not establish installation, native hardware qualification or
operating effectiveness over the assessment period.
