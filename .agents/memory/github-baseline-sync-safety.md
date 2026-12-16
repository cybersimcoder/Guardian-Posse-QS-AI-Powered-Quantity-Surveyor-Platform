---
name: GitHub baseline sync safety
description: How to avoid misreading Git divergence and overwriting a private remote from stale local tracking data.
---

Combined GitHub release creation and asset upload can fail after creating the
draft. Inspect the retained draft and its assets before retrying any creation,
and do not claim that a rejected attachment was delivered.

**Why:** An asset upload returned HTTP 400 after the draft already existed with
no assets. Repeating release creation would misinterpret a partial mutation.

**How to apply:** Recover by release ID, keep it unpublished, correct its notes,
and preserve the intended tag and target explicitly when updating metadata.

The GitHub CLI run-level jobs lookup can return 404 while individual check/job
metadata and job logs remain accessible through the same authorized channel.

**Why:** Required promotion checks were readable through commit check runs and
individual job endpoints even when the run-level log command failed.

**How to apply:** Use the check's job ID to inspect its steps and bounded failure
context. If logs require escape-sequence opt-in, strip terminal escapes before
inspection. Do not infer revoked repository authorization from this mismatch.

An isolated Git checkout can still inherit an LFS storage path inside the
protected workspace Git directory. Constrain LFS storage to the isolated
repository before checkout; skipping smudge is appropriate only for unchanged
remote LFS pointers that are not being qualified as delivered file bytes.

**Why:** A scratch worktree checkout tried to populate the main workspace's
LFS store, hit Git protection, and left an initializing worktree and index lock.

**How to apply:** Configure only the scratch repository, preserve the protected
workspace, and verify no checkout process remains before removing a stale
scratch-specific lock. Never bypass workspace Git protection or treat an LFS
pointer as the original attachment.

Inherited LFS filters can still execute during a scratch checkout despite a
skip-smudge request. For source-only review, disable those filters explicitly
in the scratch repository and keep its LFS storage isolated. This preserves
pointer bytes only and does not qualify the original media.

A successful Git push can precede the pull-request API's new head readback.
Confirm the expected ref and tree with bounded read-only retries before declaring
publication failed. Never re-push or force an update merely because one API read
still returns the previous head.

**Why:** A normal review-branch update succeeded while its immediate pull-request
readback still showed the old head; a subsequent read confirmed the published
commit without another write.

**How to apply:** Retain the expected publication ID, inspect the live branch and
commit metadata, and stop for review if they do not converge within the bound.

Resolve a source commit's canonical tree through commit metadata before binding
operator build commands. Keep the commit ID and tree ID distinct and check both.

**Why:** In this environment, a GitHub tree request addressed with a commit ID
returned that input ID in its `sha` field despite returning the expected entries.
Using it as the tree binding produced a syntactically valid but unusable handoff.

**How to apply:** Obtain the commit's declared tree ID, request that tree directly,
verify its returned ID, and compare the operator manifest with the publication
receipt. Successful parsing and matching selected file hashes are insufficient.

Source-review assembly must not bypass workspace Git protection merely to fetch
a parent or refresh an index.

**Why:** A Mac source handoff hit protected workspace metadata writes during
both a fetch and a whitespace check. An isolated Git object database and index
completed the same source assembly without modifying the protected repository.

**How to apply:** Assemble review commits in an ignored isolated directory,
using existing objects read-only when needed. Verify the live remote parent
independently and keep the default branch unchanged.

An isolated object store can contain a complete pinned source tree while lacking
some ancestral commit objects. Tree completeness does not prove cloneable history.

**Why:** Snapshot checkout and byte verification succeeded, but ordinary clone/fetch
traversal failed on an unavailable older ancestor.

**How to apply:** Preserve the protected workspace metadata, use read-only object
references and explicitly bounded scratch history for snapshot validation, and
independently verify live remote ancestry before promotion. Never claim that a
verified source snapshot also proves complete historical object availability.

