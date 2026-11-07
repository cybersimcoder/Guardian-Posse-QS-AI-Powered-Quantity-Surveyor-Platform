# Twelve-frontend Mac rebuild — handoff review

**Historical record only:** the BFS Guide was subsequently deleted by operator
instruction and is excluded from current installations. Preserve the original
receipt counts below; do not reuse this historical app inventory for a new release.

**Status: MAC_COMPILATION_AND_RETAINED_SOURCE_OUTPUT_VERIFICATION_REPORTED_COMPLETE.
No runtime activation or production acceptance.**

This is an engineering handoff review, not an installer or permission to run a
build. The operator starting point remains the
[Guardian Posse Operations Manual](GUARDIAN_POSSE_OPERATIONS_MANUAL.md).
Use the full inventory and acceptance boundaries in
[First-party Hub runtime acceptance](HUB_FIRST_PARTY_RUNTIME_ACCEPTANCE.md).

## Latest operator-returned compilation result

The operator returned `NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED` for source
`ccbab141b6e1101fefea2924ebe296e42d53d053`, with retained stage
`$HOME/GuardianPosseHub-isolated-build.v8Lsk5`.
All 32 reported steps passed. All fifteen expected targets, including the twelve
frontends, report `COMPILED_NOT_ACCEPTED`; their identities match the pinned
handoff. Frozen dependency installation and original-source reverification
passed. The cached manager reports 1,068 files verified and post-build
reverification `PASS`.

The compilation result reports 1,161 inventoried output files and inventory SHA-256
`b4b8ad32905b4b1916302edb7212a09c6719da8ed724cd2375184666b5c15945`.
The subsequent operator-returned read-only result reports successful readback
of all those inventoried files against the bound hash. The Agent has not
directly accessed the physical Mac.

`NOT_ACCEPTED` is the expected compilation-only disposition, not a compiler
failure. Signing, native acceptance and independent build-process termination
remain unverified. Runtime start, database access and state migration were not
requested; the summary reports no service restart and `productionReady: false`.
Preserve both the staged source and completed build. Do not infer installation,
launch, cutover, cleanup or release authority from this result.

The preparation history below predates that returned Mac result. No physical
Mac actions were executed by the Agent.

### Completed operator-returned read-only output check

The output-only supplement is
`generated-artifacts/mac-hub/postbuild-v8Lsk5-output-readonly/verification-handoff.html`.
It binds the exact current stage, source commit, 32 steps, fifteen targets,
1,161 output files and operator-returned inventory hash above. The two generated
metadata preimages come from this source commit, not the earlier build.
Its command SHA-256 is
`b5895bc59e9480a96cdb126b8cce73fb24d83db88508893ce8ad0a1854489836`.

It checks the inventory hash, inventoried output bytes, local receipt/source
inventory consistency and reviewed generated-file changes. It does not invent
external receipt or source-inventory hashes that the operator has not returned.
Receipt binding remains local-only. It does not rehash every unchanged source
file, enumerate unlisted outputs, inspect dependencies/caches or observe
processes, services or devices.

The maintained verifier's 21 source/delivery tests passed, including the actual
embedded command with simulated native defaults and write-denying filesystem
checks, plus unsupported-host refusal. HTML command roundtrip, clipboard and
selection fallback passed.

The operator subsequently returned `INVENTORIED_OUTPUTS_VERIFIED` for this
exact source, stage and inventory hash, with 1,161 artifacts verified, six
generated changes verified, and two timestamp-only changes verified.
The check reports 122,820,660 bytes read, no writes, no subprocesses and no
service restarts. This establishes the reported inventoried-byte correspondence
only, not signing, source completeness, installation or runtime acceptance.

Receipt binding remains `LOCAL_RECEIPT_ONLY`; source inventory metadata reports
`LOCAL_RECEIPT_HASHES_VERIFIED` for 10,212 rows. Unchanged source bodies were
not rehashed, source aliases were not checked, unlisted output/source files
were not scanned, and dependency trees were not inspected. The original
review checkout was not rechecked during this observation. Signing, native
runtime acceptance and independent build-process termination remain unverified;
`productionReady` remains false. No further Mac action follows automatically.

### Requested completeness checks: metadata bindings first

