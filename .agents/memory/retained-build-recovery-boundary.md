---
name: Retained build recovery boundary
description: Why automated cache-preserving recovery stops at the dependency-install boundary.
---

Keep automated retained-stage recovery limited to a failed frozen dependency
installation. Recovery after compilation has begun needs a separately designed
and reviewed phase-evidence protocol, not an expansion of the install retry.

**Why:** Compilers and generators can change approved generated inputs and
produce declarations consumed by later targets. Step labels alone cannot prove
that retained outputs and source preimages form a coherent build. The earlier
manual field recovery does not establish a general automatic skip/restart rule.

**How to apply:** Preserve historical failure and completion evidence. If asked
to resume later compiler phases, scope exact per-phase input/output bindings and
explicit disposition of occupied outputs before implementing it. Do not delete
outputs, reinterpret historical success, or use a retry as installation authority.

A follow-up audit refusal is not, by itself, permission to alter an admitted
candidate. Compare the audit's assumptions with the original qualification
contract before prescribing a repair to retained files.

**Why:** A completed Mac compilation was followed by a diagnostic refusal, and
inspection found that the diagnostic's policy was stricter than the builder's.
Changing the candidate merely to satisfy that mismatch could destroy valid
retained evidence without identifying the actual failed path.
A subsequent operator-returned read-only audit verified the inventoried outputs
against previously returned metadata hashes without modifying the retained
stage. This supports aligning the audit with the producer's contract, not
treating an output audit as full source coverage or runtime acceptance.

**How to apply:** Repair and test the diagnostic separately; preserve the stage,
receipts and source pin. Keep compiled-output and source-entry admission policies
distinct, and report a precise failing path instead of declaring the build corrupt.

Completeness checks must use the producer's declared output roots and distinguish
file manifests from directory manifests. Count empty directories without
declaring them unexpected files; never broaden the check into dependency trees
or unrelated source/state directories.

**Why:** The builder inventories regular output files, not empty directories.
Inventing a directory manifest would create false refusals, while scanning
dependencies would cross the operator-approved privacy and read-budget scope.
Operator-returned Mac completeness observations confirmed this policy for both
earlier and newly rebuilt candidates: inventoried-source bytes, the approved
link, executable modes and declared output roots were verified without stage
writes. This also confirmed the metadata-capture-then-bound-verification
procedure. Those confirmations do not cover extra source files, dependencies,
signatures, process termination or live runtime behavior.

**How to apply:** Refuse unexpected files, links and special entries within
declared output roots, report precise relative paths, and preserve everything.
State separately whether unchanged source payloads, source aliases, extra source
files, dependency trees, signatures and live runtime were actually checked.

Bind each retained-build or installation-preflight observation to the current
operator-returned stage and inventory identity, even when its output and target
counts match an earlier successful build.

**Why:** Different retained builds can report identical counts while having
different source pins, metadata preimages and output hashes. Reusing older
bindings would test the wrong evidence.
An observer's historical master reference is not approval to replace the
operator's independently reviewed candidate or update the working checkout.
The operator also returned successful inventoried-output verification for a
newly rebuilt candidate using its own source-pin metadata preimages, with
unchanged source bodies and unlisted files explicitly left outside the result.

**How to apply:** Derive preimages from the exact current source pin and bind
only hashes actually returned for that stage. Unknown receipt/source-inventory
anchors stay unknown; an output-inventory check may use locally consistent
metadata without claiming externally anchored receipt or full-source verification.
If a completed output check omits hashes needed for broader verification,
capture only the missing metadata rather than repeating passed payload reads.
Those later hashes bind the next observation; they do not retroactively prove
historical build-time custody or turn local receipts into signatures.
The operator confirmed that the metadata-only capture works without rehashing
source/output payloads. Its returned digests supply the subsequent check's
inputs, not a completeness or runtime-acceptance result by themselves.

Read-only runtime preflights must remain metadata observations, not implicit
launch authorization. Avoid process arguments and environment dumps; use
sanitized process IDs/groups, executable classes and bounded directory
associations instead.

**Why:** Process arguments and environments can expose credentials. Current
working-directory associations and visible listeners cannot establish service
identity, historical build termination, complete port availability or effective
isolation, even when every observation command succeeds.

**How to apply:** Report incomplete OS observations as unknown, preserve the
working installation and retained stage, and require separate approval plus
qualified containment before executing any candidate application.

Treat an unrecognized process-name classification as a diagnostic limitation,
not evidence of an unknown or malicious executable. Supporting text-mapping
filename matches remain tentative, never binary or service attestation.

**Why:** Native listener observations completed with operator-owned records but
an exact-name allowlist could not classify their reported command names.
Broadening into argument, environment or configuration dumps would disclose more
than needed. OS text mappings may include libraries as well as executables.

**How to apply:** Refine only the selected listener metadata, return sanitized
classes and their basis, keep ambiguous matches explicit, and preserve separate
source, supervisor and upstream identity gaps. Do not escalate into repeated broad
audits or host changes merely because a sanitized classifier returns OTHER.

A coarse working-directory admission refusal is not evidence that a verified
candidate is corrupt or that permissions should be repaired.

**Why:** The operator's installation preflight matched the retained candidate's
metadata bindings while rejecting multiple conventional working-checkout
directories and leaving one listener profile unknown. The observer did not
distinguish directory types, ownership and writable modes, nor did it identify
the loaded runtime. Its generic unverified-gates list was not a newly executed
failure of previously completed toolchain or payload checks.

**How to apply:** Keep prior passing evidence, distinguish working-checkout
metadata from candidate outputs, and clarify only the failing metadata scope.
Do not infer missing backups from one missing conventional folder or authorize
chmod/chown, source resets, rebuilds or service changes from these labels.