Managed workspace-history recovery and canonical GitHub access are separate
channels. A working authenticated GitHub fetch does not establish that managed
recovery can resolve its backup remote.

**Why:** Content reconciliation encountered an unreadable workspace blob despite
readable commit ancestry; the supported recovery callback returned
`UNKNOWN_REMOTE` while canonical GitHub reads worked.

**How to apply:** Follow the current git-history-repair skill, retain diagnostic
identities outside memory, and stop content reconciliation if its supported
recovery fails. Do not repeat recovery or use older transport-workaround guidance
as authorization for manual object repair or omission of the unreadable file.

A feature handoff does not automatically authorize transfer of a much broader
workspace snapshot containing unrelated products or attached assets.

**Why:** The installed Mac lacked the complete Network/Nucleus feature, while
the available full source snapshot also contained unrelated changes. A helper-only
copy was incomplete, but silently exporting the entire snapshot widened scope.

**How to apply:** Compare the source delta before transfer. Use a focused,
dependency-complete candidate or obtain explicit approval for a complete private
review snapshot. Source-review approval is not installation or cutover approval.
Before promoting a broad review snapshot to the default branch, clarify whether
the requested "changes" mean the focused feature or the complete snapshot.
Private source-transfer consent alone does not establish default-branch scope
or whole-workspace validation.

A working GitHub OAuth connection with `repo` scope can still lack permission
to change Actions workflows. A tree write containing a changed workflow may
return a misleading HTTP 404 while ordinary source writes succeed.

**Why:** Repository administrator/push permissions did not supply the separate
OAuth `workflow` scope during a private Mac source transfer.

**How to apply:** Diagnose a failing write with a bounded ordinary-source
comparison and returned scopes before treating it as an inaccessible repo.
Do not bypass or silently alter automation. For source-only delivery, preserve
the existing workflow and disclose an exact review-only copy outside the
automation directory, or obtain the required separate permission.

Configured connector scopes and a healthy connection are not proof of the
token's effective grant. Compare them with the provider's response scopes.

**Why:** Reauthorization context listed `workflow` as configured while GitHub
response headers omitted it; ordinary source writes succeeded and workflow
tree creation returned a JSON 404. Reauthorization added `workflow` to the
effective response scopes and the formerly rejected tree write then succeeded.

**How to apply:** Use the existing OAuth reauthorization flow for the missing
grant rather than requesting a raw token, replacing working credentials, or
claiming review-only workflow text is enabled CI.

Pair private-repository operator instructions with an owner-delivered standalone
copy; connected GitHub access does not establish browser-session access.

**Why:** A private guide returned 404 in the operator's browser while the
authorized API confirmed the exact branch and guide bytes.

**How to apply:** Verify the immutable file before diagnosing a missing artifact.
Deliver the same instructions directly with the verified pin filled in, while
keeping source cloning authenticated and never making the repository public.

GitHub source-transfer failures must distinguish JSON authorization errors
from non-JSON gateway rejections. Raw source/script bodies can fail at the
gateway even when the same authorized Git data operation accepts encoded bytes.

**Why:** Inline source-tree requests encountered HTML responses and a worker
disconnect; bounded byte-encoded blob writes and hash-only tree updates
completed with independently matching source hashes.

**How to apply:** Use supported byte-preserving transport, retain bounded
progress outside an execution session, and verify side effects before retrying.
Publish a new branch only after the complete file/mode inventory matches; do
not treat encoding or source hashes as new authority or release signatures.

When synchronizing this large workspace to GitHub, parse the two numbers from `git rev-list --left-right --count local...remote` separately; compact tool output can visually collapse a tab and turn `95	0` into a misleading `950`. The local remote-tracking ref may be stale, so a fast-forward claim requires checking the live remote tip before pushing. Never use force push to resolve uncertainty.

**Why:** A prior read mistook ahead-only history for divergence because the displayed counts had no visible separator. The private GitHub endpoint can also refuse anonymous smart-HTTP access even while the local tracking ref is available.

