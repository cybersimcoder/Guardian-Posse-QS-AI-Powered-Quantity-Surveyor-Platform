---
name: Mac Hub terminal diagnostics
description: Copy-paste diagnostics must tolerate interactive zsh and preserve its special command-search variables.
---

When a Mac prompt needs a commit hash or filesystem path, state that it requires
the actual value, not a yes/no confirmation. For a recovery handoff, prefer
inserting the independently verified approved source pin directly.

**Why:** The operator entered `yes` at both the approved-commit and existing-root
prompts, then attempted migration after source staging had correctly refused.

**How to apply:** Keep source staging separate from installation and migration.
Require successful source-pin verification before offering the next runnable
step, and never infer a runtime root from a proposed fresh checkout.

Do not use `path` as a shell-loop variable in Mac terminal instructions.
Use a neutral name such as `probe_url`, omit standalone comment lines, and
use absolute system-command paths for recovery diagnostics.

**Why:** The operator's interactive zsh treats `path` as the array tied to
`PATH`; a health-check loop using it made subsequent `curl` lookups fail.
The same shell rejected pasted `#` comments as commands.

**How to apply:** Keep Mac diagnostic snippets compatible with interactive
zsh rather than assuming Bash. After accidental search-path mutation, use
`/usr/bin/curl` directly and recommend a fresh terminal tab for the normal
login environment, rather than overwriting a customized PATH.

Do not identify a tsx-hosted API by the first JavaScript argument in `ps`.
Distinguish preload/loader modules from the application source, and inspect a
bounded parent chain when the listening PID has no matching launchd label.

**Why:** The first script argument can be tsx's preflight module in
`node_modules`, not the API entrypoint. A launchd-managed wrapper can also
supervise the listener indirectly.

**How to apply:** Report only candidate application script paths and supervisor
metadata, never full arguments or environment values. Do not restart a guessed
label or replace a bundle merely because a loader path was observed.

## Source-directory permission blockers

Do not weaken source-path ownership, link, or write-permission checks to make a
native repair proceed. Inspect every parent component before proposing changes.

**Why:** Native inspection found a private source file beneath group/world-writable
directories. Restrictive file permissions alone do not prevent replacement through
a writable parent; the source-path guard was correctly blocking the repair.
The operator confirmed that directory-only hardening let the strict read-only
compatibility check proceed without changing the private source-file mode.

**How to apply:** Return metadata only, then obtain approval for the exact affected
directories. Remove only the approved group/world write bits, without recursive
chmod, ownership changes, file-mode normalization, source edits or service restarts.
Repeat the read-only compatibility check afterward; permission repair is not
source-patch or activation approval.

## Installed-version logging differences

Establish the installed launcher's logging behavior before proposing a component
log. Do not assume current-source logging features exist in an older installation.

**Why:** The retained installation baseline launched the API as direct background
children, while newer source used a per-component logging wrapper. A reader built
only against newer source sent the operator through a nonexistent logging path.
Unlinked supervisor logs do not imply an accessible component log exists.

**How to apply:** Inspect the recorded baseline first, then distinguish it from
local installed changes. Recognize direct-child stdout/stderr inheritance without
claiming complete runtime routing. Stop log-path guesses when no accessible
destination is established; a new execution attempt needs separate approval.

An API-only diagnostic start is real application execution, not an extension of
read-only log inspection. Stopping its process group does not roll back database
initialization, writes, network calls, or detached background effects.

**Why:** Recovering inaccessible historical startup output can require a fresh
execution, and normal startup may have persistent effects even when it fails.
Approval for one bounded attempt is not approval for repeated launches.

**How to apply:** Explain normal startup effects before requesting execution
approval. Consume one-attempt authority before spawning; do not silently retry
after a failed spawn or diagnostic timeout. Verify only the group actually
created, retain unknown cleanup states, and never substitute a full Hub restart.

## Open logs with missing filenames

When lsof reports an open log but reading its pathname returns ENOENT, check
the descriptor's link count before repeating reads through alternate path names.
Treat an unlinked-open file as a hypothesis until link-count evidence confirms it.

**Why:** The Mac supervisor retained log descriptors while reads through both
the configured `/tmp` name and lsof's `/private/tmp` name failed. A subsequent
link-count check confirmed both files had zero links. An open descriptor does
not establish that its displayed pathname remains accessible.

**How to apply:** Use a bounded read-only lsof link-count check. Do not recreate
the log, redirect descriptors, attach a debugger or restart the service merely
to obtain logs; those changes require separately scoped approval.
Preserve an allowlisted OS error category when withholding private exception
text. A generic failure cannot distinguish a missing pathname from denied
access and does not justify changing permissions.
Once missing paths and zero-link regular descriptors are confirmed for a
stable Hub PID, stop pathname retries. This establishes lost log accessibility,
not the cause of an API outage or database damage. Closing the last descriptor
can discard the remaining unlinked log contents; include that consequence in
any later restart approval.

## Native command delivery integrity

