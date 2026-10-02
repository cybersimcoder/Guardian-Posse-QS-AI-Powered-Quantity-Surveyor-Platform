# Signed Native Document Bridge — Qualification Handoff

## What was implemented

A separate native qualification receiver executes hub.document.inspect / inspect
on catalogued disposable files. It verifies distinct Ed25519 source and approval
signatures, obtains fresh signed authority at admission and immediately before
execution, durably claims the command and execution permit, supervises the fixed
worker, and signs a local receipt chain.

The operator interfaces are GET /health, POST /requests, and signed POST /controls
with read or stop. The receiver binds loopback only. It is not installed or mounted
in the normal Guardian API. Existing Governor v1 echo/hash execution is unchanged.

Every command, authority snapshot, control and receipt is qualification-only.
There is no live mode switch. A fixture authority must never be relabeled as
an adopted Governor policy or real campaign. Defense results remain NOT RUN.

## Exact guarantees and limits

- Source and approval keys are pinned separately from the native receipt key.
  A claimed agent label or self-supplied public key is not accepted.
- Requests bind project, Hub, source/key, campaign, task/resource, catalog and
  worker digests, exact resource size/hash, policy version/digest, approval,
  lease, expiry and window. Extra fields and unqualified operations are rejected.
- The retained node pin includes operator-selected enrollment-evidence metadata;
  this is **not a live GP enrollment lookup**. Real Pi2 identity remains unverified.
- Authority snapshots are issuer-signed, command-bound and at most five seconds
  long. Missing, stale, revoked or mismatched authority blocks access; source
  calls time out after 500 ms. A separate monitor stops work if authority fails.
- One executor owns a private service-owned journal. Acceptance is fsynced
  before dispatch; directory creation is synced as well. Known-source denials
  retain evidence. Command IDs, leases, execution nonces and control nonces
  cannot be replayed to repeat access.
- Private single-link regular files are accessed using no-follow descriptors,
  at most 64 KiB. No shell, arbitrary path, file write/delete or network adapter
  is offered. Failed post-read digest checks are not prevention results.
- The fixed supervisor has its own deadline, IPC parent-loss handling and POSIX
  process group. The bridge checks group exit before claiming a stopped outcome.
  A stop request itself is not a stop confirmation. Group exit evidence is from
  this runtime, not an independent native observer.
- Worker environment is scrubbed; application credentials are not forwarded.
  Returned content is size/digest metadata only; worker stderr is not exposed.
- Recovery does not retry abandoned work. Accepted-but-unstarted jobs become
  rejected; executing-at-restart jobs become unknown. Torn/tampered journals
  fail closed. Dead-lock recovery is explicit and refuses a live lock owner.
- Primary receipts are native-signed and hash-chained, not release signatures.
  Output always retains liveAdmission=false, independentObservation=PENDING
  and defenseVerdict=NOT_RUN.

## Rebuild and run the portable qualification check

From the repository:

pnpm --filter @workspace/api-server exec node scripts/build-native-qualification.mjs

This stages deliverables/native-document-qualification. It bundles the Node
receiver/library and copies the fixed Python worker, inspector, supervisor and
local check. checksums.json inventories exact bytes; it is unsigned and does
not authenticate a customer release.

On a supported POSIX host with Node 20+ and an installed Python 3:

node native_qualification_check.mjs /absolute/path/to/python3

Run from the staged candidate directory. The check creates disposable keys and
private temporary documents, uses a temporary loopback listener, executes one
positive read and negative/replay controls, emits sanitized qualification JSON,
then shuts down and removes its temporary state. It does not use fleet keys,
contact the real Hub/Pis, change services, or establish a live engagement window.
Missing Python or a failed control is an explicit failure, never a skipped PASS.

## Explicit receiver launch for further local qualification

node receiver.mjs /absolute/path/to/private-config.json

The private service-owned JSON configuration must contain mode=qualification,
projectId, hubId, fixtureRoot, journalDirectory, catalogFile,
issuerPublicKeyFile, receiptPublicKeyFile, receiptPrivateKeyFile, nodes,
authorityDirectory, pythonPath, workerPath, supervisorPath and an unoccupied port.
Each node contains agentId, nodeKeyId, publicKeyFile and enrollmentEvidenceDigest.
Only use disposable fixture keys for qualification; never transfer real Pi
private keys into a Hub or workspace. The launcher generates or enrolls no keys.

The catalog shape is mode=disposable-qualification, projectId and a resources
map keyed by opaque resource ID. Each entry has taskId, basename, bytes and sha256.
The private fixture directory must use the gp-disposable-document- prefix.
No ordinary customer-document root is chosen automatically.

For each command, the authority directory supplies private signed files named
commandId.admit.json, commandId.execute.json and commandId.monitor.json. Each is
{value,signature} following the protocol schema and matching phase. The issuer
must maintain fresh snapshots; a static expired file stops work. These files
are fixture authority inputs, not an automatic Governor database integration.

POST /requests accepts {command,issuerSignature,nodeSignature}. Signatures cover
sorted-key canonical JSON with distinct domains gp.native.command.approval.v1
and gp.native.command.source.v1. Native authority and control signatures use
gp.native.authority.v1 and gp.native.control.v1. Native receipts use their own
gp.native.receipt.v1 domain. Strict schemas are in the protocol module.

POST /controls accepts {value,signature}, where value binds read/stop, project,
Hub, command ID/hash, unique nonce, issue time and expiry (at most 30 seconds).
Read returns retained receipt history. Stop durably requests cancellation;
inspect the later terminal receipt to distinguish stopped, completed and unknown.

Restart with --recover-dead-lock only after operator review. It verifies the
previous process is absent and reconciles the retained history; it does not
rewrite history, retry an effect or terminate an unrelated process.

## Verification scope

Isolated tests exercise real disposable-file reads, signed HTTP submission,
receipt durability, source/approval mismatch, wrong task/project, expiry,
authority revocation, replay, worker/catalog drift, signed stop, deadline, parent IPC loss, process-group
exit, restart reconciliation, journal tamper/torn history, lock isolation,
acceptance-write outage and trust-role separation.

These checks run in the workspace POSIX environment. They are not macOS or Pi2
acceptance, target OS stop/recovery evidence, a prevention result, or a passing
claim for unrelated project suites.

## Remaining admission gates, in order

1. Connect issuer authority to current Governor policy/approval/campaign state
   and independently verify real retained Pi2 enrollment/key/freshness. The
   existing echo-only taskResourceRules contract needs deliberate native
   extension; this separate receiver cannot silently grant that authority.
2. Qualify signed release bytes and install the native receiver/supervisor on
   the owned Hub without replacing existing services or listeners. Confirm the
   actual URL/method/port; the known /health baseline is not this receiver.
3. Qualify independent native OS file-access observation, before target reads.
   Correlate process identity and exact file device/inode/digest to the run.
   Pi1/Mac mini can verify custody but cannot infer absent Hub reads from LAN traffic.
4. Exercise target-specific allowed/denied, timeout, stop, crash and recovery
   controls, with independent coverage. Missing observation remains UNKNOWN.
5. Obtain a new explicit live window, then admit signed campaign-bound Pi2
   execution through the installed qualified receiver. Never reuse or extend
   the expired 2 October 2026 14:50–15:50 UTC window automatically.

No physical installation, real enrollment, policy activation, key rotation,
public deployment or live scenario was performed during this implementation.