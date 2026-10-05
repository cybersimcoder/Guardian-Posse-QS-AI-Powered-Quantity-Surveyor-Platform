# Mac Hub update: automatic Hub, manual Electron

## Approved policy

The Hub continues under the existing `com.guardianposse.hub` GUI LaunchAgent
after sign-in. Electron is opened manually. This is **login startup**, not a
system daemon guaranteed to run before a user signs in.

An installed Hub supervisor is the server owner. Electron waits for the local
Hub UI, uses its literal configured `GUARDIAN_PORT`, and does not start another
server or stop the supervised Hub on quit. Inspection errors fail explicitly.
The Electron-owned model switcher is disabled for a supervised Hub; use the
Hub's authorized operator workflow instead.

The Mac Hub installer now defaults to manual Electron. `--tray-autostart`
retains explicit automatic-tray behavior for operators who choose it.
Standalone desktop installations without a registered Hub keep their existing
server ownership; Windows behavior is unchanged.

## Current delivery boundary

The operator reported a successful native `CONFIGURED_FOR_NEXT_LOGIN` result
from the corrected policy utility. Its native postconditions verified the
next-login flags and unchanged primary Hub configuration before removing the
backed-up tray plist. The running GUI was left alive and the Hub was not
restarted. This is configuration evidence only; reboot, manual GUI lifecycle,
full runtime delivery, and LAN-discovery acceptance remain unverified.

These are source changes, not an installed or accepted native update.
The LAN-discovery changes already prepared in this workspace must travel with
the complete tested source, not a stale checkout or a startup-only patch.
No Mac, Pi, Edge, database, Keychain, model, enrollment, relay, or static
Ethernet configuration was changed during this preparation.

Before issuing an installation command, verify the **actual private repository,
review branch, transferred immutable commit, and target runtime path**.
Preserve the existing runtime and stage fresh source outside protected folders.
An occupied `$HOME/GuardianPosseHub-fresh` is not permission to overwrite it.
The source migration workflow requires reviewed backup/recovery and stopped
services; do not invoke the full installer merely to change tray login policy.

Native release signatures, Apple Silicon signing/notarization, and target-host
acceptance remain separate gates. Source checksums and Linux fixture tests do
not satisfy those gates. Do not use the white-label auto-update applier for an
unverified source snapshot.

### Full Mac/LAN runtime source staged for review

The snapshot records below are historical, not current default-branch
attestations. For newer source, follow the current-source verification section
in `MAC_HUB_LAN_RUNTIME_REVIEW.md`. Never regenerate an old snapshot manifest
to make it match newer files, and do not treat a default-branch merge as
authorization to update the running Hub.

- Private branch: `review/mac-hub-lan-runtime-c1ce0abb74aa`
- Immutable source: `c1ce0abb74aaf081e71f16b44974f80d3e645b33`
- Review parent: `3443b37908335e0e350aa75eac9dcc24de3dbf38`
- Selected changes: 74 files; integrity manifest: 7,193 source inputs.
- GitHub master was not advanced. Uploaded blobs, the entire resulting Git tree,
  and required command files at the exact pin were verified.
- Core API and Guardian UI builds and Guardian UI typecheck passed in isolated
  source. Focused Linux regressions passed.
- API typecheck failed with 27 diagnostics in three unchanged inherited
  recruiting/installation-receipt files. Installation remains blocked.

This is the prior complete review source plus a curated Mac/LAN dependency
closure, not an indiscriminate export of newer cloud-workspace changes.
See `MAC_HUB_LAN_RUNTIME_REVIEW.md`. Source integrity is not a release signature;
fresh frozen-lock dependency installation and physical qualification are pending.

### API typecheck corrected in a successor review snapshot

- Private branch: `review/mac-hub-typecheck-6e9cddd2cd22`
- Immutable source: `6e9cddd2cd222d72224ea7f8976cb8b38dd7ac64`
- Parent: the complete Mac/LAN runtime review snapshot above.
- Five-file delta: three bounded API corrections, review notes and manifest.
- API typecheck: zero errors. API build, 17 recruiting evidence regressions and
  four full-app offline-authentication regressions passed.
