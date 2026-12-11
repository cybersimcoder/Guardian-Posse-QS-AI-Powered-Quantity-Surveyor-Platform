# Pi 1 controlled setup plan — planning only

**Disposition: NOT_READY. This document authorizes no host changes.**

Start with the Guardian Posse Operations Manual, its post-change Nucleus/PCM
qualification section and WI-NUC-03. This is a controlled planning supplement
embedded in that manual, not a competing installer. The selected path remains
**Pi 1 encoder → compressed transport → existing Mac Hub decoder**.
The operator approved preparation of this plan only. Recovery, signing,
enrollment, installation, capture and outage execution require their own
exact-target authority. No executable installation or enrollment command is
issued here.

## 1. What has and has not been observed

These are operator-returned terminal observations, not signed device attestations:

| Observation | Meaning and limitation |
|---|---|
| Pi reports Linux ARM64 and Node 24.19.0 | Native architecture/version observed; backend and complete runtime compatibility are not qualified. The candidate was built with Node 22.23.5. Do not replace global Node to conceal this difference. |
| `gp-nucleus-encoder.service` is auto-restarting | The configured legacy launcher was reported missing. Service existence is not encoder readiness. |
| Service file SHA-256 is `98fbff7301184fec01ee818e19f25a33321e20559b4cf86890df7d7fd9bea23c` | Historical comparison anchor for `/etc/systemd/system/gp-nucleus-encoder.service`; recheck before any approved cutover. |
| Working directory is `/opt/guardian-posse`; environment file is `.env.offline` there | No maintained-runtime Nucleus setting names were found in that file or the service's inline `Environment` property. One `PORT` assignment exists; its value was not returned. This is not a complete effective-environment proof. |
| `.nucleus` and the checked default credential/queue locations were absent | No credential files were opened. This does not prove there are no other installations, archives or recovery copies. |
| No recovery reference was supplied | Existing Pi encoder identity, enrolled credential, sequence state and codebook references remain unestablished. Do not infer them from a fleet identity or the Mac's green status. |
| An unsigned candidate was prepared and source-tested | Packaging checks are not approval, publisher signature verification or physical acceptance. |

The original preparation record is
`docs/offline-edition/PI1_NUCLEUS_ENCODER_CANDIDATE.json`.
Its candidate-manifest digest is
`5356f16497048ab1c2a2f1e403ef66d797eeb534bd5e9ecaa385245240309399`.
That digest identifies historical preparation bytes, not a signed release.
Do not rewrite that record to make it describe a new build. Source promotion or
changed inputs require a newly pinned build, manifest and review record.

## 2. Gate order and approval boundaries

All gates below remain pending. Approval of one gate never approves the next.

| Gate | Required decision/evidence | Explicitly withheld |
|---|---|---|
| A — Recovery and target binding | Owner-approved exact Pi/Mac identification, scoped recovery locations and existing credential/sequence references | Recursive host searches, key extraction, enrollment or identity reassignment |
| B — Release admission | Independently approved source, complete exact-byte manifest, content/dependency review and independently verified publisher signature | Installation, service changes or treating checksums as signatures |
| C — Identity and configuration | Reviewed recovery branch, or separately approved new-enrollment branch; exact effective configuration, trust, custody and ports | Silent SDK defaults, privilege changes, generating keys or enrolling merely to pass a test |
| D — Installation/cutover | Named target/service, original and replacement hashes, private backup custody, native compatibility, bounded action and explicit rollback authority | Broad installer, Mac replacement, network changes or automatic rollback |
| E — Physical run | Fresh operator-signed admission, both policy activations, approved interface/window and evidence/readback procedure | Capture based on dashboard health or chat approval alone |
| F — Outage/recovery | Exact fault phase, affected receiver component, original-input custody, recovery design and bounded authority | Recapture, claim deletion, fallback transport or an unapproved receiver restart |
| G — Acceptance | Independent review of native source/receiver, PCM and restart/recovery evidence against the agreed scope | Closing on fixtures, unsigned reports, health checks or incomplete receipts |

## 3. Gate A — Recover references before choosing a new identity

1. Reconfirm the physical Pi 1 and intended Mac Hub with the owner through the
   existing approved console/SSH path. Record target identity and existing
   enrollment/public-key references in private local custody. An IP address,
   architecture, VPN presence or hostname alone is not cryptographic identity.
2. Ask the installation custodian for specific recovery/source references.
   Inspect only approved locations and metadata first; do not scan whole disks
   or open private keys for diagnosis. Preserve originals, permissions and
   historical receipts, including failures.
3. Resolve the actual service definition, drop-ins, environment sources,
   command arguments, working directory, runtime executable and service UID/GID.
   Blank `User`/`Group` observations are not authorization to change privileges.
4. Locate the existing encoder's enrolled public-key/credential record and its
   sequence floors, retained queue and key-backend references. Demonstrate
   correspondence locally without exporting private material.
