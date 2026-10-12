---
name: Effective pnpm security policy
description: Override precedence and complete manifest inventories for isolated release dependency qualification
---

When both policy locations exist, this project's pnpm 10 runtime takes the
root package.json pnpm.overrides as the effective override table. Adding fixes
only to pnpm-workspace.yaml can leave vulnerable locked resolutions unchanged.

**Why:** An isolated release install accepted workspace-YAML overrides without
changing the affected versions; adding them to the existing root override table
updated the lockfile and cleared the targeted audit findings.

**How to apply:** Inspect the effective lockfile override table after resolution,
preserve existing compatibility overrides, and run the actual audit. Policy text
or a successful install alone is not evidence that a security patch took effect.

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
