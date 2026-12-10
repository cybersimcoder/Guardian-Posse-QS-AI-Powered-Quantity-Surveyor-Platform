# MacBook Pro baseline preparation

## Target and preservation

Operator-reported target: Apple Silicon MacBook Pro, macOS Tahoe, 48 GB RAM,
2 TB total drive. Free space and exact chip remain on-device observations.
The existing installation is `~/GuardianPosseHub`. Preserve it and its data,
Keychain identities, native LSOA profile, receipts and service configuration.
The approved separate fresh-source destination is `~/GuardianPosseHub-fresh`.
Stop if occupied, including a dangling symlink. Do not delete/reset either folder.

This is a preparation candidate, not an accepted baseline or fresh installer.
No Mac service, database, network configuration or key is changed by this work.
Do not run the host-affecting installer merely to collect observations.

## Verified GitHub handoff gap

On 2026-10-07, authenticated read-only GitHub requests verified the private repo:

`https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git`

The observed default branch was `master`, tip
`1134fe36eeefcc93b308e7c89deb845f34ca58ad`. That exact tip lacks
`desktop/lsoa-agent/src-main/skill-governance.ts`. The inspected codec review
`2d25185f0f00c7d3b32f348004696187e06c6571` also lacks that file.
This is a dated observation, not a current release pin or a comparison of all
remote branches. Do not clone the default branch and call it the new baseline.

Before a runnable clone handoff:

1. Obtain approval to publish the complete reviewed candidate to a new private
   review branch, leaving the default and existing review branches untouched.
2. Review transferred files for secrets, private keys, raw operational data and
   unsupported/generated artifacts. Never copy Mac custody into the branch.
3. Verify the resulting live commit/tree and all required candidate bytes.
4. Deliver an exact clone URL, immutable candidate pin and source-only staging
   instructions. Pin the staging code itself; no network response piped to shell.
5. Stage only into an unused destination. Staging does not authorize installation
   hooks, local-state copying, builds, signing, restarts or live cutover.

## Read-only first Mac collection

After the inspected collector and dependencies are delivered in verified review
source, run the collector **from that review source**, directed at the existing
Hub. It imports `collect-native-appliance-inventory.mjs` and
`collect-mac-hub-live-preflight.mjs` from the same directory.

```sh
umask 077
node "$HOME/GuardianPosseHub-fresh/scripts/offline/collect-macbook-baseline-preparation.mjs" \
  --root "$HOME/GuardianPosseHub" --port 8080
```

8080 is an explicit probe choice, not proven runtime configuration. Resolve the
actual local gateway/API listener first; do not stop nginx to clear that port.
Exit 20 means observations only / NOT_READY; exit 21 means collection blocked.
The collector does not download, install, execute models, query databases,
initialize identities, read `.env` values or access Keychain secrets.

Optional `--pem /absolute/path/to/selected.pem` arguments inventory at most
16 owner-selected files. Private PEM inspection stops at the header; no private
body is read or imported. Public PEMs produce SHA-256 DER-SPKI fingerprints.
Output omits selected filenames and all key bytes. A fingerprint is not a trust
pin, private/public match, enrollment, rotation permission or release acceptance.
Do not send private PEMs, authentication tokens or corpus bytes through chat.

## Full-tool scope: source is not installed operation

The collector inventories source/build-script presence for Guardian QS/Hub,
shared API, GP PCM/Nucleus/VeriGate, AI Governance Evidence, CRM, Talent Scout,
Kojie nuclear tools, Forward Plan Engine, Verified Legal AI, white-label
Composer, the LSOA product page, BFS reference deck and AutoSpec source.
Native Electron LSOA is checked separately from its website.