- Installation-receipt tests remain blocked before collection because required
  compiled release assets are absent. No package/root checks were bypassed.
- The full remote source tree and required command files were verified;
  `master`, the prior review branch and the running Mac remain unchanged.

Installation is still blocked by the packaged regression and native-release/
hardware gates. Use the successor handoff for optional source-only staging.

## Safe initial diagnostics on the Mac

**Native-profile compatibility gate:** An installed nginx-fronted Hub can use
different UI/API ports and a custom Bash launcher rather than this workspace's
development startup template. Preserve that proxy and primary launcher.
Do not apply the generic full installer or choose port 5173 for Electron until
the installed entrypoints and actual UI/API routes have been verified.
A missing development listener alone does not mean the native Hub is down.

Run these in a fresh Terminal tab. They are read-only and do not display
`.env.offline`, Keychain entries, tokens, or credentials.

```sh
/bin/launchctl list | /usr/bin/awk '$3 == "com.guardianposse.hub" || $3 == "com.guardianposse.tray" {print}'
/usr/bin/plutil -extract WorkingDirectory raw -o - "$HOME/Library/LaunchAgents/com.guardianposse.hub.plist"
/usr/sbin/lsof -nP -iTCP:8080 -sTCP:LISTEN
/usr/sbin/lsof -nP -iTCP:5173 -sTCP:LISTEN
/bin/ps -axo pid,ppid,comm | /usr/bin/awk 'NR == 1 || tolower($0) ~ /(guardian|electron|node|pnpm|bash)/ {print}'
```

The two listener checks use the normal default ports, not discovered configuration.
The process table includes executable names and parent IDs, not command
arguments or environment values, so server ancestry can be reviewed.
If custom ports are configured, inspect only the reviewed nonsecret port
settings and use those ports. A process or listening port is not trusted Hub
identity or installation-readiness evidence.

## Narrow startup-policy tool, after exact-source verification

### Verified startup-only source transfer

The private repository
`cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`
now has a verified operator-tool branch:

- Branch: `review/mac-hub-startup-policy-bfe92f3e5ccd`
- Immutable commit: `bfe92f3e5ccd3e917d5fcba268c16abecc3ed5d1`
- Tool SHA-256: `e405bf89d53642bc6a8699960cc3a359db3ac9229caf99a5a2b6df8caa939b3d`
- Its ancestry includes the reported Mac baseline. The default branch was unchanged.
- The remote comparison contains exactly the policy utility and its tests.
- This corrected tool recognizes both native word-format and legacy boolean
  login flags. The earlier source pin remains available, but do not reuse its
  apply operation: it incorrectly rejected the native `disabled` spelling.
- 22 focused fixture tests passed, including verified recovery and concurrent
  Hub-configuration preservation. Physical acceptance remains pending.

**This is not the full Hub update.** It does not deliver the prepared LAN fixes
or the managed Electron lifecycle. Do not replace the running checkout with
this branch, reopen the old Electron instance, or reboot on this basis.
The source pin and checksum are provenance/integrity checks, not a signed
native release or physical acceptance.

On the Mac, the following stages only the verified operator utility privately
and runs its read-only status check. It uses the Node executable observed in
the supplied process report. If fetching requires authentication, use the
Mac's existing GitHub authentication; do not put a token in the URL.

