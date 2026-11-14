# CMMC Level 2 — audit logging and receipted-event hardening

## Scope and decision

Baseline: the nine Audit and Accountability (AU) requirements in the CMMC
Level 2 / NIST SP 800-171 Revision 2 baseline. This document is an engineering
gap record, not an approved policy, assessment result, certification or claim
that any objective is MET. Contract, enclave and assessor scope must be confirmed.

Authoritative sources reviewed:

- [DoD CMMC Level 2 Assessment Guide, version 2.13](https://dodcio.defense.gov/Portals/0/Documents/CMMC/AssessmentGuideL2v2.pdf)
- [DoD CMMC Model Overview](https://dodcio.defense.gov/Portals/0/Documents/CMMC/ModelOverview.pdf)

This candidate adds receipt verification, private custody, optional continuity
monitoring and native log diagnostics. Its process-health counter helpers are
not connected to an API completion collector. No `gp.api-audit.v2` capture or
one-year retention guards are implemented here. Zero counters mean no observed
instrumentation, not healthy or complete collection.

The API record contract and retention safeguards below are outstanding design
requirements, not descriptions of deployed behavior. Existing events and receipts
remain unchanged. This candidate does not establish OS-wide, login-provider,
early-middleware, network-appliance, Mac/Pi, file-system, aborted-response or
complete CUI-enclave event coverage.

## Required API record contract — not implemented in this candidate

A future completion collector must retain a server-generated correlation ID,
request start and completion times, monotonic elapsed duration, action/method,
resource path, response status, outcome, event classification, real socket peer,
and actor provenance. It must exclude query strings, request bodies, headers
and user-agent retention from this path. Paths must be bounded, with truncation
explicitly recorded. The peer may be a proxy; untrusted forwarded headers must not
be treated as the originating workstation.
The outcome must describe the observed HTTP response, not independently verified
business effects or proof that a denied operation had no side effects.

Verified installation operators must be explicitly distinguished from authenticated
accounts. Neither a device identity nor an account/session proves that a unique
human performed the action. Anonymous and unverified claims must never receive
account-attributed AUR receipts.

The proposed audit event and its AUR receipt must share one database transaction.
The collector must use the shared transaction appender and PostgreSQL stream lock,
with separate streams for authenticated accounts. It must retain the exact canonical
receipt-hash preimage in audit metadata and bind the AUR resource reference to the
event's database ID. Existing generic chain helpers alone do not establish this
completion-collector integration.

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

The diagnostic helper can emit independent stderr warnings and retain failure
counts for the process lifetime. Its collection callbacks are not wired to a live
collector here. The normal offline launcher captures stderr in bounded private
files. Neither emitting an alert nor reading counters proves that designated
personnel received or acted on an alert.

## Requirement-to-evidence gap record

| Requirement | Implementation support | Evidence or decision still required |
|---|---|---|
| AU.L2-3.3.1 — system auditing | Existing receipt verification and private custody; no new completion collector or minimum-retention guards | Implement and qualify the proposed record contract and approved retention policy. Approve the complete event catalogue; demonstrate source coverage, capacity, backup and restore. Small rotating service logs are not long-term retention. |
| AU.L2-3.3.2 — user accountability | Existing account and installation-operator boundaries; proposed API provenance contract remains unimplemented | Unique personnel-account assignment, shared/service-account controls, authentication/session linkage and representative human traceability tests. |
| AU.L2-3.3.3 — event review | Historical receipt verification; no automatic assessment determination | Named reviewer, approved event-selection review procedure/frequency, completed reviews, approved changes and incident-driven event-catalogue updates. |
| AU.L2-3.3.4 — audit-failure alerting | Diagnostic warning/counter helper and optional continuity-monitor alerts; completion-collector instrumentation is not connected | Connect and qualify collector failure instrumentation. Approve recipients and triggers; test delivery, acknowledgement/escalation and independent durable incident retention during outages. Counters reset at restart. |
| AU.L2-3.3.5 — correlation | Existing record/receipt verification; proposed completion-event correlation is not implemented | Implement the proposed collector binding, then demonstrate joined review, analysis, reporting and response across actual authorized sources. |
| AU.L2-3.3.6 — reduction and reporting | Bounded read-only log tails; existing authorized search/export and evidence snapshots | Assessor-selected on-demand reports, source fidelity checks, access restrictions and evidence that reductions do not change originals. A tail is not a complete export. |
| AU.L2-3.3.7 — authoritative time | Existing timestamps and read-only API-host clock collector; proposed completion timing is not implemented | Approve and configure authoritative time sources for each in-scope device; demonstrate synchronization, drift monitoring and response. Host-generated timestamps remain un-attested. |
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

## Retention design — approval and implementation not established here

A previous draft described a minimum of one calendar year (`P1Y`). This candidate
does not establish that policy approval or implement its enforcement. A retention
period is an organizational decision, not a universal CMMC-mandated duration.
Any future API-event receipt contract must bind the approved policy identifier
and duration.

Required database guards would reject UPDATE of new `gp.api-audit.v2` audit originals
and API-linked AUR receipts, and reject DELETE until the approved period has elapsed
from the database record's `created_at`. Those guards are not implemented here.
There is no automatic deletion,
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