5. If recovery references are absent, conflicting or incomplete, stop at
   **IDENTITY_NOT_ESTABLISHED**. Obtain an explicit branch decision; do not
   describe the proposed maintained runtime as a drop-in legacy-file repair.

**Recovery branch:** verify original bytes, identity correspondence and sequence
continuity before restoring anything. Restoring an old sequence snapshot may
violate receiver floors; no reset, floor reduction or historical-key substitution.

**New-enrollment branch:** prepare a separate exact-target request naming owner,
workspace, Pi source role, distinct node/credential identity, public-key
fingerprint, backend, custody, receiver admission and revocation procedure.
Key generation and enrollment each require approval before execution. Never
borrow the Mac decoder key, the Pi fleet-agent key or the operator admission key.
New enrollment would be a scope change, not recovery of an established encoder.
Preserve any later-discovered historical identity and label the transition.

## 4. Gate B — Admit the exact release, not a signer name

- Resolve the established publisher-signing procedure and independently trusted
  public-key fingerprint. A person's name, an attached self-declared public key
  or a chat approval does not establish the trust anchor. Keep private signing
  material outside Replit and out of diagnostics.
- Promote/review the actual source through the authorized source process.
  Rebuild a fresh source-bound candidate using the tracked preparer and record
  its independent manifest digest. Never relabel older staged bytes as a
  different source revision.
- Review the complete delivery: runtime/import graph, dependencies and notices,
  policy/configuration inputs and operator instructions. Run the release-content
  gate against the actual delivery; record dependency/security disposition
  separately. Build reproducibility alone clears neither.
- Require a supported publisher signature binding the complete manifest and
  verify all delivered bytes against it before any execution on Pi 1.
  The old unsigned ceremony-kit record is not this release. Do not feed a
  fabricated Mac payload to the combined release signer to sign a Pi-only kit.
- If no approved Pi-only signing/delivery procedure exists, that is a release
  blocker requiring separate review, not permission to invent a signing format.

## 5. Gate C — Review private configuration and native compatibility

The private review must bind the actual target to explicit encoder mode,
node/credential IDs, approved backend and existing key/state/queue references.
No PID-derived identity, randomly generated session identity, automatic file
backend fallback or API-origin default may substitute for the approved values.
Review file ownership, symlinks, write permissions and backend access under the
actual service account. Do not reset queues or sequence floors.

Qualify the exact ARM64 Node/runtime/backend combination without a global
toolchain relink or replacement. A signed-media syntax/import check is not
permission to start an unconfigured field process, which can emit telemetry or
create state. Missing compatibility evidence remains a stop condition.

Review a dedicated encoder configuration rather than inheriting the general
API's `PORT`. Bind the chosen listener to its actual owner and auth settings;
do not assume 7340/7341 are free or that a new non-loopback bind is acceptable.
Any new capture privilege, capability, service account or OS permission is a
separate exact-target change.

On the Mac, preserve the existing decoder identity, launch supervision,
Keychain/state, API upstreams and nginx routing. Earlier nginx ownership of
8080 and web use of 5173 are observations to revalidate, not ports to repurpose.
Do not stop duplicate-looking jobs or another user's process by guesswork.
Qualify the existing HTTPS `/path-c/receive` route and compatible approved
field authentication on both ends. No TLS-validation bypass, redirects,
credentials in URLs, HTTP fallback or network reconfiguration.

Preserve all existing codebooks and their approvals. The selected Path C NC2
profile records `codebookArtifactDigest: null`; it does not use a Full Codebook.
Do not load, train or publish a codebook merely to satisfy a status indicator.

## 6. Gate D — Approve a bounded installation and rollback

Before issuing a runnable cutover instruction, the reviewer must bind:

- Exact Pi/service identity, current original service hash and all relevant
  configuration/drop-in hashes; detected drift stops the procedure.
- New signed payload/manifest hashes, reviewed private configuration, service
  account, backend, listener and native qualification evidence.
- Private, owner-controlled backups of originals and state; a consistent
  backup/recovery method, integrity record and explicit stop points.
- The precise service stop/start or reload, time budget, owner and expected
  observations. Preparation alone does not authorize stopping the restart loop.
- Explicit rollback triggers, allowed commands, restored hashes, permissions
  and complete effective configuration checks. Preserve failed new state and
  receipts separately; never roll monotonic evidence backward to conceal it.

Use the existing service identity and reviewed installation path; do not add a
competing supervisor or rerun the broad Pi installer. Do not copy the maintained
entrypoint alone to the absent legacy launcher path.

The Mac is not a cutover target in this plan. Any Mac decoder compatibility
change, gateway change, receiver restart or outage action needs its own scope.
Keep backups outside nginx include directories. Returning to the previous
auto-restarting Pi service is restoration of a failed baseline, not readiness.

