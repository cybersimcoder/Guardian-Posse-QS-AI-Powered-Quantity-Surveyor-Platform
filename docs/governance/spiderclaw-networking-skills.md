# SpiderClaw Networking Agent — Layer 3 skills baseline

**Purpose:** Help a U.S. CMMC evidence owner answer three practical questions:
What routing evidence do we have, how does it differ from the approved
baseline, and can a human reviewer trace the result to its source?
These are draft skill contracts, not installed capabilities. The
[Operations Manual](../offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md#wi-sc-01--check-install-through-the-approved-path-then-verify)
holds the installation procedure.

| Skill | Approved input | Output and stop conditions |
| --- | --- | --- |
| L3-01 · Inventory routing evidence | Operator-supplied, dated route or boundary-policy export; source identity, approved purpose, owner and CMMC scope | Evidence index with source reference, digest, collection date, routing domain and freshness. Flag unknown scope, missing approval, or missing IPv4/IPv6 coverage; do not fill gaps with guesses. |
| L3-02 · Compare the approved baseline | Inventory plus the exact approved, versioned routing baseline for the same workspace and routing domain | Added, removed, and changed route records by routing domain and address family. Show provenance, plausible impact as advisory, and items needing human review. Do not interpret route presence as actual reachability or policy enforcement. No comparison verdict if the baseline or context is missing. |
| L3-03 · Review evidence custody | Approved evidence reference, local verification result, and receiving acknowledgment if one exists | Separate local observation, local verification, queued transfer and receiver acceptance. Preserve the original record. Escalate missing or mismatched custody; never infer delivery. |
| [L3-04 · Review with Hub SIEM](spiderclaw-hub-siem-skill.md) | Authorized, sanitized Hub audit observation and Layer 3 evidence reference | Show exact reference links or possible associations and gaps. Never grant access to the global audit feed or send an export. |

## First evaluation case

Use two operator-prepared **synthetic** route records in an isolated workspace.
Both include `192.0.2.0/24` (documentation use only), but the observed record
has a different routing-domain label from the baseline. The expected result is
**scope mismatch, comparison withheld**, not a route change or enforcement
finding. Retest with matching scope and changed route metadata; the expected
result is a reviewable difference tied to both source digests. A queued
handoff with no valid receiver acknowledgment must remain **queued**.

## CMMC and authority

Access Control and System and Communications Protection are candidate
evidence relationships. A human reviewer selects the exact CMMC Level 2
requirement and applicable assessment objective using the contract-specific
basis and official DoD guidance. A route export alone cannot establish
segmentation effectiveness, monitored boundaries, or a requirement being
MET. Treat network exports as potentially sensitive; keep originals in
approved custody and do not relay them by default.

No active discovery, live scans, packet capture, privileged collection,
routing/firewall changes, device login, remediation or certification is part
of this baseline. Review and activate any future collector separately on the
intended target. The Linux download is an evaluation kit; Windows requires
approved native service media; macOS uses the existing Apple Silicon Hub.

## VCG Supercharge — V2 source integration, not native activation

The `/vcg-bridge` page now has an authenticated, owner-scoped local integrity
workflow at `/api/vgs/spiderclaw-v2`. This is the **VeriGate Sovereign Bridge**
integration, not the capital-growth/trading subsystem. No v1 enrollment,
credentials, relay authentication, networking command allowlist, Mac Hub role,
Pi role or existing receipt intake is replaced.

### Adapter audit and boundaries

- `spiderclaw-readonly-command.ts` contains an exact diagnostic argv allowlist;
  that does not establish which utilities or permissions exist on any target.
  V2 neither invokes these commands nor treats them as installed executors.
- `spiderclaw-core.ts` has local host/file observations, an existing governance
  journal and separate Ollama/relay pipeline operations. Their presence is
  source evidence, not a witnessed installation or approval to activate them
  through a new bridge. V2 does not invoke the pipeline, shell or network.
- `spiderclaw-field.ts` supplies status; it is not proof of an available
  owner-scoped job executor. Existing `spiderclaw-receipts.ts` intake remains
  untouched. V2 receipts identify their separate local policy and trust anchor;
  they do not imply delivery into the v1 relay chain.
- Existing LSOA pairing does not supply bridge-owner authority. A new,
  separate per-handoff recipient-key approval binds an owner-approved envelope
  to Jacob's process-local Ed25519 public key without changing v1 enrollment
  or relay credentials. Preparation alone remains **not delivered**. Only an
  exact signed recipient acknowledgement changes that status.
- The only implemented executor is bounded, local SHA-256 verification of
  fixed, server-allowlisted regular source files. Symlinks, arbitrary caller
  paths, source uploads and files changing during a read are not accepted.
  A drift finding denies this integrity admission, not access to unrelated
  tools; it does not remediate files or prevent privileged copying.

### Operator flow and API

1. Authenticated administrators select artifact IDs and POST
   `/baselines/preview`. The server reads real artifacts and returns exact
   digests with a 15-minute preview expiry.
2. Review the complete manifest, then POST `/baselines` with `previewId`,
   `approved: true` and `policy: "integrity-readonly-v2"`. The server rereads
   each artifact before creating an owner-bound monotone version. Approval is
   single-use; a changed or expired preview cannot be approved.
3. POST `/jobs` with `baselineId`, a fresh UUID `requestId`,
   `operation: "verify-baseline"` and `approved: true`. Missing approval,
   baseline expiry (24 hours), owner/credential revocation, replay and state
   tampering withhold execution. UUID reuse returns 409 rather than reexecuting.
   `relay-readonly` is explicitly unavailable and never schedules an executor.
4. GET the root or `/jobs/:id` to inspect real state and keyed receipts. POST
   `/jobs/:id/stop` cancels admission of further results. A restarted process
   records interrupted running jobs as failed; it never silently resumes.
5. Only after a separate explicit approval, POST `/jobs/:id/jacob` with
   `approved: true` to prepare fresh sanitized findings locally. Exact expected
   and observed digests, source references, owner scope, verification status,
   timestamps and the source receipt digest are included; raw source and
   local filesystem paths are excluded. No delivery or advisory answer is
   claimed by preparation, and repeated preparation is rejected. The owner can
   separately approve `/jobs/:id/jacob/recipient` with Jacob's public key.
   The exact `/vgs/spiderclaw-v2/jacob/exchange` route authenticates signed
   recipient requests rather than browser sessions; no other owner route is
   exempted. Owner scope is derived from the approved handoff, never supplied
   by the recipient. Each request binds its operation, handoff, nonce, timestamp
   and (for acknowledgements) exact payload digest and advisory disposition.

GET visibility and stop remain owner-scoped for authenticated users; new
execution, baseline approval and Jacob preparation require the existing
administrator gate. Neither a claimed owner nor a caller digest
is accepted in request bodies. An owner can still inspect and stop their job
after V2 executor authority is revoked. Receipts bind owner, baseline digest,
baseline approval, job approval, operation, policy, credential fingerprint and
   exact findings. Earlier lifecycle receipts remain available in the job's
`receiptHistory`; public chain digests are never used as signing keys.

### Deployment prerequisites and remaining qualification

V2 defaults to **unavailable**. No activation or environment provisioning is
performed by this source change. A separately authorized operator must provide:

- `SPIDERCLAW_V2_SOURCE_ROOT`: explicit absolute path to the approved source
  tree, mounted read-only for the service. Generated bundles alone are not
  accepted as evidence that the source artifacts exist.
- `SPIDERCLAW_V2_STATE_DIR`: private persistent directory, separate from v1
  credentials/journals. State contains digests and authorization metadata, not
  source bytes. Provision a **single API process** for this state volume;
  multi-replica scheduling/leases are not qualified. A stale `state.lock`
  requires confirmation that its owning process stopped before manual recovery.
- `SPIDERCLAW_V2_SIGNING_KEY`: at least 32 independently generated random bytes,
  hex-encoded, held outside the state directory/source tree. Never derive it
  from chain hashes, artifact digests or request data. State signature mismatch
  fails closed. Key rotation requires separately authorized custody/migration;
  replacing a key cannot silently adopt existing signed state.
- Optional denial lists `SPIDERCLAW_V2_REVOKED_OWNERS` (normalized emails) and
  `SPIDERCLAW_V2_REVOKED_CREDENTIAL_SHA256` (SHA-256 of a session bearer token).
  These are server-operator controls, not caller-managed authorization. They
  are rechecked at effect boundaries and do not revoke unrelated tool access.

The state envelope and lifecycle receipts use independent HMAC-SHA256 custody,
atomic replacement and disk synchronization, with bounded capacity and
fail-closed locking. This is local keyed custody, **not external witnessing**,
hardware attestation, target installation proof or release qualification.
The UI polls owner state and distinguishes running, completed, denied, failed,
stopped and unavailable results. Isolated source/API/UI tests are evidence only
of source behavior; phone-width DOM checks are not an installed-device witness.
Native adapters, relay authentication review and target-specific release
qualification remain pending approval. Jacob's new source adapter is not an
installed-device witness.

### Resumption audit

- Baseline freshness is rechecked before each artifact read and before accepting
  the terminal result, not only when scheduling the job.
- The opened descriptor must still identify the checked regular file;
  nonblocking open prevents a substituted FIFO from hanging the service.
  This does not protect against a privileged host operator controlling the
  running process or its trust anchor.
- Account-generation guards reject old UI snapshots and errors after sign-out
  or account changes. Stop remains available to the authenticated owner after
  loss of the administrator role; starting work still requires that role.
- The legacy composition/gate examples are explicitly separated from V2
  authority. Public-hash HMACs and field-presence checks in those examples are
  not independent authentication, PQC qualification or installed enforcement.
- Inspection of existing LSOA pairing/chat/receipt intake found session-scoped
  credentials, but no bridge-owner binding. V2 therefore uses the separately
  approved recipient flow rather than repurposing relay credentials or calling
  chat/cloud fallback.

### Jacob correspondence: source workflow

1. In Jacob/LSOA, choose **Show this session's recipient key**. The native skill
   gate asks for consent. This ephemeral key is neither enrollment nor a
   replacement for existing receipt/relay keys; restart requires new approval.
2. In the bridge, prepare a fresh sanitized handoff and approve that exact
   recipient public key after comparing it with the intended Jacob session.
   Copy the handoff `approvalId` into Jacob along with the explicitly approved
   Hub API URL. Remote URLs require HTTPS; loopback may use HTTP.
3. In Jacob, approve **Receive and return advisory result**. The source adapter
   proves possession of the pinned key, validates the response digest, saves
   sanitized findings locally, and sends a signed digest-bound acknowledgement.
   The transferred owner scope is opaque; owner email, source paths and raw code
   are not included. No shell, model, training or external cloud call occurs.
4. The response is labeled **Jacob local deterministic review** and
   **advisory-only**, with no-drift-observed or review-drift.
   Unreadable-file failures remain visible in the bridge but cannot currently
   be prepared for Jacob: preparation accepts only fresh, findings-bearing
   completed/denied jobs. The receiver's review-unavailable protocol value is
   reserved; it is not an available preparation path in this release.
   It cannot authorize an operation or convert a drift denial into permission.
5. The bridge displays recipient acknowledgement separately from preparation.
   Owners retain a recipient-revocation control even after losing admin status.
   Replay, expired requests/findings, wrong recipients and revoked owner,
   job credential or recipient-approval credential deny exchange.

Requests are bounded to 32 per handoff and signed timestamps to 60 seconds;
findings remain fresh for 15 minutes and baseline expiry is independently checked.
No acknowledgement means delivery is not established. If a reply is lost after
acknowledgement, inspect the Hub's retained acknowledgement; do not infer failure
or repeat execution. Original preparation seals are retained inside the current
sealed handoff, with a separate sealed receiver acknowledgement.

## Passive Pi inventory for Jacob

In the local Mac Hub, open **VeriGate Sovereign Bridge → SpiderClaw →
Passive Pi inventory**. Sign into the workspace and approve the read. This
reads the Hub's existing accepted Ed25519 telemetry records for active,
workspace-bound keys only. It does not read neighbor tables or IP addresses,
collect traffic, probe devices, pull cloud records, or fall back to unsigned
telemetry. It uses the existing V2 private state and the local Hub database;
an unavailable source is reported as unavailable, not as an empty fleet.

- **Identity:** Each named Pi requires an unambiguous active enrollment and
  a matching Hub-verified receipt with the appropriate signed role. Enrollment
  without a receipt and missing or conflicting identity are shown separately.
- **Observation:** Each verified receipt shows its reference and signed issue,
  Hub receipt, and verification times. Freshness uses both issue and receipt
  time (150 seconds); delayed spool delivery cannot make an old observation
  fresh. A historical receipt does not prove current presence, LAN adjacency,
  physical location, or which hardware was used.
- **Handoff:** In Jacob, show the session recipient key. In SpiderClaw, paste
  that public key and approve the exact snapshot. Compare the displayed
  recipient fingerprint with Jacob's. Copy the full inventory code into Jacob,
  enter the approved Hub API URL, and approve receipt. The code pins the exact
  snapshot, workspace scope and recipient; an ordinary findings ID is not
  enough. The snapshot expires for delivery after two minutes. The native
  result labels stale observations and updates freshness as time passes.
- **Custody:** Preparation is not delivery. Use **Check acknowledgement** to
  see whether Jacob retained the snapshot and acknowledged the exact digest.
  Only sanitized metadata is retained in V2 local state and the Jacob inbox;
  no addresses or raw telemetry cross the handoff. No enrollment, command,
  repair, model, or relay authority is granted.

| Target | Fixture result | Approved physical-device result |
| --- | --- | --- |
| Pi 1 Sovereign (`pi1-sovereign`) | Matching key and role; fresh receipt shown | Not witnessed |
| Pi 2 Pen Testing (`pi2-pentesting`) | Separate matching key and role; delayed signed receipt shown as historical | Not witnessed |

On approved hardware, record each Pi's node ID, enrolled key ID, receipt
reference, issue/receipt times and local Jacob acknowledgement separately.
Use only existing telemetry; do not probe or reenroll a device for this check.