The operator requested the two-step read-only completeness procedure. The first
prepared supplement is
`generated-artifacts/mac-hub/postbuild-v8Lsk5-binding-capture/metadata-capture.html`.
Its command SHA-256 is
`994fc7b8fd36d57ee9eae479d147903e9fa91a80b35b64d37b18abb526ee7893`.

This first step reads only the receipt and three inventory metadata files,
verifies their current local consistency against the already-returned output
inventory identity, then rereads those same files before returning three
digests: the receipt, original source inventory and postbuild source inventory.
It reads no candidate source or compiled-output payloads and does not repeat
the successful output-byte check. Its limits are 96 MiB and a 30-second budget
checked during the observation.

The maintained verifier's 25 source/delivery tests passed, including detection
of metadata changed during capture, refusal of conflicting scope flags, a
simulated native-default execution that permits only read-only opens of the
four metadata files, and actual unsupported-host refusal. HTML command-byte
roundtrip, copy and selection fallback also passed. No Mac execution has been
performed by the Agent.

The operator returned `POSTBUILD_METADATA_BINDINGS_CAPTURED` for the expected
source, stage, 1,161 outputs, 32 steps and fifteen targets, with metadata
consistency `PASS` and 10,212 source inventory rows. The capture reports
8,567,148 bytes read, no source/output payload rehashing, no writes, no
subprocesses and no service changes. Its returned hashes are:

- Receipt: `a58a7ae59100f8903fd6ca1247e044149bd5a66f636b93acfd234701fed35075`.
- Original source inventory: `d1f59154d4fe7a6d3e2d6fb151aab0a6fd4d4e98cb598ad6acdbd494080352bd`.
- Postbuild source inventory: `1c8f9410138f9e1e0c5e6eb9a8f52f4e40d072fd9ae542b9ea41583076112c41`.

The second, already-requested checker is now prepared with those exact hashes:
`generated-artifacts/mac-hub/postbuild-v8Lsk5-completeness-readonly/completeness-handoff.html`.
Its command SHA-256 is
`c85f94993e8bc899a9c1f0023686f0750febfcfb9a5b92480397b8112f2a77c9`.
The maintained verifier's 26 tests passed, including self-contained completeness
execution with simulated native defaults, read-only file descriptors and no
candidate-code imports. The delivered HTML's command bytes, copy/fallback and
actual unsupported-host refusal were also checked.

The full command rehashes inventoried source contents, verifies the approved
alias and executable modes, and enumerates only declared compiled-output roots.
It does not enumerate dependencies, caches or unlisted source files outside
those roots. Empty directories are counted rather than treated as extra files;
unexpected files and links cause refusal, never deletion. The bounds remain
2 GiB, a 120-second budget checked during observation, 100,000 output entries
and depth 64.

The operator returned `SOURCE_AND_OUTPUT_COMPLETENESS_VERIFIED` for the exact
source, retained stage and output-inventory hash above. The result reports:

- All 1,161 inventoried artifacts verified.
- All 10,211 inventoried regular source files rehashed, plus one approved alias
  verified, accounting for all 10,212 source inventory rows.
- Receipt binding `OPERATOR_RETURNED_HASH_VERIFIED` and source metadata
  `EXTERNAL_BINDINGS_AND_LOCAL_RECEIPT_HASHES_VERIFIED`.
- Six generated changes verified, including two timestamp-only changes.
- Fifteen declared compiled-output roots and 1,219 entries scanned, with
  `NONE_IN_DECLARED_COMPILED_OUTPUT_ROOTS` for unlisted files.
- Zero empty compiled directories observed; 428,206,705 bytes read.
- No writes, subprocesses or service restarts.

This completes the requested compilation and retained-inventory completeness
milestone as reported by the operator. The Agent has not directly accessed or
executed commands on the physical Mac. Source payload checks compare against
the bound postbuild inventory; the original review checkout was not rechecked
during this observation. Dependency trees, caches and unlisted source files
outside declared compiled-output roots were not scanned.

Signing, native runtime acceptance and independent build-process termination
remain unverified, and `productionReady` remains false. Captured digests are
current-observation bindings, not proof of historical build-time custody or
signatures. Preserve the completed stage and receipts. No installation, runtime
launch, cutover, cleanup, source promotion or further Mac action is authorized
by this result.

