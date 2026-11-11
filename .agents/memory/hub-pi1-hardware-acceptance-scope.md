---
name: Hub and Pi 1 hardware acceptance scope
description: Operator-selected topology for hardware verification, distinct from broader fleet and commercial release scope.
---

The operator selected the architecture graphic as the hardware-verification target: Guardian Posse Hub Computer with Nucleus and integrated SpiderClaw, connected to Sovereign Pi 1 with GP_RTOS.

**Why:** On 2026-10-05 the operator explicitly said, “This is our target and scope, let's make our software ready and verified on hardware.” The request is to demonstrate operation on actual equipment, not suppress readiness warnings.

**How to apply:** Keep this acceptance effort focused on the Hub and Pi 1; do not expand it to Pi 2 or a separate SpiderClaw collector without approval. Distinguish qualification of the existing Linux POSIX proof package from a native GP_RTOS appliance. Source verification, remote publication, and an architecture graphic do not establish hardware acceptance. Preserve existing identities, keys, records, and recoverability while obtaining real target evidence.

The operator explicitly selected **Native GP_RTOS appliance**, not qualification
of the existing Linux POSIX proof package first, and confirmed that Mac and
Pi 1 terminals are available.

**Why:** Native hardware readiness is the requested product outcome; running the
simulator on ARM Linux would not fulfill that choice.

**How to apply:** Use operator-assisted bounded terminal collectors where direct
hardware access is unavailable. Establish the exact Pi board before choosing
the native port, and review separate-media boot and recovery before interrupting
the existing Sovereign Pi runtime.

Qualify the Mac Hub first, then address Pi 1.

**Why:** The operator explicitly requested all Hub work first rather than
making Mac qualification depend on immediate physical access to Pi 1.

**How to apply:** Keep Mac-only checks and acceptance independent of Pi
availability. Preserve the existing Pi installation and LAN configuration;
passing Hub gates does not establish the combined Hub–Pi topology.

For the next demonstration, the operator selected the previously Edge-designated
Mac mini as the **full Hub**, paired with Sovereign Pi 1. It should mirror the
working MacBook Pro's Nucleus, integrated SpiderClaw, PCM and VeriGate capabilities,
not clone the MacBook's device identity or overwrite its installation.

**Why:** The operator reported that the first demo went well and requested this
second physical topology on 2026-10-12. Reported demo success is not independently
inspected production acceptance. Operator-supplied read-only terminal output on
2026-10-13 identified Apple M4 Pro, 24 GiB memory and native ARM64 Node on the mini.
These are preparation observations, not independently authenticated hardware
acceptance. The selected-port probe was inconclusive; do not infer free ports.

**How to apply:** Keep this demo-role change separate from the standing MacBook
Hub baseline. Establish existing mini services before any cutover, preserve
independent keys and custody, and require fresh target-bound receipt evidence.

The operator confirmed an **existing GP Edge installation** on the mini and
identified the MacBook model only as “3.1,” not an exact size or quantization.

**Why:** A clean-install assumption would risk occupied services and existing
custody; a model-family label cannot establish memory requirements.

**How to apply:** Require read-only discovery and reviewed cutover before host
changes. Propose Llama 3.1 8B for the observed 24 GiB without silently switching
models, pulling weights, copying identities or treating sparse use as lower
loaded-model memory consumption.

For the selected Mac mini Hub–Pi 1 test setup, the operator intends to connect
the mini directly to a router LAN port and Pi1–SovereignPI through a small
switch uplinked to that router. The operator requests full operational
visibility, automatic restart recovery, and keep-running/get-running procedures.

**Why:** On 2026-10-13 the operator specified this physical wiring and availability
goal. It is a router-connected management LAN proposal, not permission to
renumber the separate static demonstration or MINT security links.

**How to apply:** Reuse the retained router/LAN information, verify actual wired
DHCP leases rather than assigning historical Wi-Fi addresses, and keep Pi 2
outside this scope. Clarify whether recovery must occur before user sign-in.
Do not equate an unmanaged switch with full traffic visibility or source
supervision settings with witnessed target restart acceptance.

The operator selected automatic full-Hub startup **after unlock and sign-in**
for this mini, not unattended pre-login recovery. Keep the desktop interface
optional and preserve FileVault.

**Why:** This was explicitly selected when distinguishing the installed
LaunchAgent policy from a separate headless boot design.

**How to apply:** Use the existing user-session supervisor; test reboot recovery
after sign-in on the mini. Do not add system-wide Hub boot services or automatic
login under this request.

For combined installation and verification, the operator selected **both Mac
Hubs first; qualify Pi 1 afterward**. Treat the MacBook and mini as the first
acceptance group, with separate identities and independent target observations.

**Why:** The operator explicitly chose this scope rather than requiring the two
Macs and Pi 1 to pass together.

**How to apply:** Keep Pi 1 outside the Mac-only acceptance gate without implying
Pi readiness. This does not authorize a working-runtime cutover, identity copying,
hardware installation or source publication; those remain separately reviewed.
