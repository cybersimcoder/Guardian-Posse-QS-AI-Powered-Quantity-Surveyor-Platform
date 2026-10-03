# Mac Hub LAN/runtime update — API typecheck corrected

**Status: staged for review, blocked for installation.**

The private source snapshot includes the complete preceding Mac/LAN review tree
plus five changes: three bounded API corrections, the review notes, and the
source integrity manifest. Mac startup, managed Electron, port handling, local
Hub accounts, signed fleet presentation and LAN discovery remain in the snapshot.
Newer unrelated CRM, compliance and recruiting changes were not exported.

## Verified source

- Repository: https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
- Branch: `review/mac-hub-typecheck-6e9cddd2cd22`
- Commit: `6e9cddd2cd222d72224ea7f8976cb8b38dd7ac64`
- Complete Git tree: `99bcac88c83e0f76169c381e54025c833429b6e8`
- Manifest covers 7,193 isolated source inputs.
- Uploaded blobs and the entire resulting Git tree were independently verified.
- GitHub master and the running Mac were not changed by this staging operation.

## Validation and limitations

Passed: 24 Node/launcher regressions, 78 API regressions, 43 Guardian UI
regressions, 39 installer-environment assertions and 8 strict-offline groups.
Nucleus/shared reference builds, the core API/Guardian UI builds, and Guardian
UI typecheck passed. Validation used isolated project packages and existing
Linux third-party dependencies, not a fresh frozen-lock installation.

**API typecheck now passes: zero errors.** All 27 inherited diagnostics were
cleared in three files, without disabling typechecks or altering SQL ownership,
locking, catalogue, signature or source-authority checks:

- `artifacts/api-server/src/routes/recruiting-scout-priorities.ts`
- `artifacts/api-server/src/services/scoutPriorities.ts`
- `artifacts/api-server/src/routes/white-label-installation-receipts.ts`

After correction: 17 recruiting evidence regressions, 4 full-app authentication
regressions, API typecheck and API build passed. The installation-receipt suite
is **BLOCKED BEFORE COLLECTION**, not passed: manifest-declared compiled release
assets are absent from this source-only snapshot. Its approved-root/exact-byte
checks were not bypassed. The earlier 78 API/43 UI results above are carried
forward from the preceding review, not a claim that those entire sets were rerun.

No native release signature, signing/notarization or physical acceptance is
provided. Sibling applications were preserved from the review parent; they
were not all rebuilt or interactively tested in this pass.

## Optional Mac source staging — no installation

Run only when you want a separate review checkout. This creates
`$HOME/GuardianPosseHub-fresh` exclusively; if it already exists, stop and
report it. Do not delete it or replace the running `$HOME/GuardianPosseHub`.
If fetching fails, leave the partial destination for review rather than
repeating the block against an occupied directory.

Use the Mac's existing GitHub authentication. Never put a token in the URL.
The Node path below is the trusted executable observed on this Mac.

```sh
(
  set -eu
  REVIEW_DEST="$HOME/GuardianPosseHub-fresh"
  SOURCE_PIN=6e9cddd2cd222d72224ea7f8976cb8b38dd7ac64
  NODE_BIN=/opt/homebrew/Cellar/node@22/22.23.1/bin/node
  [ -x "$NODE_BIN" ] || { printf 'STOP: observed Node executable is unavailable.\n'; exit 1; }
  if [ -e "$REVIEW_DEST" ] || [ -L "$REVIEW_DEST" ]; then
    printf 'STOP: review destination already exists: %s\n' "$REVIEW_DEST"
    exit 1
  fi
  /bin/mkdir -m 700 "$REVIEW_DEST"
  /usr/bin/git -c core.hooksPath=/dev/null -c init.templateDir= init --quiet "$REVIEW_DEST"
  /usr/bin/git -C "$REVIEW_DEST" remote add origin \
    https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git
  /usr/bin/git -C "$REVIEW_DEST" fetch --depth=1 --no-tags origin \
    refs/heads/review/mac-hub-typecheck-6e9cddd2cd22
  [ "$(/usr/bin/git -C "$REVIEW_DEST" rev-parse FETCH_HEAD)" = "$SOURCE_PIN" ] || exit 1
  /usr/bin/git -c core.hooksPath=/dev/null -C "$REVIEW_DEST" checkout --detach --quiet "$SOURCE_PIN"
  MANIFEST_FILE="$REVIEW_DEST/scripts/offline/mac-hub-review-source.manifest.json"
  VERIFY_FILE="$REVIEW_DEST/scripts/offline/verify-mac-hub-review-source.cjs"
  [ "$(/usr/bin/shasum -a 256 "$MANIFEST_FILE" | /usr/bin/awk '{print $1}')" = \
    75da0973b6238a9b35585d9e8b3ec7711dddb1a7929ea168a390f8db42569325 ] || exit 1
  [ "$(/usr/bin/shasum -a 256 "$VERIFY_FILE" | /usr/bin/awk '{print $1}')" = \
    bd920487f95b3291bb4260cd8a5651fa0e1bb40fd471be82db611669b66c97ca ] || exit 1
  "$NODE_BIN" "$VERIFY_FILE"
  /usr/bin/printf 'Review source staged only: %s\nNo installation or service cutover performed.\n' "$REVIEW_DEST"
)
```

Expected verification mode: `REVIEW_SOURCE_INTEGRITY_VERIFIED`.
The result reports API typecheck `PASSED` and still `productionReady: false`.
Checksums and Git pins are integrity/provenance, not native release signatures.

## Do not cut over yet

Do not run installers, install dependencies into the running checkout, copy
configuration or state, migrate a database, change nginx/Ethernet, quit the
current Electron instance or reboot on the basis of this review source.
Keep both startup-policy recovery directories on the Mac.

Before installation, clear the packaged installation-receipt regression gate
using exact qualified release assets, verify dependency installation and native
release gates, establish
actual UI/API health and state recovery, and authorize the maintenance window.
Preserve Pi 1/Pi 2 roles and credentials, Nucleus/model state, relay continuity,
static Ethernet and Wi-Fi internet throughout.