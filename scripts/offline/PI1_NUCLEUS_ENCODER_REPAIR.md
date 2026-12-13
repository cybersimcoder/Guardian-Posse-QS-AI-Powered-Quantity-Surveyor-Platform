# Pi 1 Nucleus encoder — repair candidate, not installation authority

Start with the [operations manual](../../docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md)
and WI-NUC-03. This is its targeted repair supplement, not another installer.

## Known failure and limits

The operator's Pi 1 service observation identified `gp-nucleus-encoder.service`,
working directory `/opt/guardian-posse`, repeatedly exiting with code 1.
The journal named `/opt/guardian-posse/.nucleus/encoder-server.js`; a separate
local existence check reported that file absent. The maintained Pi installer
contains the same service entry. These are operator-returned observations,
not signed device acceptance or proof that every installation has this defect.

The candidate supplies the maintained `nucleus-field` runtime and its resolved
Express dependencies. It does **not** supply a fabricated replacement for
`encoder-server.js`, reconstruct an unknown legacy implementation, change that
service, activate Path C, or assume compatibility with its existing environment.
It preserves separate SDK modules, including `nc2Binary.js`, whose actual bytes
are bound by Path C admissions.

## 1. Prepare on the approved build host only

Use the existing frozen, hook-disabled workspace dependency installation and
qualified toolchain. The preparer performs no downloads, package installation,
application startup, enrollment, capture, database access, signing or host-service
operations. Compiler children receive a private temporary home and minimal
environment, not operator credentials. Build tools parse source; they do not
import the field entrypoint.

The CLI requires `--expected-source` with an independently reviewed full Git
commit and `--output` naming a **new direct child** of `generated-artifacts`
whose basename begins `pi1-nucleus-encoder-`. Do not fabricate a source pin or
take a successful local build as source approval. Output paths outside this
build-output directory and occupied stages are refused.

Record the emitted `manifestSha256` independently. The source-input inventory
binds the listed actual worktree bytes; a commit identifier alone does not assert
a clean checkout or include uncommitted preparation changes. Promote the final
reviewed preparation source before relying on its commit as a release pin.

The output contains:

- `runtime/bin/nucleus-field.js` and its compiled SDK import graph;
- `runtime/nc2Binary.js`, unchanged by dependency bundling;
- a self-contained CommonJS Express bundle with no non-built-in external
  dependencies, version inventory, input hashes and dependency license files;
- `candidate.json`, written last, with every payload hash and explicit
  `UNSIGNED_NOT_APPROVED_FOR_INSTALLATION` status;
- this procedure and the standalone read-only `verify-candidate.mjs`.

Generated payloads are build evidence, not merged source deliverables. The
maintained preparer, verifier and tests are tracked and reproduce the candidate
after merge. Do not check bundled dependencies, archives or build stages into
Git. Retain approved release media using the existing controlled artifact
custody process, not public object serving or an unverified download URL.

## 2. Verify exact bytes — this is not a signature

With the independent manifest digest from the approved build record, invoke the
standalone verifier with the candidate directory and that digest as its two
positional arguments. It reads files only and rejects changed, extra, missing,
unsafe or symlinked content. Do not obtain the expected digest from a potentially
substituted candidate and call that independent verification.

`CANDIDATE_BYTES_MATCH_NOT_RELEASE_ACCEPTANCE` never means ready to install.
The verifier does not verify a publisher signature, perform dependency
vulnerability clearance, attest equipment or approve execution.

## 3. Stop for exact-target release and configuration review

Before any transfer, installation or service change, establish:

1. The exact Pi 1 hardware and existing enrolled encoder identity, independent
   operator authority and Mac receiver identity, under the intended owner.
2. Original installed service/configuration, existing source and recovery
   references. Preserve keys, state, queues, codebooks, receipts, ownership and
   permissions. Never source or paste private configuration into chat.
3. A verified native ARM64 Node/toolchain and complete candidate release-content,
   dependency/license and exact-artifact QA review. Build-host compilation is
   not Pi execution.
