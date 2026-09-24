---
name: Office Wi-Fi passive monitoring
description: Approved topology and evidence boundary for the small-office Home Networking experience.
---

The user chose for the Sovereign Pi to monitor the existing router and Wi-Fi non-disruptively, rather than act as the gateway/firewall. The 50-user figure is an average planning target, not an observed concurrent-client count or a qualified capacity claim.

**Why:** A passive Pi cannot enforce routing, guest isolation, RF coverage, or AP client capacity. The router/AP models and read-only telemetry method were not supplied, so real Wi-Fi measurements and a continuous Pi-to-Hub connection have not been established.

**How to apply:** Keep office profiles explicitly operator-entered. An owner-selected node link is not location evidence; only a fresh accepted receipt from an active Sovereign signing key carrying the exact Home ID can show that the Pi claims to report for that office. Even that signed claim does not independently prove its physical LAN position or Hub connectivity. Measured Wi-Fi clients still require an authorized read-only AP/controller source. Never substitute enrollment, an old signed receipt, a private-network address, or a green configuration record for operational proof.