### Subsequently approved: prepare read-only installation preflight

The operator separately approved preparation of a read-only installation
preflight, not installation or application startup. The supplement is
`generated-artifacts/mac-hub/install-preflight-v8Lsk5/installation-preflight.html`.
Its complete-command SHA-256 is
`7f978b58c6ba847ee093521f779e3752c47e549dc169582e0812eb05b4f1e858`.
It carries the maintained observers in memory, binds this candidate's exact
source/stage and four operator-returned metadata hashes, and preserves the
passed source/output audit as a prior observation rather than repeating it.

The check then observes fixed conventional-Hub/review-folder metadata, private
configuration permissions without contents, free space, FileVault, bounded Git
identity and reference-port listener metadata for 8080/18080. It starts only
the read-only OS utilities; there are no SQL/HTTP requests, backups/restores,
package-manager calls, candidate-code execution, service changes or writes.
The conventional working root is not discovered runtime identity, the two
reference ports do not cover all frontend ports, and recovery acceptance stays
unknown. The result deliberately remains `NOT_READY`; it cannot authorize
installation, identity adoption, migration, cutover or release.

The focused preflight/postbuild/release-gate tests passed 43 checks, including
actual self-contained delivery with simulated native defaults and only four
metadata files opened read-only. Copy/delivery checks are recorded alongside
the generated supplement. No Mac execution was performed by the Agent; an
operator-returned native preflight observation was subsequently supplied.

### Focused read-only ownership diagnostic

The operator subsequently approved preparation of a narrower metadata check.
The maintained `mac-relay-path-diagnostic-readonly.cjs` now reports individual
product-folder refusal reasons and sanitized listener-parser reasons, without
changing the original preflight's admission policy. Its self-contained supplement
is generated by `render-mac-ownership-diagnostic-readonly.cjs` at
`generated-artifacts/mac-hub/ownership-diagnostic/ownership-check.html`.

This is an Operations Manual supplement, not a new installation procedure.
It uses lstat metadata for the conventional Hub, artifact parent and twelve fixed
product folders, does not resolve product symlinks or inspect their children, and
does not read the completed candidate. Only two bounded passive lsof observations
run, for 8080 and 18080. Output includes refusal categories and field codes, never
raw process IDs, owner identities, stderr bodies or private paths. Effective ACL
access, actual runtime identity, recovery and installation readiness remain
unverified. No permission repair, application launch, service action, database
access, cleanup, source promotion or installation is authorized.

### Returned ownership check and approved listener-identity preparation

The operator returned the focused ownership report. All ten refused folders were
operator-owned real directories with both group-write and other-write bits set;
no ownership mismatch or symlink was observed. The conventional Grid folder was
missing. These findings do not invalidate the separately verified retained build
and do not authorize chmod/chown or other working-checkout changes.

The 8080 probe succeeded without stderr and reported two operator-owner process
records, but its additional `f` descriptor field caused the original strict
preflight parser to return UNKNOWN. No runtime service identity was established.
No listener was observed on 18080; this is not a port reservation.

The operator separately approved preparation of the read-only 8080 listener
identity supplement. The maintained collector is
`scripts/offline/mac-listener-identity-readonly.cjs`; delivery is generated by
`render-mac-listener-identity-readonly.cjs` at
`generated-artifacts/mac-hub/listener-identity/listener-identity.html`.
It collects only bounded listener, process comm/parent/owner and cwd metadata,
returns allowlisted executable classes and coarse location categories, and
rechecks the listener set. It does not collect process arguments/environments,
read configuration or candidate files, inspect launchctl, send HTTP/SQL, or
change any host state. Process metadata is non-atomic correlation, not binary
attestation, loaded-source identity, launchd-job identity or nginx-upstream proof.
No Mac execution of this newly prepared check is implied by workspace tests.

The operator subsequently returned a completed listener-identity observation:
two operator-owned records, both comm classes OTHER and cwd associations
OTHER_LOCATION, with an unchanged listener PID/owner set. One reported parent
PID 1; this establishes neither their mutual relationship nor a launchd job.
No service, executable binary, loaded source or upstream was identified.

