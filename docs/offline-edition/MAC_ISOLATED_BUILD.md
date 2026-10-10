# Mac Hub — isolated compile-only build

**PREPARED PROCEDURE / NOT INSTALLED / NOT MAC-QUALIFIED.**

This is the next step after the latest-source review. The separate private
`mac-hub/isolated-build-2026-10-05-4538240` branch adds the build runner, source
inspector, tests and this guide to that delivered source. It does not replace
`master` or the original source-review branch. Use the new full build commit
provided with this delivery, not the earlier source-only commit.

## Scope and prerequisites

- Run on the Mac, as the normal operator, without `sudo`.
- Use the existing Node 22+ selection and **pnpm 10.26.1**. No global upgrades,
  Corepack preparation, npm installations or symlink replacement are performed.
- Keep at least **10 GiB free**. The runner copies tracked source into a newly
  allocated private `~/GuardianPosseHub-isolated-build.*` directory. Dependencies,
  compiler outputs, npm configuration, cache, temporary files, logs and a
  replacement build-only `HOME` stay there.
- Dependency installation downloads packages from the configured registries.
  It uses the frozen lockfile, a private pnpm store, disabled install/lifecycle
  hooks and no pnpmfile execution. Corepack network acquisition is disabled.
- This is credential/configuration isolation, **not an operating-system
  sandbox or zero-egress enforcement**. Reviewed build scripts still execute
  with the operator's OS permissions.
- Run during a quiet period: compilation consumes CPU, memory and disk; separate
  folders do not reserve resources or guarantee unchanged live-service latency.
- The tracked source permits the one verified internal Kojie Tools public
  alias. Other links, submodules, source drift, Mac case collisions, runtime
  environment files, private key files and stale compiler caches are refused.
  Ignored live state is not copied.

Nothing starts the API, a browser server, a monitor, a desktop application,
SpiderClaw or a Pi. Nothing runs SQL, provisioning, an installer, launchd,
nginx, Keychain changes, migrations, account joins or outbound operational jobs.
Do not copy `.env.offline`, keys, models, journals or database credentials here.
The working Hub, occupied fresh-install destinations and all Pis stay untouched.

## Mac Terminal — fetch and inspect

Set `GP_MAC_BUILD_PIN` to the **new complete build commit shown with this
delivery** before running the block. Keep your existing secure GitHub sign-in;
never put a token in the URL or chat.

```bash
export GP_MAC_BUILD_PIN # set its exact value from the delivery first
/bin/bash <<'BASH'
set -euo pipefail
umask 077
export PATH="${PATH:+$PATH:}/usr/bin:/bin:/usr/sbin:/sbin"
: "${GP_MAC_BUILD_PIN:?Set the full verified build delivery commit first}"
[[ "$GP_MAC_BUILD_PIN" =~ ^[0-9a-f]{40}$ ]] || {
  echo "STOP: expected a full GitHub commit"; exit 1;
}
[ "$(uname -s)" = Darwin ] || { echo "STOP: use the Mac"; exit 1; }
[ "$(id -u)" != 0 ] || { echo "STOP: do not use sudo"; exit 1; }
unset NODE_OPTIONS NODE_PATH
node_exe="$(command -v node)" || { echo "STOP: existing Node is required"; exit 1; }
[ -x "$node_exe" ] || { echo "STOP: select the existing Node executable"; exit 1; }
"$node_exe" -e 'if(Number(process.versions.node.split(".")[0])<22)process.exit(1)' || {
  echo "STOP: existing Node 22+ is required; do not change live tools"; exit 1;
}
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY \
  GIT_ALTERNATE_OBJECT_DIRECTORIES GIT_CONFIG_COUNT GIT_CONFIG_PARAMETERS
export GIT_NO_REPLACE_OBJECTS=1 GIT_LFS_SKIP_SMUDGE=1
review_dir="$(mktemp -d "$HOME/GuardianPosseHub-build-review.XXXXXX")"
git -c core.hooksPath=/dev/null -c core.fsmonitor=false clone \
  --depth 1 --single-branch --no-checkout \
  --branch mac-hub/isolated-build-2026-10-05-4538240 \
  https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git \
  "$review_dir"
[ "$(git -C "$review_dir" rev-parse HEAD)" = "$GP_MAC_BUILD_PIN" ] || {
  echo "STOP: branch moved; retain $review_dir"; exit 1;
}
git -C "$review_dir" -c core.hooksPath=/dev/null -c core.fsmonitor=false \
  checkout --detach "$GP_MAC_BUILD_PIN"
bash "$review_dir/scripts/offline/verify-mac-hub-source-pin.sh" \
  "$review_dir" "$GP_MAC_BUILD_PIN"
"$node_exe" "$review_dir/scripts/offline/build-isolated-mac-hub.cjs" \
  --source "$review_dir" --expected-commit "$GP_MAC_BUILD_PIN" --plan
printf '\nBUILD REVIEW SOURCE: %s\n' "$review_dir"
BASH
```

