---
name: Mac Hub toolchain selection
description: Keep the Mac Hub shell and login service on the same compatible Node and pnpm versions.
---

## Scoped installation automation

Fresh/approved Mac installation may provision missing Homebrew, Apple build
tools and a scoped compatible Node/pnpm pair, reusing compatible installations
without global relinks or shell-profile changes. Repair and source-only staging
remain non-provisioning. Strict-offline use needs connected preparation on the
same target; missing prerequisites cannot authorize network fallback.

**Why:** The user explicitly requested dependency automation rather than manual
stop messages, while preserving the already working Mac and its retained state.

**How to apply:** Keep native approvals explicit, carry the selected pair into
the service environment, and maintain the numbered online/offline SOP with the
scripts. Provisioning success never establishes native qualification.

When a Mac has multiple Node installations or pnpm managed separately from Node,
verify the exact Node/pnpm pair used by both the installer and its LaunchAgent.
Do not assume that prepending Homebrew's default bin directory preserves the
working runtime. A user-owned Corepack shim must also be in the service PATH,
not just the interactive shell.

**Why:** On an actual Mac Hub, Homebrew's default Node 20 ran pnpm 11 and
failed on the missing built-in `node:sqlite`, while the separately installed
Node 22 could run a prepared pnpm 10. The installer's original login-service
PATH would have selected the broken pair again after login.

**How to apply:** Check versions under the service's effective PATH before
installing or declaring readiness. Prefer scoped version selection over
changing the user's global Homebrew links.

The diagnostic reader and the target API may legitimately use different Node
installations. A verified user-scoped Node is not invalid merely because it is
outside Homebrew or differs from the reader's interpreter.

**Why:** On the retained Mac, the diagnostic reader used Homebrew while the
declared service PATH selected an owner-controlled private Node runtime. The
selected executable passed ownership, write-permission and executable-access
checks; a Homebrew-only allowlist was the blocker, not an observed runtime fault.

**How to apply:** Verify the exact resolved target and its parent metadata, then
preserve the declared runtime rather than relinking global tools. A direct local
tsx API-leaf diagnostic can avoid package-manager activation, but it does not
test or qualify pnpm's original startup path. Report that distinction explicitly.

For source-only staging, select an already installed native Node 22+ by its
verified absolute executable path. Do not relink Homebrew or change the Hub's
service toolchain merely to satisfy the staging helper's minimum.

**Why:** The operator's Terminal resolved Node 20 even though native Node 22 was
already installed outside PATH. Repeated bare-Node staging attempts therefore
stopped at the host gate before any source writes.

**How to apply:** Check the executable's reported version and architecture,
then use that path for the staging invocation only. Meeting the script minimum
does not qualify a native build, pnpm pair, or running service.

The user's interactive Mac shell has also lacked `/usr/bin` and `/bin` in its
effective PATH, making even `grep`, `head`, `cut`, `tr`, and `curl` unavailable by
bare name while the Hub LaunchAgent remained separately registered.

**Why:** A failing interactive diagnostic can be a shell PATH problem rather
than a Hub outage; the launchd plist carries a distinct service PATH.

**How to apply:** For read-only Mac diagnostics, invoke stock macOS tools via
absolute `/usr/bin` paths. Do not change the global Node/Homebrew selection or
infer the service's PATH from the interactive shell's missing commands.

Package-manager compatibility also includes configuration semantics, not just
the Node version supported by the pnpm executable.

**Why:** pnpm 11 stopped reading settings under `package.json#pnpm`. A Mac
candidate using legacy root overrides passed its supply-chain policy check
but failed frozen installation because the effective overrides differed from
the committed lockfile. The lockfile reflected root settings rather than the
different workspace-YAML settings.

**How to apply:** Inspect the exact pinned root/workspace configuration and
lockfile before allowing a pnpm major. Retain frozen-lockfile and hook-disabled
installation. Do not silently migrate configuration, re-resolve dependencies,
activate a global manager, or erase failed attempt records. A build-local
manager download or a new staging destination requires explicit operator
approval when the agreed build profile promises the existing toolchain only.

Keep nested compiler commands on the same Node/pnpm pair as the parent build,
without changing the interactive shell or login-service environment.

For pnpm 10.26.1, do not pass the install-only `--ignore-pnpmfile` switch to
`exec`. Use parser-compatible configuration arguments and early child-environment
`NPM_CONFIG_IGNORE_PNPMFILE=true` across version, install, exec, run and nested
commands. The generic config argument alone is not sufficient early suppression.

**Why:** A native esbuild probe stopped in pnpm's argument parser before launching
the installed binary. Real negative-control testing then showed that even a
version query could load a workspace hook before command-specific configuration
was applied; compiler mocks had not exposed either behavior.

**How to apply:** Exercise the actual pinned pnpm parser in disposable fixtures,
including a workspace hook that throws when loaded. Require hook-disabled
positive checks and a hook-enabled negative control, with separate empty
user/global configuration files. Preserve the failed native stage and publish
corrected source separately rather than patching an immutable physical checkout.

For numeric pnpm download settings, use typed options such as
`--network-concurrency=4`, not generic `--config.network-concurrency=4`.

