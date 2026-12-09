---
name: Release and source promotion
description: Topic pointers for dependency compatibility, source-control access, installer bytes, signatures and native release qualification.
---

- [Production readiness validation](production-readiness-validation.md) — bootstrap versus Express readiness and mailparser/linkify-it compatibility.
- [SovereignPi ARM64 release boundary](sovereignpi-arm64-release-boundary.md) — an x64 archive is not an ARM64 Pi installer.
- [Package delivery proof scope](package-delivery-proof-scope.md) — hash actual delivered bytes and prove each selected component activation.
- [Sovereign release integrity generation](sovereign-release-integrity-generation.md) — regenerate the complete delivered-file trust root after builds.
- [Release dependency link custody](release-dependency-link-custody.md) — package-manager success does not prove offline relocation; verify actual link confinement.
- [Secure API generator upgrades](secure-api-generator-upgrades.md) — mature patched dependencies, explicitly selected Zod major and normalized generated output.
- [Cross-platform release signing](cross-platform-release-signing.md) — OS, payload and evidence signatures remain separate authorities.
- [Static archive delivery encoding](static-archive-delivery-encoding.md) — preserve checksum-bound bytes through preview transport.
- [GP_RTOS release signing boundary](gp-rtos-release-signing-boundary.md) — verify detached signatures against independently pinned keys before execution.
- [VeriGate immutable release publication](verigate-immutable-release-publication.md) — verify all companions before atomic publication.
- [GitHub baseline sync safety](github-baseline-sync-safety.md) — verify live remote state; never force from stale tracking refs.
- [Git provider connection boundary](git-provider-connection-boundary.md) — connection metadata, Git access and redirected log storage are separate.
- [Effective pnpm security policy](pnpm-effective-security-policy.md) — verify effective override precedence and isolated-release manifests.
- [tar 8 and node-gyp](tar8-node-gyp-compat.md) — tar 8 extract needs `input`; node-gyp is patched; check stream-style consumers before tar majors.
- [Release build profile evidence](release-build-profile-evidence.md) — successful builds do not establish a unique timeout cause or native acceptance.
- [Native handoff container identity](native-handoff-container-identity.md) — downloaded ZIP identity differs from pinned tar and delivered member bytes.
- [Native test temporary storage](native-test-temporary-storage.md) — temp-volume capacity and ancestor workspace discovery affect fixtures.
- [Retained build recovery](retained-build-recovery-boundary.md) — automatic cache-preserving retries stop before compiler-phase recovery; later phases need separate evidence.
