# Mac Hub LAN/runtime update — private review snapshot

**Status: staged for review, blocked for installation.**

The private source snapshot includes the complete preceding review tree plus
74 selected file changes for Mac startup, managed Electron, port handling,
local Hub accounts, signed fleet presentation and LAN discovery.
Newer unrelated CRM, compliance and recruiting changes were not exported.

## Verified source

- Repository: https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
- Branch: `review/mac-hub-lan-runtime-c1ce0abb74aa`
- Commit: `c1ce0abb74aaf081e71f16b44974f80d3e645b33`
- Complete Git tree: `fb73442a3ee790cb0e90827b07c510d021279b97`
- Manifest covers 7,193 isolated source inputs.
- Uploaded blobs and the entire resulting Git tree were independently verified.
- GitHub master and the running Mac were not changed by this staging operation.

## Validation and limitations

Passed: 24 Node/launcher regressions, 78 API regressions, 43 Guardian UI
regressions, 39 installer-environment assertions and 8 strict-offline groups.
Nucleus/shared reference builds, the core API/Guardian UI builds, and Guardian
UI typecheck passed. Validation used isolated project packages and existing
Linux third-party dependencies, not a fresh frozen-lock installation.

**API typecheck failed: 27 errors in three unchanged inherited files:**

- `artifacts/api-server/src/routes/recruiting-scout-priorities.ts`
- `artifacts/api-server/src/services/scoutPriorities.ts`
- `artifacts/api-server/src/routes/white-label-installation-receipts.ts`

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
  SOURCE_PIN=c1ce0abb74aaf081e71f16b44974f80d3e645b33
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
    refs/heads/review/mac-hub-lan-runtime-c1ce0abb74aa
  [ "$(/usr/bin/git -C "$REVIEW_DEST" rev-parse FETCH_HEAD)" = "$SOURCE_PIN" ] || exit 1
  /usr/bin/git -c core.hooksPath=/dev/null -C "$REVIEW_DEST" checkout --detach --quiet "$SOURCE_PIN"
  MANIFEST_FILE="$REVIEW_DEST/scripts/offline/mac-hub-review-source.manifest.json"
  VERIFY_FILE="$REVIEW_DEST/scripts/offline/verify-mac-hub-review-source.cjs"
  [ "$(/usr/bin/shasum -a 256 "$MANIFEST_FILE" | /usr/bin/awk '{print $1}')" = \
    86a2f5ab08616a4bec1cb0b5dafede0e7a6c7385ab773c930357e836115908ca ] || exit 1
  [ "$(/usr/bin/shasum -a 256 "$VERIFY_FILE" | /usr/bin/awk '{print $1}')" = \
    bd920487f95b3291bb4260cd8a5651fa0e1bb40fd471be82db611669b66c97ca ] || exit 1
  "$NODE_BIN" "$VERIFY_FILE"
  /usr/bin/printf 'Review source staged only: %s\nNo installation or service cutover performed.\n' "$REVIEW_DEST"
)
```

Expected verification mode: `REVIEW_SOURCE_INTEGRITY_VERIFIED`.
The result still reports API typecheck `FAILED` and `productionReady: false`.
Checksums and Git pins are integrity/provenance, not native release signatures.

## Do not cut over yet

Do not run installers, install dependencies into the running checkout, copy
configuration or state, migrate a database, change nginx/Ethernet, quit the
current Electron instance or reboot on the basis of this review source.
Keep both startup-policy recovery directories on the Mac.

Before installation, clear the recorded typecheck failures under a new reviewed
source pin, verify dependency installation and native release gates, establish
actual UI/API health and state recovery, and authorize the maintenance window.
Preserve Pi 1/Pi 2 roles and credentials, Nucleus/model state, relay continuity,
static Ethernet and Wi-Fi internet throughout.