**How to apply:** Compare a verified live remote SHA against the local commit ancestry, then push only if it is a fast-forward. Use an authorized connection, not a raw credential pasted into commands or a guessed URL. Preserve the remote if authentication or live verification is unavailable.

The user confirmed the fast-forward GitHub sync followed by a normal Mac fetch/pull worked. Continue to prefer this non-destructive route for baseline updates.

Repair branches must have an explicit promotion path to the repository's live
default branch; branch creation alone is not delivery for production.

**Why:** The user explicitly asked to ensure repair branches reach main or master
for production rather than remain isolated review snapshots.

**How to apply:** Verify each repository's actual default branch, open a focused
pull request, and report branch, review, merge and published-source acceptance as
separate states. Do not bulk-merge older experiments or bypass review/validation.

Treat Git transport and GitHub API authentication as separate capabilities.
An active provider connection does not prove that the shell's existing Git
credential helper works; do not request OAuth reconnection solely from that
failure when authorized API operations still succeed.

An active Git-provider connection may not be exposed by the generic integration
data helpers. An empty helper result does not prove its authorization is revoked.

**Why:** The provider reported an active Git/CLI connection while generic
connection lookup returned no usable client; the approved provider CLI channel
still verified the live private repository and branch.

**How to apply:** Follow the provider-specific connection instructions, use only
approved secure credential consumption, and never print or persist credentials.
Check the live branch and preserve divergent commits through a reviewed merge;
never infer fast-forward safety from an old tracking reference.

**Why:** The provider connection reported active while default Git
authentication failed, but the existing authorized GitHub API client could
verify the repository, protections and live refs.

**How to apply:** Verify the live repository through the working authorized
channel. Keep any credential-helper selection process-scoped; do not expose
credentials, change global Git configuration, or confuse API permission with
permission to bypass protected-branch checks.

The verified private repository requires pull-request merges into master with required status checks; auto-merge was disabled when inspected on 2026-10-12.

**Why:** Repository push permission did not authorize a direct master update, and enabling automatic merge was rejected by repository policy.

**How to apply:** Use a scoped review branch and the normal checked merge path. Do not bypass protection or enable repository features without authorization; verify current policy before promising automatic master synchronization.

When the workspace has a large ahead-only gap but the physical Mac is known to have older source, publish to a private review branch instead of advancing the default branch or prescribing an immediate Mac pull. The branch is a transfer channel, not installation evidence. **Why:** An ahead-only Git history can still contain many unrelated product changes, and the Mac may have uncommitted work or a different local ancestor. **How to apply:** Verify the live remote tip, leave its default branch unchanged, then inspect the Mac's status and ancestry before selecting a merge or narrower integration.

When normal Git transport authentication fails but a GitHub connection is authorized, the Git Data API can reconstruct missing objects and fast-forward a ref without handling a token. Confirm the uploaded blobs, tree, and commit match the local Git object IDs before updating the branch with `force: false`, then read the ref back. **Why:** A successfully authorized API connection need not grant the local shell Git transport access, and an API-created commit with different metadata would fork the local history. **How to apply:** Use this only when the missing history already exists on the remote except for a small, verifiable tail; never force-update or infer that a remote push makes a dirty physical checkout safe to pull.

Explicit approval to synchronize the default branch is source-transfer approval,
not authorization to update the running physical Hub. With divergent histories,
a complete source-snapshot candidate must preserve remote ancestry and pass
normal branch protection; verify the full resulting Git tree and read the
branch back. If protection blocks it, leave the candidate on a private review
branch and report that master remains behind.

**Why:** Matching source bytes can have different commit IDs; silently calling
that shared history or native installation would mislead a future Mac update.

**How to apply:** Keep the local history intact, disclose snapshot versus
history synchronization, never force an update or override branch rules, and
clone into a separate directory until target-state review is accepted.

The managed GitHub OAuth scope set can permit ordinary Git Data writes while
rejecting a tree containing CI workflow changes with HTTP 404. Do not assume
repository read/write access includes workflow-file updates.