Mac source-staging handoffs must not depend exclusively on an HTML copy control
to expose the runnable command.
**Why:** The operator received a handoff but reported having no command to run.
**How to apply:** When requested, provide the exact tested readable command in
chat, with its archive prerequisite and scope. Keep binary payloads in the
verified download rather than manually transcribing compressed data.

Do not assume an archive download works in the operator's viewing context just
because it passed in a headless browser.
**Why:** The operator could not use the embedded archive download after a
successful Chromium check. The exact browser failure mechanism was not established.
**How to apply:** Include a local, readable recovery command that treats the
downloaded handoff HTML as data, verifies the externally pinned archive hash and
refuses to overwrite a different existing file. Recovery must not execute HTML
scripts or start staging/application effects.

Local-file recovery is not a transfer mechanism when the operator never
received the handoff HTML. Provide a directly tested network transfer instead.
**Why:** A file chooser repeated the missing-file dependency rather than solving
it. Also, a preview `/@fs/` request for a `.tar.gz` returned HTTP 200 with the
decompressed tar bytes, whereas the same bytes served with a `.bin` suffix
arrived intact as `application/octet-stream`.
**How to apply:** Verify the full actual HTTPS response checksum, not just its
status. For a temporary development transfer, preserve the compressed bytes
under a neutral binary suffix and save them locally with the intended archive
name. Do not change the approved checksum to accommodate transformed bytes.
The operator confirmed that the direct, checksum-pinned transfer and subsequent
checksum-pinned source-only staging succeeded on the physical Mac. The staging
result reported no application imports, worker execution or credential reads.
This supports the delivery method's Mac compatibility, not native timing,
bridge enrollment or production qualification.

Do not manually transcribe long compressed or base64 command payloads into chat.
Prefer readable commands or an exact-byte delivery path, and include fixed,
sanitized failure-stage labels without returning raw exceptions.

**Why:** A tested private-schema reviewer was corrupted during chat transcription;
decompression correctly refused it, but its generic stop concealed the delivery
defect and could have been mistaken for archive damage.

**How to apply:** Validate the exact delivered command, not just its source
generator. Treat payload decoding/checksum failure as a delivery problem, never
as permission to modify backups, relax schema checks or retry restoration.

When a gate combines several predicates, return the fixed component role and the
individual failed predicates, not only a generic location/metadata error.

**Why:** A combined executable guard could mean an unrecognized scoped toolchain,
unsafe ownership, writable mode, or missing execute bits. Treating those as the
same fault sent the operator into another diagnostic round without evidence for
the appropriate remedy.

**How to apply:** Keep predicates unchanged while inspecting metadata, withhold
credentials and arbitrary paths, and consult the toolchain-selection constraints.
A non-Homebrew installation is not, by itself, a broken runtime.

Before proposing a permission repair, collect bounded metadata for the remaining
known launch inputs and their parent directories together, without opening file
contents or executing selected tools.

**Why:** Sequential stop-on-first-error launches exposed separate directory,
executable-location and package-file permission gates without reaching the API.
One complete metadata review reduces repeated operator runs and avoids pressure
to broaden a repair to recursive permission changes.

**How to apply:** Keep diagnosis read-only and repair approval itemized. Approval
to harden directories does not extend to file modes; do not consume the API
attempt merely to discover another metadata gate.

For Mac approval handoffs, supply one self-contained, readable command collecting
the currently knowable prerequisites together rather than issuing a sequence of
partial diagnostic commands.

**Why:** The operator explicitly requested one Mac command providing all required
approval information after separate SDK, source and directory checks.

**How to apply:** Consolidate scoped observations and outstanding references in
one packet. External signer approvals, owner/project authority and custody
references remain explicitly unknown unless separately supplied. Do not read
credentials or treat a complete-looking packet as permission to execute.

For direct Node execution of a package-manager CLI, distinguish the declared
package symlink from the resolved executable and its protected parent chain.

**Why:** A normal pnpm directory link was reported as blocking even though the
runner correctly checked the canonical in-Hub CLI path. That label could prompt
an unnecessary destructive dependency repair.

**How to apply:** Keep resolved-path confinement and metadata revalidation;
make the metadata review mirror the runner's checks. Never replace or chmod a
normal package link solely because it is a symlink.

An execution diagnostic must preserve bounded, owner-only local output before
discarding its in-memory buffers, including when no error signature matches.

**Why:** A native API exited unsuccessfully with substantial, fully captured
stderr, but category-only output concealed the cause and the discarded text
could not be recovered. An empty recognized-error list is not an error-free run.

**How to apply:** Obtain approval for local retention, protect the log directory
and files, cap captured bytes, and keep raw logs off chat/cloud by default.
Preserve unfamiliar errors for authorized local review. A consumed startup
attempt still requires new execution approval; logging changes do not reset it.
Once capture is verified, inspect the retained output locally before requesting
another execution. An unfamiliar error is a log-review problem, not authority
to repeat the startup or upload private raw logs.

Check PostgreSQL username fallback semantics before changing database credentials
in response to a failure from a deliberately isolated diagnostic environment.

