---
name: Cloud model runtime selection
description: Keep cloud assistant presentation aligned with configured runtime and existing account authentication.
---

Choose hosted versus installed-local assistant presentation from the configured
runtime/authentication mode, not a loopback/LAN hostname heuristic.

**Why:** Preview capture and gateways can present the hosted application through
a local proxy address. Treating that address as an installed Hub hid the cloud
model and displayed native-only setup instructions.

**How to apply:** Keep network-destination helpers separate from runtime-mode
selection. Preserve explicit native-local mode even when optional cloud keys
exist. Authenticated assistant interfaces on otherwise public routes must mount
the existing account provider; a presentation context never supplies identity
or device authority.

Do not treat adding inference records as permission to export automatically
assembled project/document sources to hosted models. Account authorization and
non-CUI cloud-processing approval are separate decisions; keep native/local
processing available without requiring cloud consent.

**Why:** The project-document recording work was explicitly scoped to preserve
ownership and avoid automatically sending local/CUI evidence to cloud models.
Existing provider calls do not establish blanket approval for future sources.

**How to apply:** Qualify the adapter's source admission independently of its
receipt. A source-review response or recorded receipt is not proof that every
legacy screen has a consent interface, nor permission to fabricate approval.
