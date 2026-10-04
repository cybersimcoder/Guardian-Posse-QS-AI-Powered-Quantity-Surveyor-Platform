# Staged Mac governance — dependency installation and native compilation

Run only after the operator approves dependency installation and native builds.
This is not approval for application installation, signing, database changes,
credential/state migration, services or cutover.

## Input and integrity boundary

Use the existing `$HOME/GuardianPosseHub-governance-stage`. The tool requires
the approved source-staging receipt and the exact final source-inventory digest,
then verifies every source file and refuses unexpected files or symlinks.

The expected digest is bound to the operator-supplied successful source-staging
report. That report and the inventory are unkeyed review metadata, not independent
release signatures or Governor action receipts.

## Targeted operations

The root recursive workspace build is not used. The tool:

1. Requires the reviewed pnpm 10.26.1 before installing; no Corepack downloads
   or tool upgrades. pnpm 11 stops reading `package.json#pnpm` settings, so it
   cannot interpret this pinned configuration equivalently.
2. Installs with the frozen lockfile, dev dependencies, lifecycle hooks disabled,
   pnpmfile hooks disabled and a store inside the stage.
3. Builds shared TypeScript references and the Nucleus SDK.
4. Type-checks Guardian QS and the full API package.
5. Runs the reviewed API compiler, product-catalog generator/check, Guardian QS
   Vite compiler and the verification-monitor compiler.
6. Verifies required entrypoints and hashes the complete API, web, SDK and monitor
   build-output inventories.
7. Confirms existing source files and the lockfile remain unchanged, except the
   two reviewed generated verifier/catalogue files.

Every command stops on failure. No frozen-lockfile fallback, package upgrades,
SQL/test database, developer server, installer, Keychain access or service
commands are included. Dependency installation may download packages; compiled
code is not launched for runtime acceptance.

Children receive an allowlisted environment, not inherited application or
signing credentials. User/global npm configuration is replaced by separate empty
files inside the stage. The API compiler's optional signature regeneration gets
no signing key; its existing signature is neither re-signed nor verified by this
build step. Existing Node/pnpm/Corepack selection is retained.

## Mac command

After checking and extracting the build-tools ZIP:

```sh
node "$HOME/Downloads/mac-hub-governance-build-tools/build-staged-mac-hub-governance.cjs" \
  --stage "$HOME/GuardianPosseHub-governance-stage"
```

Use the existing Node 22+ Mac operator account, without sudo.

Success reports `NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED` and leaves
`productionReady: false`. It retains `build-receipt.json` and the exact
`build-artifact-inventory.json` hash preimage.

On failure, preserve the source and `build-failed.json`. It names the failed
step and completed steps. Do not repeatedly rerun, delete the existing Hub,
copy a lockfile from the running installation or use force/unsafe-permission
options. Interrupted attempts also require inspection before resuming.

## Validation limits

The orchestration tests use fake compiler/install runners against disposable
fixtures. They prove scope and refusal behavior, not native compilation.
CLI flags were checked against the existing workspace pnpm help/version.
The actual dependency installation, native package toolchain, compiler outputs
and runtime acceptance must still be observed on the Mac.