The final plan performs no dependency installation, creates no build stage and
invokes no package manager. It inventories the exact source and all frontend
packages. Keep the printed `BUILD REVIEW SOURCE` path.

## Mac Terminal — explicit isolated build

Set `GP_MAC_BUILD_SOURCE` to that printed path. Do not use your working Hub path.
The pin remains the new delivery commit.

```bash
export GP_MAC_BUILD_SOURCE # set to the printed BUILD REVIEW SOURCE path first
/bin/bash <<'BASH'
set -euo pipefail
export PATH="${PATH:+$PATH:}/usr/bin:/bin:/usr/sbin:/sbin"
: "${GP_MAC_BUILD_PIN:?Set the full verified build commit}"
: "${GP_MAC_BUILD_SOURCE:?Set the printed BUILD REVIEW SOURCE path}"
unset NODE_OPTIONS NODE_PATH
node_exe="$(command -v node)" || { echo "STOP: existing Node is required"; exit 1; }
pnpm_exe="$(command -v pnpm)" || { echo "STOP: existing pnpm is required"; exit 1; }
"$node_exe" "$GP_MAC_BUILD_SOURCE/scripts/offline/build-isolated-mac-hub.cjs" \
  --source "$GP_MAC_BUILD_SOURCE" --expected-commit "$GP_MAC_BUILD_PIN" \
  --pnpm "$pnpm_exe" --build
BASH
```

The runner resolves the existing pnpm executable/JavaScript launcher, checks
its version in the isolated environment and refuses any mismatch before
dependency installation. If the existing Corepack shim cannot locate its
already-cached pnpm there, **stop**. Preserve the report and select the already
installed direct pnpm entry or explicitly existing `COREPACK_HOME` cache only
after review. Do not run global `corepack prepare`, relink Homebrew or edit the
working installation. The runner supports an absolute existing `pnpm.cjs`
entry through the same `--pnpm` argument.
Nested product scripts use a private launcher for that same selected manager,
not a different global pnpm. Stock command paths are appended after the existing
selection; no global PATH or Homebrew links are changed.

## What the runner builds

1. Frozen dependencies, with hooks disabled; check the esbuild compiler.
2. Shared TypeScript project outputs and Nucleus SDK.
3. Shared API typecheck and build, without starting the compiled server.
4. Every discovered Vite product package, each with typecheck and its own
   reviewed build script. Current source has **12 frontends**, including the
   AutoSpec source package and BFS reference. Talent Scout uses `/talent-scout/`,
   GP PCM^RTOS uses `/guardianposse-grid/`, Guardian QS uses `/`; other packages
   use their matching artifact prefix.
5. Portable governance-monitor bundle, without invoking the monitor.

The API contains integrated SpiderClaw source. API compilation is not
SpiderClaw execution or containment acceptance. Public desktop/product pages
are frontend builds, not signed desktop installers, native GP_RTOS appliances,
Pi firmware, Nucleus codebook qualification or released Mac applications.
The build-only `PORT` value satisfies Vite configuration; no listener is opened.

An individual API/frontend failure remains a failure, while other independent
targets are checked so the report does not hide sibling-product gaps.
Dependency/shared-library prerequisites stop the attempt immediately on failure.
The lockfile and original pinned checkout are reverified; legitimate generated
catalogue/verifier/GP static-export changes are recorded in the staged source.

## Reports and stopping conditions

Each unique stage retains:

- `source-inventory.json` — pinned input file hashes and Git modes;
- `build-receipt.json` — attempted/completed/failed steps and targets, toolchain,
  native architecture and unresolved acceptance boundaries;
- `logs/` — private per-step compiler logs;
- `build-artifact-inventory.json` — hashes of successfully collected outputs;
- `postbuild-source-inventory.json` — post-generation hashes of tracked inputs.

The latter inventories are absent if a prerequisite or integrity check stopped
the attempt. Reports and hashes are **unsigned local build records**, not
independently anchored receipts or release signatures.

- `NATIVE_BUILD_FAILED` or `SOURCE_STAGING_FAILED`: retain the entire stage.
  A staging failure has `staging-failed.json` instead of a build receipt.
  Report `status`, the failed
  step/target names and relevant redacted compiler errors. Do not repeatedly
  rerun, relax TypeScript checks, alter the lockfile or enable lifecycle hooks.
- `NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED`: compilation completed, but
  `productionReady` is still **false**. Target application configuration,
  native dependency runtime loading, licenses, cloud identity/ownership,
  database recovery, native signing/notarization and hardware behavior are
  not tested or provisioned.

The next separately reviewed step is candidate runtime configuration and
recovery/acceptance, not startup or cutover. Preserve the all-product acceptance
matrix in `MAC_LATEST_SOURCE_REVIEW.md`; do not infer that cloud-connected
products work from an unconfigured frontend build. Before any later candidate
boot, isolate outbound jobs, dispatch, billing, relays and device commands.