The operator then approved refinement of this same observer. Its combined
cwd/text-mapping query stays limited to the selected operator-owned listeners,
returns only allowlisted filename classifications and explicitly records their
tentative basis. Multiple or contradictory classes remain AMBIGUOUS; unrecognized
names remain OTHER. Text mappings may include libraries and are not executable
attestation. The command count and time/output budgets are unchanged.
The replacement supplement is
`generated-artifacts/mac-hub/listener-identity/listener-identity-refined.html`;
run this replacement only, not both commands. Workspace verification passed
34 focused checks including title-like comm fixtures, ambiguous mapping
refusals, delivery integrity, copy/fallback and unsupported-host refusal.
This refined check has not yet been observed on the Mac; no host change is
authorized or claimed.

### Returned refined listener report and preservation-first plan

The operator subsequently returned the refined observation. Both selected
operator-owned listener records reported a single allowlisted nginx text-mapping
filename; the PID/owner set remained unchanged through six probes. This supports
preserving 8080 as the existing gateway port, not treating it as free for a new
API. It does not establish binary attestation, a master/worker relationship,
loaded source, supervising job or gateway upstream. No host mutation was reported.

The operator approved preparation of the
[preservation-first installation and rollback plan](MAC_PRESERVATION_FIRST_INSTALLATION_PLAN.md).
It is included in the Operations Manual's existing-Mac appendix and separates
historical verified-build evidence from future runtime/recovery, delivery,
permission, schema, activation and acceptance gates. It issues no executable
commands and grants no installation, database, backup/restore, stop/start,
configuration-read, cleanup or cutover authority.

### Returned installation preflight: metadata observed, installation not approved

The operator returned `READ_ONLY_METADATA_COLLECTION_COMPLETED` and `NOT_READY`.
All four candidate metadata hashes, the source/stage and inventory counts match
the issued binding. No source/output payload audit was repeated. The report
records no writes, application-code execution, package-manager invocation,
configuration-body access, credential disclosure, SQL/HTTP requests, Pi contact,
service changes or build/resume attempts.

All eight explicit metadata checks report `OBSERVED`, including Apple Silicon
normal-user context, Node 26.10.0, the conventional working Hub, private config
metadata, exact Git checkout root, minimum disk space and FileVault-on status.
Reported available space is 1,625 GiB.

The conventional working checkout reports
`66c163fe0898bf34fc20f5e7a13d394c2d1ff248`, different from the candidate, and must
be preserved. This is checkout identity, not proof of the loaded runtime's
identity. Ten reference application directories report `UNSAFE`, the old
`guardianposse-grid` directory reports `MISSING`, and the API directory reports
`OBSERVED`. `UNSAFE` combines type, symlink, ownership and writable-mode
refusals; it does not identify the cause or prove corruption. These observations
concern the conventional working checkout, not missing candidate build outputs.

Reference port 8080 remains `UNKNOWN`; no listener was observed on 18080.
Neither observation identifies a service, proves a port free/reserved or covers
all candidate application ports. The missing conventional recovery folder is
not evidence that no backup exists elsewhere. Database targets, backup/restore
acceptance, complete service ownership and executable-schema review were not
inspected by this check.

The report's generic unverified-gates list is not a new set of executed test
failures and does not invalidate the earlier cached-manager qualification or
source/output completeness result. Clarify the specific directory-admission
and listener uncertainties before an installation plan; do not repeat passed
builds, reset source, repair permissions, stop services or infer cutover authority.

## Verified source identities

- Canonical private repository:
  `https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git`
- Observed default branch: protected `master`.
- Observed live master:
  `9594a359056d3832594510fd39cd407b08bd48bd`.
- Tested workspace revision containing the twelve-frontend changes:
  `9b78ec60a82cb97d0bc55bd3b5f2eebafe064a85`.
- Previously built Mac source:
  `9a13ca0787b002ae3d96d820ef9bf08b664fbd06`.
- Published private review branch: `review/mac-twelve-frontends-20261105`.
- Published reconciled source:
  `ccbab141b6e1101fefea2924ebe296e42d53d053`.
- Verified published tree: `171e7555dcdb3b66550a389399c591a017aecf7a`.

