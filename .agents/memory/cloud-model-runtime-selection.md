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
