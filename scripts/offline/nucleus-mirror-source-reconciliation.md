# Nucleus role-specific mirror source reconciliation

## Scope and provenance

Read-only `git ls-remote` against the existing authorized canonical repository
connection observed `master` at
`60a768db45ab794bd3255773e6b65c9b1ef7c76b`.
The immutable `scripts/offline/start.sh` bytes at that commit have SHA-256
`bcb6ab0bddde47baacee2587dde37d232c34c8551257f404c1951a4010e0f3f9`.
This matches the manual's comparison baseline, not an installation approval.
Only `_nucleus_mirror_env` and its two call sites were reconciled; unrelated
canonical startup/layout changes were not imported.

The helper exports `NUCLEUS_TELEMETRY_MIRROR_CONFIG` only on Darwin with a
nonempty `NUCLEUS_TELEMETRY_MIRROR_ROOT`. It strips one terminal slash, then
appends the encoder or decoder subdirectory and `mirror-config.json`, exactly
as canonical does. An unset/empty root leaves the inherited binding unchanged,
including its unset/empty state. Linux ignores the root. Both calls stay inside
their respective process subshells after credential setup.

## Derived diagnostic and recovery pins reviewed before editing

These pins describe retained historical target states, not the latest workspace.
None was regenerated, broadened or replaced:

| Historical pin | Consumers and disposition |
|---|---|
| Starter `5ec9cd0c0d43b4bd18c725c3ff6e41860f44cd2421abb91ed42c59436d30019b` | `mac-hub-bounded-api-diagnostic.cjs`, `mac-hub-startup-path-review-readonly.cjs`, `prepare-mac-hub-governance-review.mjs`, `prepare-mac-hub-ui-repair.mjs`: retain exact target rejection on drift. |
| Installed starter `e39cc40dba22c6cedbea67fb2bef1611ad1bcaf9a98a874f701044d5a223e8b6` | `mac-telemetry-activation-preflight.cjs`, `repair-mac-listener-parser.cjs`, and restart instructions: unchanged baseline, never repin to current workspace. |
| Edited starter `eef8f36806321439733f3b071ecf9bd3780b39d661aa987a21673949d0db9c6a` | `mac-telemetry-launcher-edit.cjs`, `mac-telemetry-postedit-readonly.cjs`, restart instructions: unchanged historical candidate. |
| Credential helper `38db42f2fe496051325b9497ee1d679c083b4b92808c06e887b2b2e2226afd94` | Activation preflight's `_nucleus_role_env` digest remains identical; new mirror logic is a separate helper. |

The activation, launcher-edit, post-edit, recovery-backup and listener-repair
renderers embed those retained modules and/or the independently pinned lifecycle
graph. No module in that graph changed. Their generated commands are not
authorization to apply this source candidate. The new regression also verifies
that the historical activation candidate rejects current launcher bytes.

## Source verification and target boundary

`node --test scripts/offline/test-nucleus-mirror-env.cjs` evaluates only the
extracted helper and actual per-role call prefixes, replacing credential setup
with a no-op in an isolated shell with synthetic environment values. It tests
both roles, ordinary/spaced paths, trailing slash and filesystem root, unset and
empty root/config, exported child bindings, parent isolation and Linux no-op.
No configuration files need exist or are opened. The focused historical
diagnostic, recovery, launcher-edit and startup-contract regressions also passed,
as did `bash -n scripts/offline/start.sh`.

No mirroring was enabled; no private configuration, Keychain or journal was read;
no credentials were rotated; no traffic was captured and no real service was
restarted. Copying source is not target acceptance. A later approved target
procedure must preserve separate role bindings, independently review its exact
source and recovery inputs, then separately witness actual delivery and retained
receiver readback. Do not reuse historical commands on changed launcher bytes
by weakening their pins.