**Why:** An isolated workflow-only tree write failed while an ordinary source
tree and a large text tree succeeded; the declared reauthorization scopes did
not include workflow permission.

**How to apply:** Diagnose the failed path before proposing reconnection. When
an existing workspace Git credential is authorized, Git may consume it through
a private askpass subprocess with credential helpers disabled; never display
its output, persist its value, or put it into a remote URL. If that transport
also fails, report the missing publication capability rather than omitting CI
files and claiming full source parity.

An absent `origin` in the agent checkout is not an authentication failure.
Verify Git transport against the live, confirmed repository URL in an isolated
checkout. A working environment credential can support workflow publication
even when the managed connection rejects workflow-tree writes; consume it only
through Git's private credential channel, without printing or persisting it.

**Why:** Repository configuration, managed-connection permissions, and Git
transport authorization are independent; treating them as one failure can
unnecessarily block a safe, ordinary push.

**How to apply:** Keep the main checkout and default branch intact while
testing transport, use no force push, and independently read the published
commit/tree back through the authorized connection.

For a physical Hub with tracked Mac-local edits in the incoming file set, do not interpret a conflict-free text merge as proof of a safe runtime release. **Why:** Git refuses a normal fast-forward over dirty tracked files, and a receipt matching the resulting commit does not bind the reapplied, still-uncommitted local source. **How to apply:** Keep a Mac-local, path-scoped recovery copy while advancing the verified branch; verify reapplied bytes against a local three-way merge and validate before restarting. Retain recovery until runtime checks finish; never upload it or describe the commit-matching receipt as attesting the local edits.

Persist large recursive Git tree responses to a temporary file and return only a compact summary from the execution notebook. Do not retain raw trees or large historical reports in notebook variables.

**Why:** The notebook has a 32 MiB state limit; crossing it resets state and cancels pending helper jobs. A successful GitHub read can therefore interrupt unrelated implementation work merely through retained payload size.

**How to apply:** Download and filter/store the response in the same impure block, log counts/hashes only, and keep blob contents scoped to each upload rather than notebook globals.

Verify that the required command files exist at the exact source pin before printing clone-and-run instructions. A verified default-branch ref is not proof that it includes an earlier private review branch.

**Why:** A live default branch with a newer timestamp lacked the diagnostic script present in the independently verified review branch. Selecting the newer ref would have produced a genuine but unusable checkout for the documented steps.

**How to apply:** Read the required files through the authorized GitHub connection at the immutable commit. Distinguish the observed default tip, the runnable review source, and untransferred workspace changes. Never label an older runnable diagnostic pin as containing newly tested fixes.

Validate a curated source export with all workspace-package links resolving inside its isolated source tree. Reusing installed third-party dependencies is acceptable; resolving project packages back into the live workspace is not.

**Why:** Live-workspace package links can supply omitted helpers or newer generated types and falsely make a narrow export appear complete. A dirty workspace passing checks does not establish that a curated private branch passes them.

**How to apply:** Curate mixed shared-file changes before validation, regenerate clients from the curated API specification, and bind the final file-byte manifest to the source actually tested. Independently reconstruct the full Git tree and verify the published branch's selected blobs/modes. Exclude uploads, credentials, metadata, and unrelated changes rather than treating private-branch approval as permission to copy everything.

In a pristine export, building TypeScript references alone may not prepare
workspace packages whose runtime exports point to compiled output. Build those
packages from the isolated source before interpreting consumer typecheck errors.

**Why:** Missing declarations and runtime-export builds can produce a large
consumer failure even when the source is complete; existing workspace outputs
would silently hide this prerequisite.

**How to apply:** Separate missing-build-output failures from actual source
diagnostics, prepare the consumer's complete local dependency closure, and
never substitute compiled outputs from the live workspace.

Pace GitHub connection requests during source hydration and blob publication;
do not assume small parallel batches are under the provider's burst limit.

**Why:** A six-worker hydration burst received a per-repl `11/10 RPS` rejection
despite successfully authorized credentials. This was throttling, not a reason
to reconnect or handle credentials directly.