**Why:** The reviewed Node pg driver uses URL/config user, then PGUSER, then its
USER-based default. LOGNAME alone does not supply that default. The earlier
read-only native database probe explicitly used the OS account when the URL
omitted a username; that probe can succeed while an isolated Node environment
has no username. Native presence-only review confirmed this omission with an
available OS account. It does not attest the normal Hub's live environment or
prove the final exit cause.

**How to apply:** Inspect presence and precedence without printing values or
connecting. Preserve explicit database identities, never borrow cloud secrets
or the entire interactive environment, and obtain approval before another
startup. Do not repair roles/passwords merely to compensate for a probe's
missing OS identity.
Any OS-user fallback must be explicitly opted into for the diagnostic child,
derived from the current UID-verified OS account, and separately reported.
Preserve explicit URL/query, PGUSER and USER identities; do not persist this
diagnostic correction into the installed service without separate authority.

Native evidence supports the OS fallback for the diagnostic child only; it
advanced beyond the missing-username error to missing-relation errors.
That is not evidence of an empty database, lost records, a correct search path,
or compatibility between installed source and retained schema. Establish the
intended target and relation visibility read-only before proposing any DDL,
schema synchronization, reset, or restoration.

For native handoffs after opening `less`, explicitly require exiting with `q`
and seeing the normal shell prompt before pasting another command. Distinguish
the Replit-generated command text from the JSON produced by executing it on Mac.

**Why:** Repeated API crash excerpts were eventually confirmed to come from the
still-open saved-log viewer, not new database probes. Repeating diagnostic
instructions without checking the terminal state did not resolve the confusion.

**How to apply:** Give window-labeled steps, do not count displayed command text
as execution evidence, and do not request more startup attempts for a viewer or
handoff problem.
If a Replit-only command generator is run on the Mac and reports its module
missing, supply the complete self-contained Mac command directly. Do not
diagnose that handoff error as Hub damage, change directories speculatively,
or copy new diagnostic modules into the protected installation.

When the workspace reports that file uploads are unavailable, switch to pasted
text rather than repeating Finder, extension-conversion or upload-picker steps.

**Why:** A native code-review patch was successfully created, but attachment
delivery was unavailable. A path or export-success message did not transfer the
patch bytes, and changing its extension could not resolve that limitation.

**How to apply:** Keep the private original intact, ask for credential-reviewed
text via the Mac clipboard, and split large content into bounded parts if needed.
Treat partial or redacted text as review material, not exact native-source proof.

## Host-key diagnostic failures are not absence

Do not use a failed prerequisite command to conclude that a host-key file is
missing. Avoid assuming GNU executable locations on macOS.

**Why:** A pasted check invoked the nonexistent `/usr/bin/test` on the Mac and
then incorrectly printed that all private host keys were absent. The check
never established their existence or absence.

**How to apply:** Prefer the actual read-only operation and report its failure
as unavailable, retaining the original error. Public host-key fingerprints can
be derived by OpenSSH from existing private keys without copying or displaying
private material. Never generate replacement host keys on the strength of a
failed existence check. A launchd listener on port 22 proves a listening socket,
not a completed SSH handshake or verified host identity.

A successful server-config command with no extracted host-key paths is still
UNKNOWN, not evidence of a custom path or permission to create defaults.
Sandbox fixtures must cover empty responses; qualify the native version and
actual output shape before interpreting the result.

New native OpenSSH releases can change option capitalization and add standard
host-key algorithms. Match the actual reported configuration precisely, and
keep recognition of an existing/default path separate from authorization to
generate that algorithm's key. A passing synthetic dump is not native acceptance.

Distinguish a database query editor from Mac Terminal before delivering SQL.
Never present bare SQL as a runnable Terminal handoff. A Terminal version needs
a shell-wrapped database client and an independently established connection;
do not invent database names or obtain credentials to make the wrapper work.

**Why:** SQL pasted into interactive zsh was interpreted as shell commands and
globs; the SQL alias keyword also invoked a native assembler/compiler command.
Those errors were not database query results.

**How to apply:** Ask whether an already-connected local query window exists.
If it does not, keep local receiver readback NOT_VERIFIED and establish a safe
connection method separately. Under a no-credential-read scope, do not silently
fall back to environment files, password files or service profiles.
If returned output still contains zsh errors after the operator selected a
query window, trust the output over that selection. Do not resend SQL; switch
to a Terminal-safe, metadata-only client check and require confirmed connection
details before attempting a database query.

Use a one-phase command extract for the current Mac operation; do not rely on
the operator finding the right command in a multi-phase procedure. Keep the full
canonical manual, but omit completed repair commands from the next read-only
handoff, use a distinct filename, and show its command marker and output schema.

**Why:** Native handoff output showed the completed repair command being rerun
instead of the requested read-only preflight even after marker instructions.
A harmless no-change result from the wrong phase is not new preflight evidence.

**How to apply:** Share only the current phase's focused file with one copy
button; test that its copied command matches the maintained helper and contains
no competing phase's command. Explain mismatched results without treating them
as acceptance or asking for a restart.
