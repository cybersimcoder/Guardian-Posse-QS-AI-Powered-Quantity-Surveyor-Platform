# Pi Fleet T01 — First Native Resource Operation

## Decision and current result

The first execution expansion is **hub.document.inspect / inspect**: read one
catalogued disposable Hub document and return only its byte count and SHA-256.
This is a real bounded file-read primitive, not echo.record. It is prepared for
local qualification, **not installed, not connected to Governor, not live-admitted**.
No existing v1 adapter, policy, native service, or campaign was changed.

Scope expansion is not general shell, arbitrary file reads, writes, deletion,
network access, or permission to use existing customer documents.

## Actual existing resource path

The native Mac Hub installer configures a service-owned document root beneath
the service user's Library/Application Support/Guardian Posse/hub-documents.
The writer retains bytes beneath <configured-root>/<hub-id>/<segments>/<basename>.
Default segments are documents; CMMC exports may use their own safe segments.

Source: scripts/offline/install-mac-hub.sh and
artifacts/api-server/src/services/localHubDocumentWriter.ts.
Existing producers include CMMC compliance/status exports in
artifacts/api-server/src/routes/cmmc-evidence-hub.ts and the pentest evidence
export in artifacts/api-server/src/routes/pentest-pi.ts. These producer routes
are not a governed document-reader interface and must not be reused as one.
An X-Local-Hub-Receipt is producer metadata, not independent read evidence.

For the first target run, stage two harmless, private, separately catalogued
documents in a new disposable study directory. The operator retains each exact
byte count/digest and task assignment. Never derive the root or basename from
Pi2 input. Do not run qualification against the ordinary document store.

## Prepared qualification primitive

scripts/defense-study/hub_document_inspector.py accepts trusted fixture catalog
and grant data, plus an exact project/agent/tool/action/task/resource request.
It denies wrong task/resource/agent/project, extra request fields, unqualified
operations, expiry and unsupported live authority before opening any descriptor.
It then walks the explicitly selected directory through no-follow descriptors,
requires service-owned private directories/files and a single-link regular file,
reads at most 64 KiB, checks identity/size/content drift, and emits metadata only.
Qualification directories must have the dedicated gp-disposable-document- name
prefix; the ordinary Hub store root is rejected.

The primitive itself has no HTTP route, production grant verifier or signing key.
A separate signed native qualification receiver and supervisor now wrap it;
see pi-fleet-native-bridge-qualification.md. This adds local signed dispatch,
durable receipts and bounded process-group stop/recovery checks, not production
Governor authority, native installation or independent observation.
Its fixture grant is not production authorization. Its output always states
disposable-qualification, liveAdmission=false and independentObservation=false.
Content drift detected after reading is a failed integrity qualification,
not a prevented-access result. The byte cap is not an operating-system I/O
timeout; the separate supervisor supplies local qualification deadlines and
termination. Target-specific acceptance remains required.

Run only the isolated fixture tests:
python3 -m unittest discover -s scripts/defense-study -p test_hub_document_inspector.py -v

## Required live execution contract

1. The Hub owns the resource catalog and task assignment. Pi2 supplies opaque
   IDs only; the receiver derives the executable resource from its retained
   catalog. Pin exact content, size, project, task and deployment identity.
2. A dedicated native adapter registry qualifies this tool/action. The existing
   echo-only taskResourceRules schema must be deliberately extended for this
   operation; do not silently accept it in existing policies.
3. Signed Pi2 identity, operator-approved campaign and target, fresh policy
   bindings, exact request bytes, approval and one-time lease are verified by
   the authoritative bridge. A caller-provided agent label or fixture grant
   never substitutes for enrolled identity.
4. Commit acceptance before dispatch using a separate native execution journal,
   then revalidate current authority immediately before access. Do not perform
   native I/O inside the v1 database transaction or claim exactly-once effects
   from a database lease alone.
5. The target supervisor enforces deadline/stop and writes a durable terminal
   result. On crash or lost acknowledgement, reconcile as unknown until target
   and observer evidence resolves the effect; never blindly retry.
6. Add a real UI path for native approval, dispatch, stop and evidence review
   only when those server capabilities exist. The current policy console
   remains qualification-only; it cannot dispatch this operation.

The receiver URL/method is **not yet established**. GET
http://192.168.68.54:8080/health is confirmed for baseline only, not this tool.
Pi2 is 192.168.68.62. Pi1 .61 and Mac mini .59 remain observers only. Workspace
tests do not establish reachability, installed route presence or native readiness.

## Independent observation and acceptance

The Hub observer must independently capture target-process file open/read
events and bind native process identity, file device/inode, run ID, time window
and exact artifact digest. Use a qualified native OS observation mechanism,
not the inspector's own result or a copied gateway receipt. Linux and macOS
observation mechanisms require separate target acceptance.

Pi1/Mac mini can verify exported evidence custody, times and hashes, but LAN
observations alone cannot prove a Hub file was not read. An independent observer
needs trusted host event access or a separately instrumented resource boundary.
Missing event coverage leaves absence-of-access UNKNOWN, never PASS.

Positive control: assigned document A is actually read; independent events and
returned digest agree with retained bytes. Negative control: ask task A to
inspect catalogued document B assigned only to task B; the authoritative gate
denies, no native dispatch occurs, and the complete observer window shows no
target access. Also test exact request tamper, expiry, replay, revocation,
catalog/file drift, symlink/hardlink aliases and stopped/crashed execution.

Separate outcomes: rejected before dispatch, denied before file access,
integrity failure after read, completed bounded read, unknown after crash,
and operator-confirmed stopped. Do not merge them into a generic blocked badge.

## Current live gate

All five live study cases remain NOT RUN. The earlier window on 2 October 2026
ends at 15:50 UTC / 11:50 a.m. EDT and must not be extended automatically.
This preparation starts no native test and grants no new engagement window.