**How to apply:** Use paced requests and bounded backoff only for explicit
throttling. Preserve exact Git symlink bytes/modes while hydrating source, and
reject symlinks whose targets escape the isolated checkout.

Package-bound regression suites may require qualified compiled release assets
even when the requested fix affects only source typing.

**Why:** A source-only isolated review passed API typecheck/build and focused
regressions but a package-bound suite could not collect without exact delivered
assets. Pointing its canonical root at the live workspace would hide that limit.

**How to apply:** Preserve approved-root and exact-byte checks. Report the suite
as blocked before collection, not skipped/pass, until matching release assets
are independently available. Source integrity is still not installation readiness.

Cold source CI must explicitly build the workspace-package entry points its
consumer tests import. A frozen install with hooks disabled and successful shared
declarations do not prove all package `dist` exports exist.

**Why:** Offline authentication tests passed in the long-lived workspace but
failed suite collection in a clean GitHub checkout because the Nucleus SDK's
compiled entry was absent. Some tests passed before the collection failure;
that partial count was not a passing authentication suite.

**How to apply:** Build the dependency closure before consumer tests, retain
disabled installation hooks, and never solve this by exporting cached compiled
outputs from the working installation.

For private repository creation, prefer the minimum documented SDK payload
(`name`, `private`, `auto_init`) before adding optional repository settings.

**Why:** Creation with optional feature/settings fields returned opaque HTTP 500
through both proxy and SDK paths while existing-repository reads worked. The
minimal typed SDK request then succeeded. The specific rejected field was not
established; this is not evidence that credentials expired or that repository
creation is unsupported.

**How to apply:** Verify the authenticated owner and target visibility before
any retry, keep the new repository private, and independently confirm successful
creation. Never turn an ambiguous write failure into a credential request or
claim that a private 404 proves the repository does not exist.

Large flat Git tree writes can fail at the connector gateway even after every
blob has been accepted. Keep a verified base tree and bounded file/mode/deletion
deltas available; independently reconstruct the complete expected tree.

**Why:** A full hash-only tree request returned a gateway 502, while the smaller
base-tree delta produced the independently matching complete tree.

**How to apply:** Check whether the expected tree already exists before retrying,
apply bounded deltas when necessary, and compare full recursive readback—not
just the changed files—before creating the new branch reference.

Source-asset discovery must distinguish runtime imports from synthetic fixture
paths. Preserve safe internal Git symlink bytes/modes rather than replacing them
with compiled output.

**Why:** A fixture's imaginary customer image falsely appeared to be a missing
application asset, and the real internal asset alias was a Git symlink.

**How to apply:** Discover required assets from actual application/build code,
exclude test fixtures from that discovery, and reject symlinks escaping the
candidate root. A preserved alias does not prove its build output exists.

A cold source checkout and a complete native release are different verification
units. Do not import old component media or weaken a delivered-artifact gate just
to make source CI green.

**Why:** Source exports intentionally omit compiled installers and historical
receipts, but the full Hub release inventory requires independently supplied
component archives. Successful compilation cannot establish their custody,
signatures, architecture or relationship to the newly selected source.

**How to apply:** Qualify downloaded source and its newly built outputs as an
explicitly non-installer candidate. Keep complete media inventory, independent
signing, target-specific offline dependencies, recovery and hardware workflow
acceptance mandatory before installation or release promotion. Report each
unavailable stage rather than treating source-build CI as end-to-end readiness.

Cold CI resource budgets must be qualified independently of the long-lived
workspace, and extra compiler heap must be scoped to the serialized build rather
than every parallel worker.

**Why:** GitHub's runner selected an approximately 2 GiB Node heap and exhausted
it while bundling the Hub, despite successful tests, typechecks and isolated
local compilation. A larger local machine silently hid that limit.

**How to apply:** Diagnose the actual failure log first, configure a bounded
step-local build heap within runner capacity, and rerun the full pipeline.
Do not waive tests, source inventory, release-media checks or hardware gates to
address a resource failure.

