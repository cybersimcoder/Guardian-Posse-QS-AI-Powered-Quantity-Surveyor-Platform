# Mac: isolated pnpm 10 recovery

Operator-approved scope: a fresh source stage and private pnpm 10.26.1,
dependency installation and targeted native compiler steps.

Verify the outer ZIP SHA-256 against the value supplied with the download.
Extract the ZIP in Downloads, then run:

```sh
node "$HOME/Downloads/mac-hub-governance-pnpm10-recovery/recover-staged-mac-hub-pnpm10.cjs"
```

No arguments and no sudo. Existing Node 22+ is required.

The original review and fresh checkout must remain at:

- `$HOME/Downloads/mac-hub-fresh-automatic-verification-source-review`
- `$HOME/GuardianPosseHub-fresh`

The tool refuses an occupied destination:

- `$HOME/GuardianPosseHub-governance-stage-pnpm10`

## What happens

1. Check the complete recovery-tool inventory and the bundled pnpm archive.
2. Recheck the original source review, exact Git pin/tree, all source preimages
   and payload destinations; export and patch source in the new private stage.
3. Extract the pnpm package with Node built-ins: no global npm install, Corepack
   activation, hooks, shell installer, links or executable archive entries.
4. Use the existing Node executable with the private pnpm entrypoint. Local
   Node/pnpm wrappers keep nested build commands on that same pair.
5. Require pnpm 10.26.1 and install with `--frozen-lockfile`, `--ignore-scripts`
   and `--ignore-pnpmfile`, dev dependencies and a stage-local package store.
6. Build shared TypeScript references, Nucleus SDK, Guardian QS, API and monitor
   using reviewed targeted commands, not the recursive root build.
7. Verify entrypoints, hash complete app/SDK/monitor output inventories, and
   check original source/lockfile preservation.

The bundled official npm archive was checked against registry SRI (SHA-512)
and pinned SHA-256. Its npm publisher signature was not independently verified.
The ZIP and local receipts are unsigned observations, not signed releases.

No Mac-side package-manager download is necessary: the exact archive is included.
Package dependencies still require registry access. No install-hook fallback,
lockfile rewriting, package upgrade or configuration migration is performed.

The failed original stage, fresh checkout, old Hub, global tools and shell
configuration remain untouched. Source/archive storage is roughly 400 MB,
the private manager roughly 17 MB, plus dependency and compiled output storage.

Child build commands receive no application credentials or signing keys.
Empty private user/global npm configuration and stage-local caches are used.
Database/schema work, application installation, migration, Keychain operations,
signing, services, startup and cutover are NOT INCLUDED.

Success is `NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED`, with `productionReady: false`.
Native runtime behavior and production readiness remain unverified.
On failure preserve the directory and failure records; do not force, delete
attempt markers or repeatedly rerun. An occupied new stage stops the tool.

## Validation boundary

Disposable Linux fixtures exercise orchestration and refusal behavior. The real
bundled pnpm is executed for version checks and a root-only offline frozen-lockfile
configuration check. The latter passes override/importer checks, then stops at
missing offline package tarballs; the lockfile remains unchanged. It is not a
successful dependency installation or a check of all 37 workspace importers.
None of these tests establish a Mac compiler pass, startup, supervision or live
governance acceptance.