The observed live master omits the BFS frontend from startup and lacks the
short private compiler-temporary-directory fix used by the retained successful
Mac build. The desired workspace revision was not available through the
canonical repository's commit API during the initial handoff preparation.
After separate authorization, the scoped changes were reconciled onto live
master and published to the review branch above. GitHub ref/commit/tree
readback matched the local candidate. Master was not changed.

**Use the published reconciled source identity, not live master or the
unpublished workspace checkpoint. The operator has returned completion and
inventoried-output verification for the cached-manager supplement described
above. The branch is not a signed release.**

## Source review completed; execution handoff remains separate

1. Live master and its protection/check requirements were rechecked.
2. A separate private review branch was prepared from that live baseline. The
   twelve-frontend change set and the previously proven short-temp compiler
   fix were reconciled without a wholesale workspace overlay. Newer live
   installer/proof behavior and the controlled manual revision were preserved.
   No uploads or unrelated application source were changed.
3. The reconciled tree passed 159 maintained build-gate tests, 45 focused source
   tests and 48 frontend tests, plus startup, full-platform preflight and port
   checks. Test suites overlap; these counts are not an aggregate. They are
   local source/fixture checks, not a complete hosted CI or Mac qualification.
4. The immutable commit/tree, scoped hashes/modes and twelve frontend identities
   are recorded in the updated downloadable source-review report. Required
   hosted checks and release signatures remain independently scoped.
5. The prepared staging/build command is bound to that exact candidate and
   `$HOME/GuardianPosseHub-twelve-ccbab141b6e1-review`, created exclusively.
   Its maintained delivery adapter permits only the exact commit/tree/branch
   for this destination and pins transitive plan helpers before source imports.
   The adapter is embedded separately; it is not falsely attributed to the
   published build-source commit, and it does not patch the downloaded builder.
   An
   independently reviewed branch is distinct from merging protected master;
   neither permits physical Mac execution.

Only the separately authorized private review branch and source commit were
published. No pull request, merge, release or Mac action was performed.

## Current compilation supplement: verified existing Corepack cache

The operator's read-only result reports the staged-source receipt matches the
intended pin, the historical private-manager folder is missing, and the home
Corepack cache contains pnpm 10.26.1 metadata plus a CLI. Presence is not full
tool qualification.

Use the replacement supplement:
`generated-artifacts/mac-hub/twelve-cached-pnpm-ccbab141b6e1/compilation-handoff.html`.
It does not stage or fetch source again. Its command SHA-256 is
`304c3ce2009ba7a6824cd363ca44fc5e4dd40b2b21f885200b433b7d6fdb3b81`.
The published build-source commit/tree remain unchanged.

The command explicitly selects
`$HOME/.cache/node/corepack/v1/pnpm/10.26.1/bin/pnpm.cjs`; there is no automatic
location search or fallback. Before invoking that CLI it checks the entire
1,068-file payload against an inventory derived from the archive whose SHA-256
is already pinned in the published recovery source. Changed, missing, additional,
linked, foreign-owned and group/world-writable inputs fail closed. Only the
root, regular, non-executed `.corepack` metadata marker is excluded from that
inventory; the verifier does not read or trust it.

All tool files are checked again after the build. These are point-in-time
hash checks, not signatures or protection against concurrent same-user writes.
No manager is installed, Corepack is not invoked, and the existing cache is
not intentionally modified. The published builder creates only a fresh
isolated build stage and compiler-temp sibling for this attempt; normal locked
dependency downloads remain permitted within that build procedure.

The maintained Node source/delivery gate passed 191 tests with no failures or
skips. Additional disposable workspace checks verified the real official tool
payload, direct CLI version and a real frozen offline install with suppressed
hooks. The actual delivered bundle was checked through simulated Mac execution
with real cached-file verification and mocked compilation; HTML copy/fallback
and unsupported-host refusal also passed. None of these checks is a physical
Mac build, a complete hosted CI result or native acceptance.

## Historical private-manager supplement: do not rerun