```sh
(
  set -eu
  HUB_SOURCE="$HOME/GuardianPosseHub"
  SOURCE_PIN=bfe92f3e5ccd3e917d5fcba268c16abecc3ed5d1
  /usr/bin/git -C "$HUB_SOURCE" fetch --no-tags \
    https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git \
    refs/heads/review/mac-hub-startup-policy-bfe92f3e5ccd
  [ "$(/usr/bin/git -C "$HUB_SOURCE" rev-parse FETCH_HEAD)" = "$SOURCE_PIN" ] || exit 1
  TOOL_DIR=$(/usr/bin/mktemp -d "$HOME/GuardianPosse-startup-tool.XXXXXX")
  TOOL_FILE="$TOOL_DIR/configure-mac-hub-startup.cjs"
  /usr/bin/git -C "$HUB_SOURCE" show 'bfe92f3e5ccd3e917d5fcba268c16abecc3ed5d1:scripts/offline/configure-mac-hub-startup.cjs' > "$TOOL_FILE"
  [ "$(/usr/bin/shasum -a 256 "$TOOL_FILE" | /usr/bin/awk '{print $1}')" = \
    e405bf89d53642bc6a8699960cc3a359db3ac9229caf99a5a2b6df8caa939b3d ] || exit 1
  /usr/bin/printf 'Verified operator tool: %s\n' "$TOOL_FILE"
  /opt/homebrew/Cellar/node@22/22.23.1/bin/node "$TOOL_FILE" --status
)
```

This does not switch Git branches, modify tracked runtime files, change login
policy, or restart anything. Keep the printed utility path on the Mac for the
subsequent reviewed `--apply` operation. Stop and report any error; do not
substitute unverified downloads or force a checkout.

From the verified source checkout, with the existing working Node toolchain:

```sh
node scripts/offline/configure-mac-hub-startup.cjs --status
```

This defaults to read-only. Run as the Hub's signed-in user, not with `sudo`.
The tool refuses foreign/symlinked service files and a Hub runtime inside
Downloads, Desktop, Documents, or cloud-controlled folders.

After confirming the automatic Hub actually works independently of the old
Electron process and reviewing recovery:

```sh
node scripts/offline/configure-mac-hub-startup.cjs --apply
```

**This changes next-login policy.** It disables only the tray login job,
enables the existing Hub job for future login, and removes the tray plist only
after copying its exact bytes to a private recovery directory. It never
bootouts, kills, restarts, or rewrites the Hub. A currently running Electron
instance is deliberately left running: an old instance might still own server
children. Do not quit it or reboot until the Hub's independent operation and
the update maintenance window have been confirmed.

The result prints the private recovery directory. Keep it on the Mac.
`policy.json` records the previous disabled flags and the tray checksum;
`tray.plist`, when present, is the retained original configuration.
Failures attempt to restore the two flags and any removed tray file and exit
nonzero. The corrected utility reads flags back and checks original file bytes
before reporting recovery verified. It names the failed stage and retains that
stage in the local recovery record. Unknown output or changed primary Hub bytes
requires operator review; it never overwrites the primary Hub to force recovery.
Review the printed recovery location if restoration cannot be verified.

## Recovery and native acceptance

For a later intentional rollback, first review the local `policy.json`.
Verify the retained `tray.plist` SHA-256 against `traySha256`, ensure its label
is exactly `com.guardianposse.tray`, and ensure no new tray plist occupies the
destination. Restore its exact bytes to the original user LaunchAgents path,
then restore each label's prior enabled/disabled state with `launchctl`.
Do not blindly enable both labels if the recorded original flags were disabled.
These are configuration recovery steps, not authorization to replace keys,
restore a database, or start a second Hub.

After an authorized source/runtime update and maintenance window:

- Sign in after restart: the Hub starts, Electron does not.
- Check only the desktop app's separate macOS Login Item, if present. macOS
  can also restore previously open apps when “Reopen windows when logging
  back in” is selected; deselect that for the acceptance restart. Do not
  disable the Hub background service or unrelated login items.
- Open Electron manually: it connects without another Hub/server stack.
- Quit Electron: the same supervised Hub remains available.
- Verify the selected Node/pnpm pair under the service PATH.
- Verify database, local model, Nucleus identities, integrated SpiderClaw,
  independent Pi 1/Pi 2 roles, Edge/relay continuity, and receipt custody.
- Verify signed-in LAN-discovery behavior on the physical network.
- Keep unavailable evidence and governance acceptance explicitly NOT_READY.