## 7. Gate E — Witness the bounded physical Nucleus and PCM run

1. Reconfirm **Pi 1 `eth0`, approved non-CUI test traffic** at execution time.
   The adapter captures observable interface traffic without a host/port filter.
   Do not expand to `wlan0`, `gp0` or `any`; do not add network mirroring,
   interception or decryption authority. The hard maximum remains **60 seconds
   or 8 MiB, whichever occurs first**; a smaller approved bound is acceptable.
2. Pin the actual delivered source and receiver runtime digests and independent
   source, receiver and operator Ed25519 public keys. Resolve owner/workspace,
   node IDs, receiver URL, state custody and authentic current policies.
3. **Clock pre-flight.** Immediately before preparing the admission, record
   Pi 1 `chronyc tracking` (or `timedatectl timesync-status`) and a read-only
   Mac Hub `sntp <same NTP server>` result. Both must be synchronised to the
   same source with an offset difference below **10 ms**; otherwise
   resynchronise under approved authority and re-check. A 33 ms Mac-ahead
   offset previously turned a valid receiver acknowledgement into an HTTP 409
   `TIMESTAMP_ORDER` failure. Witness and retain both readings.
4. Prepare the admission just in time, with explicit interface/scope, runtime
   pins, limits and a window no longer than five minutes. The independent
   operator signs it; its exact signed digest must be active in both policies.
   Editing/activating policy is itself an approved configuration action.
5. Execute the approved capture once. Verify the original input hash/length,
   compressed hash/length, source signature, receiver signature and matching
   restored SHA-256/length. On HTTP 409, record the response `verification`
   object: `TIMESTAMP_ORDER` with `exactByteMatch: true` is a clock failure,
   not a pass and not a byte mismatch. Preserve every admission/source/acknowledgement/
   terminal binding and the complete signed bundle. Matching hash and length
   is the implemented integrity method, not a retained raw-byte comparison.
6. Identify the actual PCM governance adapter and retain its independently
   verified decision/receipt references bound to this exact run and bundle.
   Path C verification does not automatically establish PCM/CRTA ledger
   acceptance, native RTOS enforcement or hardware qualification. A missing
   adapter/receipt is an explicit integration gap.
7. Under separately approved restart authority, retain and independently read
   back the original source bundle and receiver records after process restart.
   Bind both stores to the same original admission and acknowledgement.
   The receiver-only read route intentionally reports incomplete evidence;
   HTTP 409 there is not, by itself, loss of its retained records.
8. Schedule restart/readback within the active admission and the verifier's
   two-minute terminal-freshness bound. Never backdate the clock, reactivate an
   expired admission to obtain a pass or relabel historical evidence as fresh.
   If timing prevents the required witness, retain the result as incomplete.

Record expansion honestly. Application JSON byte counts are not total wire
bytes or net link savings. Capture fidelity, WCET and hardware trust remain
unqualified unless separately evidenced.

## 8. Gate F — Resolve same-input outage recovery before execution

**Current contract limitation:** `pathCRuntime.ts` retains metadata and signed
evidence, not replayable compressed input. Source admission claims are durable
and one-use. If a receiver outage interrupts transfer before a complete source
bundle exists, the current adapter cannot promise same-input retransmission.
This limitation blocks an outage scenario that requires that recovery.

Define and approve the exact failure phase and expected evidence **before**
installing or inducing a fault. Do not cause a live outage to discover whether
the required input can be recovered.

- If the original complete source bundle already exists, an approved recovery
  may reconcile that bundle against retained receiver source/acknowledgement
  records without recapturing. State exactly which phase was interrupted;
  do not call post-completion readback a recovered failed transmission.
- If the required scenario needs compressed-byte resend, first obtain a
  separately reviewed recovery implementation and retention/deletion policy
  binding the exact original input, encoded bytes, admission and immutable
  receiver claims. No new queue, raw packet journal, resend endpoint or claim
  reset is authorized by this document.
- Never rerun `/path-c/capture`, mint a new admission for different input and
  call it recovery, clear durable claims, overwrite failure records, silently
  switch interfaces or weaken receiver admission.
- Recovery that cannot preserve the approved bindings remains **INCOMPLETE**.
  Preserve failed/interrupted records and reconcile the actual stopped process
  group before any separately authorized stale-lock intervention.

## 9. Gate G — Evidence review and current disposition

The acceptance package must independently bind the approved source/release,
actual targets, separate enrolled roles, human authority, exact configuration,
live admission, complete signed run, PCM disposition, post-restart readback
and approved same-input outage/recovery evidence. Retain original gaps and
failure outcomes. Redacted summaries do not replace private original evidence.

**Current disposition: NOT_READY — planning complete; physical acceptance not run.**
The next decisions are scoped recovery versus new enrollment, establishment of
the trusted release-signing/delivery procedure, and approval of a technically
supported same-input outage scenario. None is granted by accepting this plan.
