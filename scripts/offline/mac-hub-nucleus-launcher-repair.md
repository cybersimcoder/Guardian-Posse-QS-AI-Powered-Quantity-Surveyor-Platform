# Mac: approved staged Nucleus launcher repair

Scope: create exactly one executable launcher in the already-built isolated
stage. No dependency reinstall, CLI execution, database work, signing, state
migration, service startup, global tool changes or working-Hub changes.

Verify the supplied ZIP SHA-256 before extracting it in Downloads. Run:

```sh
node "$HOME/Downloads/mac-hub-nucleus-launcher-repair/repair-staged-nucleus-launcher.cjs"
```

No arguments or sudo. Use the original build's Node executable. The tool checks
the operator-owned stage, native build receipt, exact source/build inventory
hashes, compiled CLI bytes, unchanged SDK bin declaration and lockfile, and the
private build's Node wrapper. It refuses existing files, broken links, linked
directories, missing parent directories and changed inputs.

The sole created file is:

`GuardianPosseHub-governance-stage-pnpm10/source/artifacts/api-server/node_modules/.bin/nucleus-field`

It is a mode-0700 shell launcher that invokes the selected Node with the existing
compiled SDK CLI and forwards arguments. The CLI is not run during repair.
Existing build receipts, target bytes and lockfile are checked unchanged.
The result is printed to the terminal; no new receipt file is written in the stage.

Success is `STAGED_LAUNCHER_CREATED_NOT_EXECUTED`, with `productionReady: false`.
This is not installation or runtime acceptance. The inventory checks are
checksum checks against the operator-reported build, not signature verification.

Do not rerun after success. If any path is occupied or the tool stops, preserve
the stage and report the message. If creation is interrupted, a partial launcher
may remain; the tool will refuse to overwrite it on a later run.