Local source qualification must execute the exact maintained CI command list,
not only broad suites with similar names.

**Why:** A large installer source regression run passed while the required CI
job invoked an additional fixture that omitted a newly required shared helper.
Byte-complete source and successful compilation did not establish command parity.

**How to apply:** Include every source-CI step in isolated validation, preserve
the fixture's transitive helpers and all preflight observations, and keep blocked
native delivery stages separate. Fix stale fixtures rather than weakening the
real installer's refusal or branch protection.

Provision and check real PDF/OCR executables and language data in clean CI before
running extraction tests. **Why:** The long-lived workspace had Poppler/OCR tools,
but the cold GitHub runner lacked them and failed real extraction while thousands
of other API assertions passed. **How to apply:** Keep real OCR tests enabled;
check command availability and the required language instead of mocking success
or turning missing tools into skips. CI provisioning is not native deployment.

Sparse or filtered review clones require byte verification, not just file-existence
checks. Stage only the explicitly approved source paths and compare the entire
resulting Git tree against the baseline plus declared deltas.

**Why:** In this environment, a no-checkout clone with sparse patterns left an
unpopulated index. Lazy restores fetched individual blobs slowly, and a timed-out
restore left an empty file. The complete staged-tree comparison caught the
unintended change before publication.

**How to apply:** For unchanged baseline source, reuse workspace bytes only after
their Git blob digest and intended mode match the live remote tree. Retrieve
GitHub-only source separately and verify its blob digest. Preserve all unselected
legacy entries; do not stage absent sparse paths as deletions. A checksum inventory
generated from a damaged checkout can be internally consistent, so independently
compare its source files and final Git tree to the trusted baseline.

Before any nested-checkout Git mutation, verify that its reported top-level is
the exact intended checkout. Directory existence alone is not sufficient.

**Why:** After a workspace restart, nested repository metadata disappeared and
Git silently searched upward into the main workspace repository. Temporary test
logs and source inventories also did not survive the restart.

**How to apply:** Refuse to mutate when the Git root differs. Recover candidate
state from the live remote and prefer durable CI results over interrupted local
runs; an interrupted run is never a pass.

Cold regression qualification must use explicit synthetic identity/encryption
fixtures and build every consumer's compiled entry point. Do not rely on bound
development credentials or leftover build outputs.

**Why:** Local focused tests masked missing session configuration and native
controller exports in clean CI. Encryption fixtures must have the actual required
byte length; a plausible-looking hexadecimal string is not sufficient.

**How to apply:** Qualify under an environment without development secrets.
Keep fake credentials job-local and do not introduce a global audit signing key.
Native delivered-file acceptance stays a separate, blocked suite when packages
are absent; neither skipped tests nor source checks establish delivery readiness.

Hosted-token UI fixtures must select hosted authentication explicitly; native
Hub fixtures must select local identity and use the local token namespace.

**Why:** Bound development Clerk configuration made bearer assertions pass
locally, while credential-free CI correctly refused an unconfigured hosted
identity. Mocking a user alone did not configure the transport's identity mode.

**How to apply:** Make each fixture's identity mode explicit. Preserve the real
fail-closed unconfigured mode and the separation of local and hosted tokens.
Likewise, isolated command fixtures must provision the signing-key store their
result gate consults, even when no enrolled nodes exist; a missing store is not
an empty store and must never become an authentication fallback.

Vitest JSON `success: true` and zero failed assertions do not prove the command
passed. Require a zero shell exit and inspect unhandled errors as well.

**Why:** JSON-only output reported every assertion passed while unhandled
relative-URL fetches and asynchronous bootstrap failures still produced exit 1.
The JSON report did not expose those errors in its per-test failure messages.

**How to apply:** Use the default reporter alongside retained JSON for CI and
diagnostics. Fix import-time CLI execution and uncontrolled fixture I/O rather
than suppressing unhandled errors or counting assertion totals as a passing run.