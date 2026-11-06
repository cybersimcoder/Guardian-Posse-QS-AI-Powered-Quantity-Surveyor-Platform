---
name: Effective pnpm security policy
description: Override precedence and complete manifest inventories for isolated release dependency qualification
---

When both policy locations exist, this project's qualified pnpm 10.26.1 runtime takes the
root package.json pnpm.overrides as the effective override table. Adding fixes
only to pnpm-workspace.yaml can leave vulnerable locked resolutions unchanged.

**Why:** An isolated release install accepted workspace-YAML overrides without
changing the affected versions; adding them to the existing root override table
updated the lockfile and cleared the targeted audit findings.

**How to apply:** Inspect the effective lockfile override table after resolution,
preserve existing compatibility overrides, and run the actual audit. Policy text
or a successful install alone is not evidence that a security patch took effect.

Catalog-backed dependencies also need their catalog minimum advanced when a
security patch is required; a range-selector override alone can leave the old
catalog resolution installed.

**Why:** A security-qualified override table can coexist with unchanged catalog
importers. The installed package and resulting lockfile, not selector text, are
the evidence that remediation applied.

**How to apply:** Check catalog entries as well as overrides, then confirm the
resolved version and rescan before reporting an advisory cleared.

This precedence observation is version-scoped. A native pnpm warning that the
root manifest settings are ignored invalidates the assumption for that binary.

**Why:** The Mac operator supplied an ignored-root-settings warning, while the
qualified workspace runtime did not emit it. Identical source can select
different dependency policies with a different package-manager runtime.

**How to apply:** Confirm the actual version and effective settings before any
installation. Preserve the working qualified toolchain; never drop root
overrides merely to silence warnings. Terminal warnings are not a witness
result when the command redirects its JSON output into a file.

An isolated workspace dependency calculation needs every applicable workspace
manifest, including packages absent from the lockfile's importer list.

**Why:** Dependency-free libraries may have no importer entry but are still
required by workspace links. Importer-only staging failed package discovery.

**How to apply:** Inventory manifests using the verified release tree and the
workspace patterns. Reuse local manifest bytes only after their Git blob hashes
match that release; do not mix a divergent workspace into release qualification.

Treat the pnpm advisory gate and the platform dependency scanner as independent
checks. A clean result from one does not clear findings reported by the other.

**Why:** The platform's OSV-backed scan found high-severity ZIP-library
vulnerabilities that pnpm audit did not report, even with the same lockfile.

**How to apply:** For dependency-security reconciliation, verify both results
after remediation. Preserve the existing gate and waiver policy; do not refresh
the baseline merely to obtain a passing result. Distinguish dependency clearance
from full-workspace test, release-integrity, and native-installation acceptance.

Advisory output may show only one representative dependency path. Removing that
path can expose another consumer of the same vulnerable locked version.

**Why:** Scoped parent fixes initially left additional compiler, documentation
and packaging consumers behind the audit's representative path.

**How to apply:** Inventory every lockfile consumer of the affected version
before selecting overrides; prefer compatible parent updates, preserve the
release-age waiting period, and verify actual consumer resolutions and both
advisory feeds after installation. Do not exempt a fresh release merely because
it is newest when an older mature patched release exists.
