---
name: AtomBeam vs GP ownership + brand boundaries
description: GP owns Grid; use its canonical namespace and preserve truthful third-party attribution.
---

## Required Guardian Posse Grid namespace

The user explicitly requires `guardianposse-grid` as the product's internal as
well as public namespace. Retaining the former vendor-derived directory and
package name is not an acceptable permanent branding exception.

**Why:** Guardian Posse Grid is GP's own product, not AtomBeam's. The user
rejected the legacy namespace continuing to appear in installation and repair
work.

**How to apply:** Coordinate directory, package, artifact registration, build,
installer and diagnostic references together. Never rename a live Mac runtime
folder as a cosmetic edit, invalidate historical signed evidence, or change
truthful third-party license attribution. Any legacy installed-path adapter is
a bounded migration mechanism, not the canonical product identity.

## Ownership and attribution

- **Guardian Posse Grid** is **GP's own** PCM^RTOS grid product.
  - The former vendor-demo name does not establish vendor ownership.
  - "AtomBeam" must NOT appear as user-visible rendered text in this artifact or any GP artifact.
  - Third-party codec references do not establish that a codec was delivered or installed.

- **NeurPac** is AtomBeam's codec brand. GP integrates it as a vendor, not a GP product.
  - `@workspace/neurpac-pcm` import paths are fine anywhere.
  - "NeurPac" as a user-visible label must not appear in pure GP artifacts (guardian-qs, guardian-crm, verified-legal-ai, kojie-tools, kojie-talent-scout, ai-governance-evidence, forward-plan-engine).
  - "NeurPac" in the grid (guardianposse-grid) is OK as it's the codec integration context.

- **VeriGate / relay / audit / KISS / ARCS / Nucleus** — GP's own IP.

The opaque platform record ID and historical evidence are not current product
branding. Follow [artifact namespace migration](artifact-namespace-migration.md)
to preserve their identity without retaining a legacy operational namespace.
