# Threat Model and Ohio HB 96 Operational-Readiness Assessment

**Assessment date:** August 25, 2026  
**Scope:** Guardian Posse on-prem Hub, LSOA desktop/offline deployments, governed codec/codebook operation, relay services, Pi mesh, and Pen Testing Pi C2.  
**Status:** Security engineering assessment, not legal advice or a certification of statutory compliance.

## Ohio HB 96 applicability

Ohio House Bill 96 enacted Ohio Revised Code §9.64, **Political subdivision cybersecurity**, effective September 30, 2025. It applies to an Ohio county, township, municipal corporation, or another governmental body responsible for activity in an area smaller than the state. A commercial vendor is not automatically a covered political subdivision merely because it sells software to one. However, a Guardian Posse deployment operated by such an entity, or a contract that incorporates these duties, needs to support the customer’s compliance program.

The implementation dates published by the Ohio Auditor of State are:

| Covered operator | Cybersecurity program due |
| --- | --- |
| County or city | January 1, 2026 |
| Other covered political subdivision | July 1, 2026 |

The statute requires a formally adopted program that protects the availability, confidentiality, and integrity of data and IT resources; is consistent with generally accepted practice such as NIST CSF or CIS Controls; addresses risk, impact, detection, incident communications/containment, recovery, and employee training. After discovery of a covered cybersecurity or ransomware incident, the political subdivision must report to Ohio DPS/OCIC within seven days and the Auditor of State within 30 days. A ransomware payment needs formal legislative approval that states why payment is in the subdivision’s best interest.

Primary sources:

- [Ohio Revised Code §9.64](https://codes.ohio.gov/ohio-revised-code/section-9.64)
- [Ohio Auditor of State Bulletin 2025-007](https://ohioauditor.gov/publications/bulletins/2025/2025-007.pdf)

## Project overview

Guardian Posse combines a TypeScript/Express API, React web artifacts, PostgreSQL persistence, optional cloud integrations, and several customer-operated components:

- LSOA local desktop/local-Hub services for local model operations, governed lossless NC2 compression, evidence receipts, and optional Hub synchronization.
- A Pi/Hub mesh that handles health information, offline receipt queues, topology, and recovery events.
- A Pen Testing Pi C2 service with explicitly configured API-key access and CIDR-scoped active scanning.
- A public relay surface used for cross-platform callbacks and read-only proxying.

The principal deployment concern is not the browser UI. It is preventing a network or local-process attacker from turning a relay, installer, receipt channel, or optional cloud integration into a command path or a data-exfiltration path.

## Assets

- **Operational and source corpus data** — nuclear, customer, and project records; source corpus bytes must never be silently moved to cloud services or retained outside an approved customer policy.
- **Node and relay credentials** — enrollment tickets, node-specific bearer credentials, Hub keys, HMAC/shared relay keys, and administrator credentials.
- **C2 authority** — command queues, scan scopes, relay results, and any path that changes a measurement, topology, firewall policy, or agent state.
- **Evidence and audit records** — hash-linked receipts, telemetry, manifests, codebook provenance, and incident reports.
- **Offline installer and update chain** — desktop/Pi artifacts are an administrative trust boundary because compromise can create durable access to customer infrastructure.

## Trust boundaries

- **Browser/operator to API** — browser input and UI authorization do not substitute for route-level server authorization.
- **Public relay to internal project data** — a cross-platform callback must authenticate the calling service, bind it to an expected project/job, protect against replay, and be rate limited.
- **Desktop installer to Hub** — an installer must obtain the Hub endpoint from a trusted deployment configuration, not an attacker-controlled request header.
- **Enrolled node to Hub/C2** — per-node credentials require scope, expiration/rotation, replay protection, and telemetry integrity checks.
- **Offline/enclave to network** — application egress protection is defense in depth; host firewall, network segmentation, and physical/administrative air-gap controls remain separate requirements.
- **Approved source corpus to codebook artifact** — corpus bytes, manifest, artifact, and evidence must have explicit access, retention, encryption, and deletion rules.
- **Authenticated operator to CUI enclave** — CUI intake is available only to a
  verified server-side identity. Tenant and owner scope are derived from that
  identity; caller-supplied email or tenant labels do not grant access.
- **CUI plaintext to encrypted vault** — plaintext exists only in bounded
  process memory while the enclave compresses, verifies the exact-byte
  round-trip, and envelope-encrypts it. The vault stores ciphertext and wrapped
  per-object data keys; generic object download, analytics, logs, hosted AI,
  email, SMS, and unapproved relay paths are outside this boundary.
- **CUI outbox to recipient** — queueing is not delivery. A transfer can be
  acknowledged and released only to a pre-authorized recipient/purpose whose
  authenticated principal and registered mTLS certificate fingerprint both
  match. Nonces, expirations, idempotent acknowledgement, revocation, and the
  append-only receipt chain are checked before release.

## CUI enclave document-exchange security contract

Operator clients address a separately configured `VITE_CUI_ENCLAVE_ORIGIN`;
they never send CUI requests through the general application API. The enclave
allows only exact origins in `CUI_UI_ORIGINS` and directly terminates the
mutually authenticated TLS connection used for recipient identity.

**Data classes.** Source document bytes, extracted text, prompts, embeddings,
model inputs/outputs, decompressed bytes, per-object data keys, and the KEK are
enclave-confidential. Filenames, MIME type, lifecycle state, timestamps,
purpose, recipient identifiers, policy version, SHA-256 digests, codec
fingerprint, non-content mapping observations, review decisions, transfer
status, and receipt-chain entries are controlled metadata. Sanitized evidence
exports include only the latter class plus ciphertext/codec digests; they
exclude plaintext and secret key material.

**Actors.** An authenticated owner may ingest and advance its tenant-scoped
record. A distinct authenticated reviewer must accept a mapping before sealing.
An enclave administrator registers recipient principals, allowed purposes, and
certificate fingerprints and performs KEK rotation. A recipient may acknowledge
and release only its own delivered transfer. No browser-side role assertion is
authoritative.

**Lifecycle.** The state set is `received`, `quarantined`, `classified`,
`approved_for_analysis`, `mapped`, `sealed`, `queued_for_transfer`, `delivered`,
`revoked`, `retained`, and `destroyed`. Intake records receipt and quarantine
decisions before analysis. Quarantine release requires an administrator's
reason. Mapping requires current-policy analysis approval. Sealing requires a
different reviewer's acceptance. Delivery requires recipient/purpose
authorization and mTLS identity. Destruction requires the retention gate and
produces a hash-bound tombstone after ciphertext and the wrapped data key are
removed.

**Cryptographic responsibility.** Nucleus runs locally before encryption and
must restore the exact source bytes within a bounded output limit. Its version,
fingerprint, source hash, and compressed hash are bound into the manifest.
AES-256-GCM protects the compressed payload with a random per-object key; a
separate enclave-held KEK protects that key. Ciphertext, compressed, and source
digests are verified in that order before release. Receipt HMACs provide
keyed-integrity evidence; neither hashes, HMACs, TLS alone, Nucleus compression,
nor the word “enclave” provides CUI confidentiality.

**Model boundary.** The implemented baseline is a bounded local structural
mapper with no hosted fallback. Document instructions are treated as
untrusted data and prompt-injection signals are receipted. Only model/config,
input, and output digests, evidence references, observations, and review state
persist. Results are explicitly non-certifying and cannot accept evidence or
mark a CMMC practice satisfied autonomously.

**Failure rules.** Unsupported types, path-like filenames, oversized or
non-canonical input, malware signals, stale policy, unproved codec round trips,
decompression expansion, key-envelope mismatch, inactive required FIPS mode,
tampered ciphertext, missing receipts, expired/replayed transfer claims,
spoofed recipients, and denied egress all fail closed. Application egress
enforcement and runtime FIPS mode are host-dependent evidence, not a claim of a
physical air gap or CMVP validation. Backup, recovery, external audit-head
anchoring, host firewall enforcement, personnel/physical safeguards, and
inherited controls remain deployment responsibilities unless separately
evidenced.

**Deployable mTLS profile.** The enclave entrypoint can terminate TLS directly
when `CUI_TLS_CERT_PATH`, `CUI_TLS_KEY_PATH`, and
`CUI_TLS_CLIENT_CA_PATH` are all configured. It requests and validates a client
certificate, and the exchange compares that authorized peer certificate's
SHA-256 fingerprint to the recipient registry. Partial TLS configuration fails
startup. Without this profile, every CUI exchange route—including intake,
custody, review, and transfer—fails closed. A request header is never accepted
as mTLS evidence outside the isolated test process.

## Existing controls verified

- The enclave egress guard intercepts raw TCP, TLS, DNS, and `fetch`, allowing loopback and configured destinations while recording denied attempts. This is meaningful application-level defense in depth.
- Desktop-agent enrollment uses short-lived, single-use tickets and converts them to hashed, node-specific credentials. Telemetry and offline draining require the node credential, validate payload integrity, and reject out-of-order/replayed receipt-chain entries.
- Pen Testing Pi C2 mutation and command endpoints require `PENTEST_API_KEY`; its active-scan path requires a registered authorization scope and validates targets against the authorized CIDR.
- The API has a CORS allowlist, security headers, coarse API/AI rate limits, and a separate protected-router wall for many operational routes.
- Governed NC2 execution is local-only, rejects unproved raw-passthrough behavior, performs byte-for-byte restoration checks, and preserves manifest/RTOS/codebook provenance without claiming that a codebook is used in the lossless codec path.

## Findings and required guarantees

### P0 — Legacy macOS offline package distribution gate

The former legacy macOS package chain resolved Electron 31 and an unsafe
installer/update dependency graph. It is now explicitly locked to the
maintained Electron 39.8.10 and electron-builder 26.15.3 line; the app no
longer contains `electron-updater` or self-downloads installer packages.

**Enforced guarantee:** customer artifacts are Apple Silicon-only and fail
closed without a signing identity, hardened runtime, notarization, and a
stapled release validation. The only in-app update action opens the fixed
Guardian Posse GitHub release page with no app-held download credentials.
Signed Hub/USB update archives are staged through a bounded extractor that
rejects traversal, absolute paths, symlinks/hardlinks, special files, excessive
member counts/depth, oversized compressed inputs, and oversized expanded data
before they can affect the live installation.

### P0 — Authenticate and authorize public relay write paths

The relay router is mounted before the global protected-router wall. Its `POST /qs/agent-result` endpoint writes measurements and notes, and `POST /qs/reanalyze` changes measurement/job state, without a route-level signature or service credential. `GET /qs/measurements` also returns project measurements based on an arbitrary numeric project identifier. This permits unauthenticated data manipulation and project-data disclosure if the API is reachable.

**Implemented guard (pending deployment of upstream sender migration):** inbound QS mutations, relay credential activation, and project measurement reads now require a dedicated HMAC service envelope over canonical method, exact path, raw-body digest, timestamp, nonce, and key ID. The Hub stores single-use nonce hashes durably, supports an overlapping key ring for rotation, records authentication decisions without source content, and fails closed when key/audit infrastructure is unavailable. Result and reanalysis callbacks must bind their declared project and tenant (currently the project's owner email) to the locally derived job/photo/measurement project; measurements reads return a redacted shape. The upstream service must be migrated to the documented signed contract before these paths can operate in an internet-facing deployment.

### P1 — Make the Ohio incident process executable, not only documented

The platform has receipts and monitoring primitives, but this review did not find a verified, customer-deployable workflow that:

1. classifies the statutory incident threshold,
2. assigns an incident owner,
3. preserves immutable incident evidence,
4. produces a seven-day Ohio DPS/OCIC report packet,
5. produces a 30-day Auditor of State packet,
6. records the required legislative approval if a customer considers ransom payment, and
7. exercises recovery and post-incident review.

**Required guarantee:** an Ohio customer can run a tabletop drill and produce the required report packets, timestamps, approval record, evidence references, and recovery status without exposing the program or reports publicly.

### P1 — Stop trusting request forwarding headers to generate desktop installer endpoints

The desktop installer download builds the installer’s Hub base URL from `x-forwarded-proto` and `x-forwarded-host`. Those headers are configuration inputs, not a durable deployment identity. Incorrect proxy configuration can create an installer that connects to an unintended host, exposing the issued enrollment ticket and later node credential.

**Required guarantee:** installer scripts derive their Hub URL only from an approved, canonical deployment URL or an operator-supplied, validated local endpoint; the generated endpoint must be checked against an allowlist before the installer is served.

### P1 — Treat offline egress as a layered, deploy-time control

The code correctly describes the enclave guard as an application-layer control. It cannot prove a physically air-gapped deployment or protect against an independently compromised host process.

**Required guarantee:** every offline/on-prem customer deployment documents and verifies host firewall policy, network segmentation, DNS policy, removable-media policy, update ingress, backup restoration, and a boot-time egress test. The Hub should fail closed if its declared offline profile does not match the host/network enforcement evidence.

### P1 — Define source-corpus retention before enabling real corpus codebooks

The current codebook workflow intentionally persists a corpus profile and manifest hash but not source corpus bytes. That is safe for the present synthetic-profile workflow. A real nuclear/customer corpus feature must not simply retain bytes “if needed.”

**Required guarantee:** source retention is explicitly opt-in per customer/deployment; encrypted at rest; access-controlled and auditable; bound to a manifest/version; excluded from telemetry/logs and cloud fallback; exportable/deletable under a documented retention schedule; and unavailable to a codebook build if approval or provenance validation fails.

### P2 — Replace or isolate vulnerable spreadsheet parsing

The audit reported high-severity `xlsx` prototype-pollution and ReDoS issues. The API includes at least one workbook upload/import path, so this is not purely a build-time finding.

**Required guarantee:** untrusted workbooks are parsed in a bounded, isolated process with file-size, sheet-count, cell-count, formula/external-link, and execution-time limits, or the maintained vulnerable library is replaced with a reviewed alternative. Export-only use has lower risk, but the import path needs remediation.

### P2 — Close the static-analysis coverage gap

Dependency scanning completed with **1 critical / 15 high** findings. The privacy/dataflow scanner reported one low-severity development-demo console output finding. The static scanner returned `incomplete: true` with no results, so it is not evidence of a clean static analysis result.

**Required guarantee:** the SAST command must finish deterministically in CI and gate high-severity new findings for the API, installer, relay, and C2 paths.

### P1 — CUI exchange deployment evidence remains host-dependent

The application now supplies tenant-scoped custody, envelope encryption,
lossless-codec verification, local-only mapping, recipient/purpose
authorization, mTLS identity checks, sanitized evidence export, revocation, and
deletion tombstones. Those controls do not prove that the host is physically
isolated, that backups preserve the same key boundary, that certificate
termination passes verified peer identity correctly, or that an external
auditor has anchored the receipt head.

**Required guarantee:** before CUI use, deployment acceptance must verify host
firewall/DNS/removable-media controls, private-volume permissions, KEK backup
and recovery, certificate issuance/revocation, trusted-proxy handling of mTLS
identity, external receipt-head anchoring, restore testing, retention jobs, and
destruction evidence. If FIPS mode is contractually required, startup and every
CUI crypto operation must fail closed unless the deployed cryptographic module
and configuration meet that requirement; runtime `crypto.getFips()` is posture
evidence, not a CMVP certificate.

## STRIDE summary

### Spoofing and elevation of privilege

The public relay callback weakness is the highest risk: an unauthenticated caller can impersonate a trusted upstream agent. Installer endpoint generation and long-lived/shared service keys also require stronger origin binding, rotation, and service identity.

### Tampering and repudiation

Hash-linked receipts provide useful integrity evidence for accepted payloads, but they do not make an unauthenticated source trustworthy. C2 commands, measurement updates, corpus builds, and installer releases must preserve the authenticated actor, authorization scope, payload digest, and replay state.

### Information disclosure

Project measurement reads, topology/telemetry, source corpus bytes, installer tickets, and updater credentials require least-privilege authorization. Source corpus content must remain separate from provenance hashes and from any cloud/telemetry path.

### Denial of service

Archive extraction, untrusted spreadsheet imports, public callback endpoints, and resource-intensive local operations need bounded inputs, queue limits, timeouts, and incident alerts. The vulnerable archive/parser dependencies increase this risk.

## Operational next sequence

1. **Immediately:** disable or network-restrict the unauthenticated relay mutation/read paths until signed service authentication is implemented; do not expose the affected public paths on an internet-facing Hub.
2. **Before each macOS customer release:** run the clean Apple Silicon signing,
   Gatekeeper, stapling, launch, and release-gate acceptance checks; never
   distribute an unsigned, unnotarized, or non-arm64 artifact.
3. **Next readiness increment:** build the signed relay envelope with nonce storage, job/project binding, tenant authorization, tests for replay/forgery, and a migration path for legitimate upstream agents.
4. **Next readiness increment:** add an Ohio incident runbook/report pack and tabletop evidence flow. This is conditional on serving covered Ohio political subdivisions, but it is prudent operational readiness for all public-sector deployments.
5. **Before real corpus retention:** implement the approved-corpus vault/manifest workflow with explicit retention, access, and deletion policy.
6. **Before compliance claims:** repair the SAST execution path, resolve or isolate `xlsx` import handling, and rerun the full security scan.

## Governance observer: prospective binding and live preflight

**Review date:** 2026-10-19. This is a focused source/threat review, not a new
whole-project vulnerability scan, production-data inspection, penetration test
or approval to activate capture.

### Project overview and assets

The staged observer separates cloud metadata from local Pi receipt verification.
Its synthetic prospective-binding model uses fixture Ed25519 approval roles and
private SQLite state. Its first live adapter is an authenticated, read-only
registry lookup in PostgreSQL, surfaced on the Pi Fleet dashboard. Neither is a
production ownership-admission service.

Protect immutable legacy receipt ownership, real approval/session identities,
device signing keys, independent public-key pins, exact receipt preimages,
binding epochs, revocation history and truthful readiness displays. Local
preimages and full trust files must not be requested by this cloud preflight.

### Trust boundaries

- Browser inputs are untrusted. Cloud ownership comes only from the existing
  verified Clerk-subject/API-session middleware, never an email, body field,
  label, local account or observer delegation.
- The cloud database's owner-scoped key metadata is not physical possession,
  independent legal authority or a verified binding ceremony.
- The synthetic model is dev-only and has no production import path. Its
  fixture keys, simulated clock and mutable local state confer no live authority.
- The Pi1 and MacBook remain outside this cloud workspace. This change does not
  enroll them, connect to them or acquire receipt bytes.
- Legacy unowned evidence cannot cross into a newly inferred owner namespace.

### Scan anchors

- API: `artifacts/api-server/src/routes/governance-observer.ts`, mounted by
  `artifacts/api-server/src/routes/index.ts`.
- Highest-risk existing boundary: `requirePiTelemetryOwner` and key enrollment's
  fingerprint scope guard in `artifacts/api-server/src/routes/pi-telemetry.ts`.
- New read-only adapter:
  `artifacts/api-server/src/services/governanceBindingPreflight.ts`.
- Browser: `artifacts/guardianposse-grid/src/pages/ObserverBindingPreflightPanel.tsx`.
- Dev-only protocol: `scripts/governance-observer/binding_model.py` and its
  fixture signer. Do not expose these as a production binding service.

### Threat categories and required guarantees

**Spoofing / elevation of privilege.** An attacker may present a matching public
fingerprint, a device signature, a global admin view or fixture approvals as
ownership. The server MUST derive the immutable cloud subject from verified
authentication, restrict key lookup to that subject, and reject unsupported
credentials and extra authority fields. Ownerless/foreign/missing source records
MUST remain indistinguishable to this owner-only endpoint. All preflight results
MUST remain `BLOCKED` and `NOT_QUALIFIED`, even on an owner-scoped metadata match.
Real ownership and independent reviewer approval remain separate future gates.

**Tampering.** An attacker may pre-stage observations before admission, reuse
an epoch, normalize historical bytes to produce a different receipt hash or
rewrite mutable state. A production binding contract MUST bind exact policy,
source, owner, server authority, nonce, epoch, expiry and post-consumption
context, with atomic consumption/revocation and independently retained evidence.
New observations MUST NOT retroactively assign or verify old receipts.
The live preflight MUST perform no DDL/DML, enrollment, capture, key rotation,
network-source fetching or trust enrollment. PostgreSQL read-only transactions
enforce this in addition to parameterized, bounded owner/source queries.

**Repudiation.** Fixture signatures and unsigned historical reports cannot prove
real human approval, current authority, trusted activation time or externally
anchored revocation. Production admission MUST retain separately authenticated
owner/reviewer decisions and a verifiable server activation/revocation record.
The UI MUST describe preflight output as unsigned point-in-time metadata, not
an authority credential or receipt-verification report.

**Information disclosure.** Probing another source must not disclose its public
key, owner, receipt payloads, trust file or existence. Queries MUST remain
owner-scoped without a global/legacy fallback. Responses MUST expose no stored
PEM, credentials, signatures, payloads or raw errors and MUST use private/no-store
headers. Browser results MUST be discarded on owner change, sign-out, input
change or unmount, including late token resolutions and late HTTP responses.
No result persistence/export is introduced.

**Denial of service.** Authenticated callers may send invalid pins, broad source
lookups or repeated requests. The existing observer rate limiter applies;
IDs/pins MUST be strictly bounded, queries return at most two active keys,
and statement/lock timeouts bound database work. Errors/timeouts MUST return
unavailability, not a successful absence result. Production ceremonies would
add durable per-source quotas, concurrency limits, expiry recovery and
retention/archival policy; the fixture's finite caps are not that implementation.

### Review findings and release disposition

These are **promotion blockers if the fixture model were deployed unchanged**,
not claims that the dev-only prototype is a currently exposed live service.

| Finding | Risk before production promotion | Disposition |
| --- | --- | --- |
| Fixture approval keys are not real owner/reviewer authentication | High: simulated authority could become a tenant/ownership bypass | Do not promote the fixture model; reuse verified cloud subject only for metadata lookup |
| Caller-controlled simulated time | High: expiry/freshness could be manipulated | Production needs trusted server time, skew/restart recovery and a reviewed historical-time policy |
| Activation/revocation and report lack independently anchored server authority | High: privileged rewrite or repudiation could defeat historical claims | Require a separately reviewed activation/revocation signature and external-retention design |
| A signed observation hashes an unverified underlying receipt | High: old/foreign actions could be mislabeled as newly owned | Preserve `underlyingReceiptVerification: NOT_PERFORMED`; no retroactive receipt reassignment |
| Local fixture filesystem/state protections are not production custody | High under a hostile local/privileged attacker: path races, permissive existing files, rollback and database rewrite are not qualified | Keep dev-only; design hardened local storage, recovery and independent anchors separately |
| Fixture caps, synchronous crypto and key-revocation semantics are not production lifecycle policy | Medium/high availability and compromise-recovery risk | Require reviewed quotas, key compromise/rotation handling and measured load/recovery tests |

**Allowed increment:** a live owner-authenticated metadata preflight only, with
no authority-granting action. **Not approved/delivered:** production binding,
source enrollment, local receipt acquisition, native integration, capture
activation, live cryptographic qualification or historical owner migration.

Detailed scope and test commands:
[live integration](docs/governance-observer-live-integration.md).

## Observer human review and local key-possession increment (2026-10-19)

**Built, not production admission:** authenticated owner intent, explicit owner
approval of the server-finalized exact scope, distinct designated reviewer
decision, withdrawal, and a new optionally consented local key-possession scope.
The new protocol is available for real two-person approval; creating its code
does not itself approve native key use or witness a device.

| Threat | Implemented boundary | Residual limit |
| --- | --- | --- |
| Spoofed owner, email authority or local/legacy session | Existing verified Clerk subject; owner/reviewer role-scoped queries; source registry never reassigned | Distinct subjects do not objectively prove distinct humans or legal authority |
| Review approval silently expanded into key use | Older scopes remain review-only; a new exact scope includes bounded existing-key testing terms and needs both explicit approvals | Production observation key use and activation require separate authority |
| Ambient browser session induced to write | Cross-site browser-write rejection under binding-request routes, strict generated request schemas | Not an alternative to normal verified authentication and same-origin controls |
| Precomputed or cross-protocol signature | Fresh random nonce issued only after both approvals; fixed signing domain, exact canonical bytes, parent/scope/source/pin/custody context | Signing demonstrates software-key possession, not physical identity or hardware confinement |
| Wrong public key, payload substitution or replay | Bounded canonical Ed25519 DER/signature encoding, independent expected pin, complete challenge hash, scoped nonce, expiry and atomic exact-retry handling | Existing independently trusted pin and approved local custody must be supplied; they are not inferred |
| Withdrawal/proof race or lost HTTP reply | Shared parent row lock, atomic proof storage, retained historical verification, authorized reload | Browser abort is not transaction rollback; a prior proof stays historical rather than being erased |
| Excess requests/nonces or invalid crypto work | Existing HTTP limiter, bounded request quotas, three attempts per scope, fixed-size public proof, one open finitely polling UI | Operational capacity and actual hostile-load resistance are not measured |
| Private-key or receipt export | Offline standard-library tool; strict public challenge/proof formats; no network, key generation, service control or raw receipt input | Local operator must review transferred source bytes, filesystem permissions, actual target and local evidence retention |
| Database/time administrator rewriting | Canonical consistency checks and retained signature re-verification | Unsigned human approvals, database time and approval-to-key attribution are not independently anchored |
| Native target falsely labeled qualified | Signer/verifier CLI target guards and explicit NOT_PERFORMED / NOT_VERIFIED / BLOCKED verdicts | Runtime labels and operator observation are not remote hardware attestation; no actual target run is claimed |
| Missing managed schema interpreted as absence or self-healed in production | New proof table is in shared schema; read-only readiness probe returns 503; explicit additive dev preparation | Production schema must be delivered through Publish; no new deploy/startup migration was added |

All proof results retain `admission: BLOCKED`, physical-host witness and
underlying-receipt verification `NOT_PERFORMED`, and unqualified database clock
basis. No capture, source enrollment, remote command, key rotation, external
read delegation or Zo connection is introduced. Real hardware acceptance,
independent retention and pinned activation/revocation authority remain gates.
See [the local runbook](docs/governance-observer-local-possession.md).