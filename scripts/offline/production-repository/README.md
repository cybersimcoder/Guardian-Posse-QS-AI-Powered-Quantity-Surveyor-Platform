# Guardian Posse Sovereign Production Source

> **Installation-source distinction:** the current Hub operator procedure selects
> `cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`,
> protected `master`. Start with
> [GP-OPS-001](../../../docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md).
> The separate export repository described below is not a substitute installation
> baseline. This document describes export tooling, not another operator sequence.

Intended production release-source repository: `cybersimcoder/guardian-posse-hub-nucleus-production`,
branch `main`. The fresh repository's initial source enters through a reviewed
pull request; its metadata-only bootstrap is not the runnable source. Changes enter through reviewed pull requests; a source merge is
not release promotion or authority to modify a running Mac or Pi.

The verified predecessor snapshot and its qualification runs are recorded in
`docs/offline-edition/production-source-provenance.json`. This is a fresh source
history, not a transfer of operational state or a claim of shared Git ancestry.
The predecessor repository is retained unchanged.

Private release-source candidate for the native Mac Hub, Nucleus compression,
PCM governance and the optional, independently enrolled Sovereign Pi 1.

**This repository is not a production-acceptance certificate.**
The source manifest lists exact exported bytes and unresolved release gates.
Additional application source may remain because the Hub shares a monorepo and
API; inclusion does not establish that those applications are qualified.

## Source and build

Use Node 22 and pnpm 10.26.1. Install frozen dependencies with dependency scripts
and workspace hooks disabled. Do not provide application credentials to build
jobs. The maintained CI template at
`scripts/offline/production-repository/source-gates.workflow.yml` is review-only,
exported as `.github/workflows/production-source.yml` only with the explicit
`--include-workflow` export option and reviewed workflow write permission.
Verify the actual Actions run for the selected commit, not the template's
presence. A source snapshot does not establish that CI ran.

CI verifies the downloaded inventory, builds the SDK before API imports,
qualifies offline/hosted authorization and loopback Nucleus software paths,
runs PostgreSQL governance tests in a disposable cluster, checks types and the
existing security policy, and runs `build:sovereign-source`: the same guarded
compile stages used by the full release build, without claiming delivered
component media or updating the release manifest.
Successful CI retains a source archive and **Linux build candidate** as an
Actions download. Neither is a signed Mac/Pi installer or physical acceptance.
Its separate build inventory binds the built files to the source inventory and
commit. `build:sovereign-release` still requires all exact declared component
archives and the full delivered-byte trust root. A source-only checkout cannot
pass that release gate without independently provided qualified release media;
do not omit it from native installation or release promotion.

## Download and verify

Clone the private repository using your authorized GitHub login into a new,
unoccupied directory. Select the reviewed immutable commit, then run:

```sh
node scripts/offline/production-repository/verify-source.mjs .
pnpm install --frozen-lockfile --ignore-scripts --config.ignore-pnpmfile=true
```

Do not initialize identities, change services or run an installer as part of
source verification. Source SHA-256 inventories detect byte drift; they are
not independent release signatures. For a retained Actions source archive,
verify its SHA256SUMS and the inventory after extraction. Keep GitHub's exact
commit and run identity with the download.

An offline dependency installation requires a separately staged, exact-version
pnpm store for the target OS/architecture. A network-free test or a Linux store
does not prove a Mac/Pi can install offline. Hosted connectors need their own
authorized credentials and live acceptance; CI fixtures do not grant access.

The maintained installation procedure is
`scripts/offline/mac-nucleus-production-installation.md`.
The local-authority path must preserve hosted SSO without requiring Clerk for
supported native offline operations. Anonymous access remains denied.

The source inventory excludes the original Git history, customer uploads,
private agent memory, environment/key files, operational custody stores,
compiled installers and historical release receipts. Its content checks are
heuristics, not a substitute for an independent secret/security review.

## Production acceptance

Before a customer deployment:

1. Review the immutable repository commit and complete source inventory.
2. Pass applicable source tests, dependency/security checks and a clean build.
3. Produce and independently verify exact-byte signed release media for the
   intended architecture; do not distribute cloud-built x64 media as ARM64 Pi
   installers. Complete applicable Mac signing/notarization.
4. Preserve existing identities and evidence, establish accepted recovery, and
   qualify on isolated target hardware before authorizing cutover.
5. Witness real authorized telemetry through encoder and decoder, byte-for-byte
   restoration, and retained scope-bound PCM/governance disposition.
6. Measure raw, encoded, full payload and transport costs separately. Expansion
   is a valid result; roundtrip correctness is not bandwidth savings.
7. Qualify SpiderClaw supervision and its governed evidence connection. Optional
   Pi 1 requires its own identity, freshness and role acceptance.

NC2 is the supported lossless baseline. Full Codebook activation requires its
separate signature, review and workload gates. Never generate substitute
authority keys or activate an unsigned candidate.

Publishing the hosted application, pushing GitHub source and updating the Mac
are separate actions. A Git pull alone neither rebuilds nor configures a running
installation. No default-branch push authorizes changes to equipment.
