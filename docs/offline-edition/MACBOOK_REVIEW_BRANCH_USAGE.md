# Use the full MacBook baseline review branch

Review branch: `review/macbook-full-baseline-2026-10-07-88a550285755`

This branch contains the reviewed current implementation, tests, build
configuration, maintained instructions and required application assets. It is
source-only: it does not carry the Mac's PostgreSQL data, environment secrets,
Keychain items, native LSOA profile, installed dependencies, local models or
live governance receipts. Raw uploads, private contracts/backup data and
generated operational reports are excluded. The public source-transfer
inventory documents the included file bytes and modes; exclusions do not
modify the workspace, existing GitHub branches or the live Mac.

## 1. Obtain the exact verified handoff

Use the companion **MacBook review branch handoff** supplied with this branch.
It contains the independently verified GitHub commit/tree and a complete
copyable clone command. A branch name alone is mutable and not a source pin.
The private repository requires your existing GitHub access on the Mac;
Replit's connected integration does not establish Mac or browser authentication.
Never paste a token into a URL or copy application secrets for source cloning.

The supplied command:

- Uses `~/GuardianPosseHub-fresh` and refuses any occupied file, directory or link.
- Fetches the named review branch without checkout.
- Verifies the immutable commit and Git tree before checking out source.
- Disables Git hooks, configured checkout filters and submodule recursion.
- Leaves `~/GuardianPosseHub`, old review folders, data, keys and services alone.
- Stops if the branch moved; keeps any failed stage rather than resetting it.

The companion receipt is unsigned source-transfer metadata, not a release
signature. No release, installer, runtime or native hardware acceptance follows
from the clone.

## 2. Inspect before running anything

Read these files in the pinned checkout:

- `docs/offline-edition/MACBOOK_BASELINE_PREPARATION.md`
- `docs/offline-edition/LSOA_GOVERNED_SKILLS_AND_TRAINING.md`
- `scripts/offline/mac-nucleus-production-installation.md`
- `.agents/skills/sovereign-installation/SKILL.md`
- `docs/offline-edition/macbook-review-source-inventory.json`

The branch includes the native LSOA implementation and tests under
`desktop/lsoa-agent`, not just the LSOA product website. Training drafts and
skill editing do not prove an executed training run or activated weights.

## 3. Optional source-only regression checks

Use an existing native Node 22+ toolchain. Do not install or replace it for this
inspection. These tests use temporary synthetic fixtures, not live Mac state:

```sh
node --test \
  "$HOME/GuardianPosseHub-fresh/scripts/offline/test-macbook-baseline-preparation.mjs" \
  "$HOME/GuardianPosseHub-fresh/scripts/offline/test-mac-hub-live-preflight.mjs" \
  "$HOME/GuardianPosseHub-fresh/scripts/offline/test-native-appliance-inventory.mjs" \
  "$HOME/GuardianPosseHub-fresh/scripts/offline/test-mac-hub-baseline.mjs"
```

These are focused source tests—not a whole-project build, native Electron
qualification, signing check or proof that each product works on the Mac.

## 4. Collect the existing Mac baseline without changing it

First resolve the actual gateway/API port from the preserved configuration.
8080 below is an explicit probe selection, not evidence of correct upstream
identity. Do not stop nginx or replace a listener.

```sh
umask 077
node "$HOME/GuardianPosseHub-fresh/scripts/offline/collect-macbook-baseline-preparation.mjs" \
  --root "$HOME/GuardianPosseHub" --port 8080
```

Exit 20 is intentional: **observations only / NOT_READY**. Exit 21 means
collection blocked. The collector never reads `.env` values, database records,
Keychain secrets or private PEM bodies. Optional explicit `--pem` selections
produce public metadata only; public fingerprints do not establish trust,
enrollment, matching private keys or authority.

## 5. Stop at the source-review boundary

Do not run `install-mac-hub.sh`, initialize identities, migrate databases,
install dependencies, build, restart services or switch the live Hub merely
because this branch exists. Those steps need their own reviewed plan and
authorization. The existing isolated build path is documented in the production
installation procedure; inspect its plan before selecting an execution stage.

Qualify all selected applications separately: serving/base paths, navigation,
auth/entitlements, save/reload, integrations, actual Nucleus exact-byte restore,
retained PCM/VeriGate evidence, authorized agent terminal outcomes and recovery.
Preserve cloud-connected products. Optional Pi/Edge qualification is separate.

If cloning or verification fails, stop and retain the failed fresh folder.
Do not delete/reset it, overwrite the working Hub, use `git pull` in the live
checkout or weaken source verification to continue.