**Operator-returned refusal:** The prepared command returned
`STOPPED / EXISTING_PRIVATE_PNPM_REQUIRED` on the Mac. This lookup precedes the
builder's dependency installation and compilation. Do not rerun the combined
source-staging command: its source destination may already be occupied.
Preserve the staged checkout and all earlier builds. The refusal establishes
that the expected retained-manager path could not be used, not that pnpm is
absent from every location. A bounded read-only presence check is required
before choosing and qualifying any alternative; do not install tools, activate
Corepack, change PATH globally or move retained folders as a workaround.

The downloadable HTML supplement is
`generated-artifacts/mac-hub/twelve-compile-ccbab141b6e1/compilation-handoff.html`.
Its companion manifest records 52 selected source hashes/modes, twelve frontend
identities, the fifteen expected build targets, and separate delivery-adapter
and command hashes. The full tracked source is inspected before compilation.
The command checksum is
`ad493f9f91ea590f48d3b7544d7d5201316fa7cb58118fb0803391837399683b`.
These checksums are not signatures.

The maintained build-source gate plus delivery regressions passed 187 Node
tests with no failures or skips. Tests include occupied files/directories/links,
wrong source identity and missing helpers, source-plan completeness, guarded
target counts, environment filtering and the actual self-contained delivery
through simulated native effects. The copied HTML command was also checked
for unsupported-host refusal without source staging or Mac execution.
These are source/fixture results, not native execution or hosted CI acceptance.

The supplement includes the numbered operator procedure and configuration
evidence checklist. It reuses existing Node and inventoried private pnpm
10.26.1, permits locked dependency downloads only within the new build process,
and does not provision global tools or request any installation, application
start, schema migration, state migration, supervisor or device action.
Explicit repository build scripts run without a network sandbox. Preserve
partial source/build stages on refusal or failure; do not delete or reinterpret
them to bypass the gates.

## Proposed future compilation-only scope

After separate approval, stage the exact admitted source into a new, unoccupied,
private review location and build in a newly allocated owned stage. Reuse the
existing admitted Node 22+ and private pnpm 10.26.1 only after verifying their
actual identities and retained manager inventory. Do not install/relink global
tools, select a different Node or invoke a package-manager fallback.

Require at least 10 GiB available before staging and a safe short private
compiler temporary sibling under the approved build parent. Validate the full
UTF-8 compiler socket path; do not inherit arbitrary TMPDIR or reuse the old
stage. Frozen hook-disabled dependency installation may download dependencies.
Compiler/build-generator code still executes with ordinary user authority:
**the existing compilation procedure does not provide a network sandbox**.
A clean environment is not native containment.

Expected outputs are **twelve frontends and fifteen build targets**:
the twelve frontend outputs, API server, Nucleus SDK and governance monitor.
Type/declaration work and dependency installation are additional build steps,
not extra application targets. Any failed target or missing output is a failed
full build, even if other targets finish successfully.

Keep build receipts, logs, exact source/output inventories and failure records
in the new private stage. Compare source after compilation, allowing only the
already reviewed exact generated-input exceptions. Record signing, native
field binaries, installation, runtime configuration, schema execution,
application start, device actions and production acceptance separately; they
must not be promoted from a compilation result.

## Protected state and explicit exclusions

Preserve the working Mac installation, retained successful build and private
temporary sibling, original review checkout, accounts, credentials, database,
Nucleus/model custody, Pi identities, supervisors and listeners.

Do not run the installer or shared startup script, start an API/frontend/browser
or PostgreSQL, migrate schema/state, enroll devices, copy credentials, modify
launchd/nginx/firewall configuration, replace an existing directory, delete old
evidence, enable the acceptance lane or cut over services.

All twelve source outputs and their future serving configuration are in scope.
Serving them is **not** part of the compilation-only build. Authentication and
owner boundaries stay unchanged; the BFS deck remains a reference frontend,
not an invented authenticated workflow.

## Review completion

The updated downloadable review records the published source identity, scoped
candidate hashes, expected targets and remaining acceptance limits. Hashes are
checksums, not signatures. It is not a signed release or a runnable Mac package.

Only after source admission can a final handoff name the verified download
commit and exact fresh destination and include a complete compilation command.
Successful compilation would still mean **COMPILED, NOT ACCEPTED**, not
installation readiness, native enforcement or twelve working authenticated
Mac applications.
