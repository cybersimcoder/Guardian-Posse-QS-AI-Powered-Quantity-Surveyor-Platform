---
name: MINT home-network product boundary
description: Release and support claims for the first Guardian Posse Home Networking / MINT Layer 3 product candidate.
---

Guardian Posse Home Networking / MINT Layer 3 remains a pilot candidate, not customer-ready, qualified, or sellable. The initial hardware candidate is Raspberry Pi 5 with at least 8 GB RAM, 64 GB A2 microSD, official 27 W power, Linux aarch64, and Ethernet-first networking.

**Why:** Existing MINT components, telemetry, receipts, and package artifacts prove bounded code paths and operational observations, not clean-hardware qualification or a recoverable production release.

**How to apply:** Fail closed on unsupported hardware, platforms, network modes, unsigned or source-preview media, missing digests, and OT/industrial use. Heartbeats and receipts never promote release readiness or sellability.

Do not describe the separately flashed Home Networking appliance image as an installable add-on for an already-enrolled Sovereign Pi1. Passive monitoring on that Pi needs a distinct, identity-preserving, non-destructive installation and rollback path.

**Why:** Flashing the appliance image replaces the existing Pi installation; router connection and a signed office claim prove neither full network visibility nor safe coexistence with current Pi1 services.

**How to apply:** Answer in-place-install questions explicitly before offering an image flash. Keep network client/RF/traffic measurements unavailable without an authorized router/AP integration or separately qualified sensor.

The passive Pi1 diagnostics add-on is local-only until its measurements have a reviewed signed-payload contract and separately authenticated release path; the existing Pi fleet key/agent must not be silently replaced to add monitoring.

**Why:** A locally generated host report is not a signed Hub observation, and source-tree installation plus simulated systemd tests do not establish product qualification or device identity continuity on hardware.

**How to apply:** Keep the Pi Fleet UI limited to evidence the Hub actually verifies. Require signed/versioned media, on-device reboot/rollback tests and independent approval before suggesting customer installation. Nominal Pi 5 RAM/card sizes can report fewer usable bytes than their marketed capacities; never require exactly the marketed byte count as a sensor check.

Qualification uses 17 independently evaluated gates. Evidence must be explicitly verified, SHA-256-bound, dated, issuer-identified, and reviewer-identified; independent gates reject same-party review, and pilots must prove 30/90-day duration.

For the Mac mini Hub/Pi1 home-network setup, the operator requires SpiderClaw
or LSOA to gather evidence into the evidence collection before actual iDMZ,
firewall and three-VLAN enforcement. Monitoring or advertised capability is
not an acceptable substitute for that requested outcome.

**Why:** The operator explicitly asked for evidence retained as a backup first,
then the actual controls claimed by the product.

**How to apply:** Keep owner-scoped evidence snapshots separate from protected,
restorable router/switch/firewall configuration backups. Establish hardware
capability and recovery access before an exact-target approved change. Preserve
the existing Pi1 installation; do not flash a different appliance or reroute
the working LAN merely to demonstrate enforcement.