The current `build:sovereign-release` prepares shared declarations and the source
SBOM, then builds the Nucleus SDK, governance evidence, Guardian QS, Grid and API
before refreshing and checking the unsigned integrity inventory. It uses the
Pi frontend base paths and fails if a required package selector matches nothing.
It does not build every product
frontend or the native Electron release. A successful core build is not full-suite
acceptance. Each extra frontend needs its own base path, build, serving rule,
dependency/auth configuration and actual workflow test. Keep existing
cloud-connected products, entitlements and owner boundaries until an offline
conversion is explicitly approved. Missing products must remain visible.

## Navigation and Nucleus flow to qualify

These are maintained source routes, not proof they work on the installed Mac:

| Purpose | Source navigation / component |
| --- | --- |
| Authoritative products | Guardian QS `/products` |
| Hub operations | Guardian QS `/sovereign-hub` |
| Local Nucleus controls | Guardian QS `NucleusCodecPanel`, `/pcm4-stack` |
| Nucleus overview and telemetry | GP PCM artifact `/pcm-how-it-works`, `/pcm-telemetry` |
| Evidence readback | Guardian QS `/governance-chains`, `/nucleus-codec-attestation` |
| Integrated SpiderClaw | Guardian QS `/spiderclaw-agent-hub` |
| Native agent and training | Installed Electron LSOA; its website is not the executor |

Qualify one explicit, operator-approved small UTF-8 sample first:
select data → record input bytes/hash and scope → native Nucleus encode →
native decode → compare every original byte/hash → inspect actual wire/stored
sizes → record PCM/VeriGate disposition → verify retained chain and any claimed
receiver acknowledgement. Do not infer receiver acceptance from HTTP health.
Repeat with compressible and incompressible inputs; never promise a fixed
savings percentage. No watched folder or automatic source upload is enabled.

## Key-purpose ledger to complete on-device

| Authority | Keep separate / required acceptance |
| --- | --- |
| Nucleus encoder and decoder | Preserve existing Keychain identities and their enrollment continuity; independently check each role |
| Payload/release signing | Independently pinned GP public key; exact bytes and detached signatures |
| macOS distribution | Existing Apple signing/notarization process; distinct from payload/evidence signing |
| Training target | Enrolled Ed25519 target key, exact approved plan/corpus/evaluation and signed target receipt |
| Customer/action evidence | Scope-bound authority and current approval; not release-signing identity |
| Native LSOA vault/journal | OS-protected profile key, not a PEM publisher signature or human identity |
| Pi 1, Pi 2, C2 Edge if connected | Independent existing identities and current owner-bound pairing; availability is not inferred |

Existing field observations reported encoder/decoder key/request correspondence.
Preserve those keys. Review clones need no credential copies. Matching public
keys alone do not prove running code, live enrollment, or complete bridges.

## Criteria for “this is our working baseline”

An internal functional baseline and a customer-ready signed release are separate.
The former records exact reviewed source, explicitly accepted local trust,
working flows and recovery within its measured scope. It must not be relabeled
production/customer ready without the independent release, signing and native
distribution acceptance gates.

All selected products must pass a dated, exact-source on-Mac acceptance matrix:

- Correct native platform/toolchain, delivered-byte integrity and trust checks.
- Supported dependencies, explicit local/online mode and matching API base paths.
- Every navigation destination opens the intended product with correct access.
- Existing records survive save/reload and scoped backup/recovery checks.
- Nucleus exact-byte roundtrip and retained, independently checked governance.
- SpiderClaw and LSOA authorized/denied operations, terminal results, revocation
  and stop behavior; no unsupported containment claims.
- Optional devices qualify separately; absence does not invent presence.
- Authorized restart/reboot, retained evidence, startup ownership and recovery.
- Separately executed model training/evaluation if included; drafts are not weights.

Cloud tests, health labels, source inventory and architecture diagrams do not
satisfy this matrix. Preserve blocked/failed/unverified rows. The baseline may
be accepted only for the explicitly measured scope; it is not certification,
proof of closed-vendor internals, or automatic mission authority.

Related maintained procedures: `scripts/offline/mac-nucleus-production-installation.md`
and `docs/offline-edition/LSOA_GOVERNED_SKILLS_AND_TRAINING.md`.
