# Guardian Posse Sovereign Production Source

Private release-source candidate for the native Mac Hub, Nucleus compression,
PCM governance and the optional, independently enrolled Sovereign Pi 1.

**This repository is not a production-acceptance certificate.**
The source manifest lists exact exported bytes and unresolved release gates.
Additional application source may remain because the Hub shares a monorepo and
API; inclusion does not establish that those applications are qualified.

## Source and build

Use Node 22 and pnpm 10.26.1. Install frozen dependencies with dependency scripts
and workspace hooks disabled. Do not provide application credentials to build
jobs. The CI template at
`scripts/offline/production-repository/source-gates.workflow.yml` is review-only,
not enabled automation. Its intended checks are source regressions and the
maintained Sovereign build; neither executes a host installer. Enabling it
requires reviewed GitHub workflow write permission. A source snapshot does not
establish that CI ran.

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