4. The existing role-specific **effective** environment: `NUCLEUS_MODE=encoder`,
   explicit existing node/credential IDs, native credential backend and original
   key/state/queue references, current codebook approval and exact listener.
   The general API's `PORT` must not silently become the encoder's port.
   Do not use SDK defaults for node identity, listener, credentials or API origin.
5. The existing authenticated receiver transport. Preserve the Mac's nginx,
   API and decoder listeners; a new `0.0.0.0` bind, firewall exception or
   unsigned HTTP fallback is not a repair. Path C requires the approved HTTPS
   receive route and existing role authentication.
6. A new, approved source-only stage and independently verified publisher
   signature binding these exact bytes through the existing release authority.
   The old ceremony kit's signature record is not a field-runtime release.
   Do not invoke the combined Mac/Pi release signer with fabricated Mac payloads
   merely to sign a Pi-only candidate.
7. Exact-target installation/cutover authority naming original service-definition
   hash, new payload hashes, reviewed effective configuration and rollback
   procedure. No installer, unit override, enable/restart or automatic rollback
   command is included in this candidate.

If any gate is missing, retain **NOT_READY**. The candidate is not a drop-in
replacement and must not be copied alone to the legacy missing-file path.

## 4. Preserve and qualify the physical path after approved promotion

Use [the existing Path C procedure](DATA-CENTER-PCM-PATHS.md), WI-NUC-03 and the
maintained admission/receiver/verifier contracts. Both installed field processes
must already be qualified with their separately reviewed public trust policies.
Do not create or rotate identities to make those policies pass.

The approved first interface for the present preparation is Pi 1 `eth0`, with
operator-confirmed non-CUI test traffic. Reconfirm that scope at execution time.
The adapter does not apply a host/port packet filter; approval must cover all
observable traffic. Do not silently expand to `wlan0`, `gp0` or aggregate `any`.
Capture is bounded by **60 seconds or 8 MiB, whichever occurs first**.

Issue the independent operator-signed admission just in time (at most five
minutes). Bind exact source/receiver identities, actual delivered runtime hashes,
owner/workspace, interface, scope, window and limits. The signed digest must be
admitted by both current policies. Chat approval is not this signature.

Require exact restored SHA-256 **and length**, source and receiver signatures,
full admission/source/acknowledgement/terminal bindings and separately retained
receiver readback. A receiver-only acknowledgement is incomplete. Plan approved
restart timing around the current admission and two-minute verifier freshness
limits; do not backdate the verification clock or relabel an expired check.

Do not manufacture same-input outage recovery: the current adapter retains
metadata, not a replayable compressed request. It permanently claims each
admission, including interrupted runs. If an approved outage loses a reply,
reconcile both ends' retained original records before further actions. Never
delete claims, clear capture locks without process-group reconciliation, or
recapture new bytes under the old admission. If the required recovery cannot be
witnessed with the installed contract, keep acceptance incomplete and obtain a
separately reviewed exact-byte recovery design; a different run is not recovery.

## 5. Rollback boundary

Before cutover the installed system is unchanged: leave the candidate isolated.
After a separately approved change, rollback must restore the recorded original
service definition, source/configuration and permissions while preserving all
new receipts, sequence state, queues and incomplete claims. Restoring the known
missing-file launcher configuration restores the prior **failed** state, not a
working encoder. Do not claim recovery merely because a rollback command exits
zero, and never overwrite newer evidence with an older snapshot.

## 6. Managed-service promotion after physical acceptance

After the signed candidate passed physical acceptance, the
[managed-service promotion procedure](nucleus-service-promotion/README.md)
updates the existing `gp-nucleus-encoder.service` in place to launch that
signed runtime. Apply and rollback each need exact-target approval. The
procedure refuses original-unit drift, drop-ins, service-account changes and
non-empty `activeAdmissionHashes`. It re-verifies the candidate bytes before
every start and keeps a private backup of the original unit. Rollback restores
the recorded failed baseline and leaves new evidence untouched.