If only process correlation fails while bound source and listener observations
succeed, diagnose the failed metadata query separately using sanitized outcome
and aggregate parser counts. Do not repeat passed byte audits or repair the
candidate merely to obtain a complete diagnostic report.

**Why:** A native preflight returned valid source bindings and listener metadata
but unknown process correlation. The original report did not distinguish a tool
failure from a parser refusal; that uncertainty is not evidence of damaged build
files or permission to stop working services.

**How to apply:** Preserve the existing results, expose no raw process output,
and retain the original fail-closed policy until target evidence identifies the
actual compatibility issue. A later matching sample does not explain the older
failure or independently prove historical process termination.

Validate process-row structure before applying reported-UID scope filtering.
Exclude and count well-formed nonmatching-UID rows rather than invalidating all
matching operator rows; malformed rows must still make correlation unknown.

**Why:** The native process query succeeded but included well-formed rows whose
reported UID differed from the selector. A blanket all-rows UID requirement
discarded otherwise valid operator metadata. The observation establishes the
mismatch, not which accounts or privilege mechanism caused it.
The operator subsequently confirmed this filtering policy on Mac: both process
and listener observations completed with nonmatching UID rows excluded and no
candidate file-body reads. This validates metadata collection only, not live
application health, complete process termination or launch containment.

**How to apply:** Never classify an excluded row as an operator process. Require
matching listener ownership as well as a process match before assigning an
executable class. Recheck only fresh OS metadata, with passed file/source
evidence explicitly marked not rechecked; no launch or stopping authority follows.

Containment source preparation uses exact-preimage overlays, not edits to live
artifact entry points or retained native builds. Until the native adapter is
qualified, an acceptance request must refuse before application imports rather
than interpreting flags, model checks or receipt fields as native authority.

**Why:** The approved work was source preparation and disposable fixture testing,
not activation. Applying guards to served workspace entry points could trigger
hot reload; altering retained source would invalidate previously verified bytes.
No kernel/browser qualification was available to justify an enabled test lane.

**How to apply:** Keep overlays unapplied for review, preserve normal-profile
bodies and all existing services, and report source preparation separately from
a new built candidate, native enforcement and runtime acceptance.

Containment denial probes must target only synthetic canaries and test-owned
endpoints, never operational files, credentials, databases, public DNS/Internet,
office peers or Pis merely because denial is expected.

**Why:** A mechanism being qualified may fail. A failed denial must not itself
expose working data or contact an unauthorized service. Successful loopback
checks cannot establish non-loopback, IPv6, UDP, DNS or browser confinement.

**How to apply:** Require separately approved controlled targets for additional
coverage; keep baseline and permitted-operation controls. Missing responses and
application errors are not OS-denial evidence, and source fixtures never grant
native authority or independent cleanup proof.

## Package-manager preflight refusals

A version-check refusal is not a failed dependency installation. Preserve that
receipt and use a separately recorded fresh attempt rather than forcing the
install-only resume protocol.

**Why:** The PATH-selected manager can be incompatible while the required version
already exists in the operator's cache. Changing global tools or Node would
broaden scope without establishing the cached manager's compatibility.

**How to apply:** Treat cached package metadata as a candidate only. Select its
explicit CLI using the existing Node, retain the normal runtime version gate,
and keep nested product scripts on that same manager. Never rewrite historical
phase evidence or silently replace the global package manager.

Verify the retained manager's current location on the target before creating a
new source checkout; earlier successful builds do not establish present paths.

**Why:** A source-staging/build handoff reached its tool preflight and refused
the expected private-manager location. Fixture success had established command
logic, not the retained tool's availability on that Mac. The source checkout
could already exist although dependency installation and compilation had not
started.

**How to apply:** Gather bounded read-only metadata for explicit known locations
without executing discovered tools. Cache package metadata is only a candidate,
not inventory qualification. Preserve the staged source; a later build must
reverify it and use a fresh build stage, not rerun source staging or interpret
this refusal as compiler recovery or tool-installation authority.

An explicitly selected existing cache can be qualified against a complete
inventory derived from the already-pinned package archive, without activating
Corepack or installing a new manager.

**Why:** Reusing the operator's existing exact version avoids unnecessary
global-tool changes, but version metadata alone supplies no byte integrity.
Operator-returned Mac results subsequently reported completed compilation using
this explicitly selected cache with pre/post inventory checks and no manager
replacement. This supports build compatibility only, not independently verified
outputs, signed release, process termination or runtime acceptance.

**How to apply:** Require explicit location selection rather than silent
fallback, verify every executable package input before use and recheck afterward,
and narrowly describe any excluded non-executed metadata. Treat those as
point-in-time checks, not publisher signatures, exclusive custody or protection
against hostile concurrent cache changes. Keep any snapshot/custody hardening
separate from a source-only compilation handoff.

## Compiler IPC path limits

Keep the complete temporary IPC pathname within the target OS's byte limit,
including generated UID/PID components and the terminating NUL. Use an owned,
private, short directory inside the approved build parent and record its scope;
do not inherit arbitrary temporary paths or move occupied stages.

**Why:** Two otherwise typechecked Mac targets failed before their build
entrypoints ran because tsx placed a Unix socket under a deeply nested stage.
The shared failure was path length, not evidence that Node, pnpm, or either
application's TypeScript needed replacement.
The operator subsequently returned a completed Mac build with the short private
temporary sibling and unchanged Node/pnpm versions; both previously failing
targets compiled. This confirms the field workaround at compilation scope only,
not runtime, installation, signatures, or production acceptance.

**How to apply:** Check UTF-8 byte length, private ownership, and canonical paths,
and test the actual compiler launcher. Workspace subprocess results establish
regression coverage only; qualify the corrected pinned source separately on Mac.
Preserve existing output and historical receipts while doing so.
