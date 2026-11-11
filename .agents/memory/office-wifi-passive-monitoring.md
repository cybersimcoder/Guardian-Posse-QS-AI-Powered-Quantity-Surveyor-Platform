---
name: Office monitoring and retained Pi1 DHCP
description: Initial passive-office scope, evidence limits, and the explicit decision to retain existing Pi1 DHCP for infrastructure review.
---

The initial office-monitoring scope was non-disruptive observation of the existing router and Wi-Fi, rather than making the Pi the gateway/firewall. The 50-user figure is an average planning target, not an observed concurrent-client count or a qualified capacity claim. The retained-Pi1 decision below is an explicit exception to treating all deployments as passive-only.

**Why:** A passive Pi cannot enforce routing, guest isolation, RF coverage, or AP client capacity. The router/AP models and read-only telemetry method were not supplied, so real Wi-Fi measurements and a continuous Pi-to-Hub connection have not been established.

**How to apply:** Keep office profiles explicitly operator-entered. An owner-selected node link is not location evidence; only a fresh accepted receipt from an active Sovereign signing key carrying the exact Home ID can show that the Pi claims to report for that office. Even that signed claim does not independently prove its physical LAN position or Hub connectivity. Measured Wi-Fi clients still require an authorized read-only AP/controller source. Never substitute enrollment, an old signed receipt, a private-network address, or a green configuration record for operational proof.

Retain the existing Sovereign Pi1 DHCP service and review it as intentional
network infrastructure. Do not disable it or migrate it to passive-only as part
of a cybersecurity or Zo/SpiderClaw upgrade.

**Why:** On 2026-10-20, after reviewing the reported DHCP configuration and
managed-Wi-Fi topology, the operator explicitly selected “Retain DHCP and review
it as intentional network infrastructure.”

**How to apply:** Review lease authority, stable server addressing, pool
exclusions, advertised gateway/DNS, dependencies and recovery without changing
the live network. Retention is not qualification or approval of the current
configuration. Any corrective network change needs separate informed approval;
Zo integration does not gain network-control authority.