**Why:** pnpm 10.26.1 accepted the generic form during a version query but then
failed actual dependency installation because concurrency remained a string.
The failure was reproduced with a disposable package install; typed options
passed a frozen, hook-disabled install against a separate dependency store.
Operator-supplied Apple Silicon output also confirmed the corrected retained-store
retry completed. Dependency success remains separate from compilation and native
runtime acceptance.

**How to apply:** Validate retry options with an actual disposable installation,
not only `--version`. Preserve build-local caches and the historical failed
receipt; do not weaken frozen-lockfile, hook suppression or integrity checks
to recover from a registry timeout.

**Why:** Selecting a private pnpm entrypoint for only the first command can
leave later subprocesses resolving a different global pnpm or Node from PATH,
reintroducing version/configuration drift during an otherwise isolated build.
The operator's native ARM64 output confirmed this scoped pairing can complete
the full candidate build while retaining the frozen lockfile and original source
bytes, without restarting the working Hub. A completed artifact inventory is
a basis for subsequent read-only byte checks, not installed-runtime acceptance.

**How to apply:** Invoke the private manager with the already-selected Node
executable and scope both Node and pnpm wrappers to the build-child PATH.
Check the actual Node version inside a package-manager child as well as in the
parent shell: a Nix-wrapped manager can reset PATH and select an older Node even
when the parent reports the desired major.
Version and root-only offline policy probes are limited evidence: they do not
prove all workspace importers, actual dependency installation or native runtime
acceptance.
Successful compilation under a newer Node major adds compilation evidence only;
it does not extend the qualified runtime range or authorize service cutover.

Audit declared workspace CLI launchers after compiling their targets, even when
the frozen install and all compiler steps succeed.

**Why:** A hook-disabled install can attempt bin linking before a workspace's
compiled CLI exists. Later compilation does not necessarily retry linking.
Operator-provided native checks confirmed a compiled SDK CLI can be present
while its consuming workspace's launcher remains unresolvable.

**How to apply:** Check the compiled target and launcher separately. Preserve
build receipts and request approval for a narrowly scoped staged repair; refuse
occupied paths rather than overwriting them or rerunning the completed build.
Launcher presence alone is not runtime or production acceptance.

Filename-scoped Node package lookup is not filesystem confinement for a
failed-stage diagnostic. Filter lookup directories to the approved stage before
probing metadata, rather than resolving an arbitrary package and checking only
the returned path.

**Why:** Node can search ancestor and global package directories. That can inspect
an unrelated working toolchain or conceal a missing staged dependency, even when
the lookup starts from the staged API's package file.

**How to apply:** Keep diagnostic metadata reads bounded and stage-owned. Inspect
package metadata, CLI targets and platform binaries separately without executing
them; do not use a package found outside the candidate as evidence of readiness.

An isolated native build must not restore the working HOME or inherit application
environment variables to repair package-manager lookup. Preserve the selected
Node/pnpm pair for nested build commands as well as the initial install.

**Why:** Corepack cache discovery and user npm configuration depend on HOME.
Borrowing the working HOME can reintroduce registry credentials and runtime
state into an otherwise separate build; nested scripts can also select a
different global manager.

**How to apply:** Keep build HOME/configuration private. Select an already
installed direct manager or an explicitly reviewed existing tool cache, without
global relinking or downloading a replacement tool. Treat failed lookup or
version mismatch as a blocker, not a reason to relax source or lockfile checks.

For a one-file staged repair, use an explicit selected-Node launcher rather
than changing the compiled target's mode or reinstalling dependencies.

**Why:** Compiler outputs need not be executable files. A direct symlink can
therefore remain unusable, while chmod or package relinking broadens the approved
mutation beyond the new launcher and risks altering retained build evidence.
Operator-provided native repair evidence confirmed that the explicit-Node
approach preserves build records and the lockfile without executing the CLI.

**How to apply:** Bind the launcher to the existing target's inventory hash and
the original build's Node selection. Create it exclusively, preserve existing
bytes, and report creation separately from CLI execution.

Treat compliance-export generation times as document-production metadata,
not renewed technical evidence or a fresh compliance determination.

**Why:** A native package build regenerated exports and their metadata without
changing the underlying posture or whitepaper source. Exact before/after
checksum reconstruction established timestamp-only drift; a newer date did
not establish new capability, live Nucleus routing, or PCM acceptance.

**How to apply:** Investigate generated-file drift separately from compiler
failures. Preserve immutable source and failure records; any permitted volatile
metadata change needs a narrow reviewed boundary and retained hash preimages.
Do not remove the source-integrity check or relabel regenerated documentation
as newly verified evidence.

Field repairs must be propagated into maintained automated build/install paths
and shared agent procedures, rather than remaining one-off operator commands.

**Why:** The operator explicitly requested prevention of repeat failures from
automated installation. Correcting the private review alone is not the same as
updating delivered customer media or running agent deployments.

**How to apply:** Account separately for canonical source, enforced regression
gates, shared instructions, qualified release promotion, rebuilt/signed packages
and installed versions. Ask for release/cutover authority rather than treating
source-review approval as permission to update production. Instruction updates
do not imply model training.