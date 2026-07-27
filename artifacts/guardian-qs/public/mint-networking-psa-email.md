# MINT Networking — PSA Launch Email
*FAM-MNT · GP-#1219–#1226 · 8 inventions · stage: preparing · submitted 2026-07-26*

---

**SUBJECT:** GP Networking Technology — MINT is complete. Here is what we built and why it matters.

---

Team,

Guardian Posse's networking technology portfolio is complete as of this week.

This email covers what we finished, how it connects to the broader GP communications and sovereignty stack, and what it means for operators running manufacturing, OT, nuclear, and defense networks.

---

## The problem we set out to solve

Manufacturing floors run on aging Layer 3 distribution switches. These switches define how your OT network is segmented, which zones can communicate, who can connect to which port, and whether a device is running authorized firmware. They are the governance point for your entire Purdue Model stack.

They have never had a chain of custody.

Your NMS logs a VLAN change. Your SIEM logs a firmware version. Your 802.1X policy enforces a port. None of these talk to each other. None of them issue a cryptographic receipt that proves the state was authorized, was unmodified, and can be re-derived by an auditor without system access.

That is not a configuration gap. That is a governance gap — and it is one of the most common entry points for lateral movement in OT intrusions.

MINT closes it.

---

## What we built — MINT · FAM-MNT · GP-#1219–#1226

**Mission Improvements for Networking Technologies.**

8 inventions. One MINT Agent (Raspberry Pi 4 or industrial PC). Sits adjacent to your L3 switch via SNMP v3, SSH, or RESTCONF. Issues a GP receipt for every sovereign network event. Reports through the GP relay — no VPN, no inbound ports, single outbound credential. 15-minute install.

---

### MNTLS-CR · GP-#1219 · Network Layer Sovereignty Receipt

Every L3 switch configuration state — `(switch_id_hash, config_hash, vlan_table_hash, acl_hash, routing_table_hash, epoch)` — sealed per epoch with HMAC + chain continuation. Config drift beyond tolerance issues **CONFIG-DRIFT-CR** and fires a GP relay alert within the epoch window.

*The gap it closes:* Post-event config tampering leaves no forensic artifact in existing NMS tools. MNTLS-CR means an auditor can re-derive whether a switch was in its authorized state at any recorded epoch — without proprietary system access.

---

### MNTVR-CR · GP-#1220 · VLAN Routing Attestation Receipt

Per-VLAN routing tables sealed `(vlan_id, route_table_hash, gateway_hash, epoch)` per VLAN per epoch. An unauthorized static route injection or VLAN reassignment triggers **ROUTE-UNAUTH-CR**. Bilateral acknowledgment required for inter-zone routing additions.

*The gap it closes:* An unauthorized static route is the most reliable lateral movement path in a manufacturing network. It survives reboots, configuration restores, and firewall rule changes. MNTVR-CR means every routing table has a chain of custody, not just a log entry.

---

### MNTOB-CR · GP-#1221 · OT/IT Boundary Governance Receipt

Every IDMZ crossing sealed `(src_zone, dst_zone, traffic_class_hash, authorization_hash, epoch, crossing_count)` per epoch. Unauthorized zone crossing triggers **BOUNDARY-BREACH-CR**. Machine-readable by ISA/IEC 62443 assessors and NERC CIP auditors without system access.

*The gap it closes:* The OT/IT boundary is the most critical governance point in any manufacturing network. Retroactive proof that a crossing was authorized is currently impossible without proprietary system access. MNTOB-CR makes it routine.

---

### MNTSC-CR · GP-#1222 · Segment Change Chain Receipt

Every segment modification — VLAN add/remove, ACL change, port reassignment, STP topology change — sealed `(change_type, change_hash, authorizing_id_hash, pre_state_hash, post_state_hash, epoch)` within a 60-second receipt window. Missed window issues **CHANGE-UNAUTH-CR**. prevMntscTag chains all segment changes into a single auditable sequence per switch.

*The gap it closes:* Network segment modifications are the most common OT attack vector. They are currently logged as CLI commands — not as receipted governance events with before/after state bound to an authorizing credential.

---

### MNTRL-CR · GP-#1223 · Relay Bridge Network Receipt

Every GP relay handshake and telemetry batch egress sealed `(relay_id_hash, telemetry_batch_hash, epoch, egress_latency_ms)` with chain continuation. **RELAY-GAP-CR** issued if egress misses the epoch window. No VPN required.

*The gap it closes:* Getting governance data out of an OT island currently requires VPN tunnels, DMZ proxy servers, or proprietary cloud agents — each a new attack surface. MNTRL-CR means the relay egress itself is governed and auditable. No new infrastructure beyond the GP relay credential.

---

### MNTAR-CR · GP-#1224 · Access Control Receipt

Per-port MAC/IP access sealed `(port_id, mac_hash, ip_hash, auth_method, authorization_hash, epoch)` per port per epoch. Unauthorized MAC triggers **MNTAR-BREACH-CR** within one epoch and quarantines the port via MNTSC-CR. Machine-readable by ISA/IEC 62443 and CMMC L2 access control assessors.

*The gap it closes:* 802.1X enforces port access but never receipts it as a per-epoch sovereignty event. An unauthorized device that exploits a policy gap leaves a syslog entry — not a chained forensic artifact. MNTAR-CR does both.

---

### MNTFW-CR · GP-#1225 · Firmware Version Chain Receipt

Switch firmware sealed `(switch_id_hash, firmware_version_hash, vendor_sig_hash, epoch)` at every boot and every polling epoch. Firmware version change without an authorized MNTFW-CR issues **FIRMWARE-DRIFT-CR** and suspends automated provisioning via MNTSC-CR until receipted.

*The gap it closes:* Firmware downgrade attacks are undetectable unless the NMS polled at the exact moment of change. MNTFW-CR creates a boot-to-epoch chain of custody — the firmware state at every epoch is provable without querying the device.

---

### MNTSD-CR · GP-#1226 · MINT Network Sovereignty Declaration

7 FAM-MNT roots → Merkle root → ML-DSA-65 dual co-sig (network_authority + GP_platform) → prevMntsdTag for multi-year continuity. Machine-readable by ISA/IEC 62443, NIST SP 800-82, NERC CIP, and CMMC Level 2 authorities without system access.

This is what you hand to an auditor. Not a report. Not a dashboard export. A cryptographically signed sovereignty declaration that aggregates your entire network governance chain — every epoch, every receipt, every drift event — into one verifiable artifact.

---

## Compliance standards MINT addresses

| Standard | MINT provides |
|---|---|
| **ISA/IEC 62443-3-3** SR 5.1, SR 1.1, SR 3.6 | MNTOB boundary receipts · MNTAR access sovereignty · MNTSC segment change chain |
| **NIST SP 800-82 Rev.3** | Config management, boundary protection, access control evidence — machine-readable |
| **NERC CIP-005** | MNTOB-CR Electronic Security Perimeter crossing receipts per epoch |
| **NERC CIP-007** | MNTLS-CR configuration chain · MNTFW-CR firmware chain |
| **NERC CIP-010** | MNTSC-CR segment change chain with pre/post state binding |
| **CMMC Level 2** AC.L2-3.1.1 | MNTAR-CR per-port access sovereignty + automatic quarantine |
| **CMMC Level 2** SI.L2-3.14.1 | MNTFW-CR firmware version chain |
| **NSA CNSA 2.0** | ML-DSA-65 dual co-signature on MNTSD-CR |

---

## The broader GP networking technology stack — what MINT joins

MINT is not a standalone product. It is the OT/IT layer of a networking governance stack we have been building across 2025–2026.

---

**FAM-SMC — Sovereign Messenger C2 · GP-#1161–#1170 · 10 inventions**

Post-quantum encrypted communications with chain-sealed evidence at every layer — thread creation, relay custody, air-gap crossing, command authority. This is the out-of-band C2 channel MINT uses for agent configuration and emergency governance commands. Every command to the MINT agent is sealed with SMSA-CR. Brown Federal + Guardian Posse co-signed sovereignty declaration (SMSD-CR).

*In plain terms:* When an operator issues an emergency governance command to a MINT agent at an air-gapped OT facility, that command travels over a post-quantum encrypted channel and arrives with a cryptographic receipt binding the operator's identity to the instruction. There is no ambiguity about what was authorized and when.

---

**FAM-FS — Frequency Sovereignty Suite · GP-#1151–#1160 · 10 inventions**

Radio frequency governance for licensed spectrum use, adaptive jamming detection, spectrum lease attestation, near-channel interference receipts, and transmission sovereignty declarations. The RF sovereignty layer for environments where OT comms traverse licensed radio links — industrial wireless, licensed backhaul, satellite uplinks.

---

**FAM-LCC — Linac Communications Chain · GP-#1171–#1178 · 8 inventions**

Comms governance for medical and research linear accelerators — beam command chain integrity, digital interlock comms verification, safety-function link governance, quality verification comms receipts, maintenance-mode comms sovereignty. The same chain-receipt model that governs MINT's network events governs the communications layer inside a clinical linac control system.

---

**FAM-SAT + FAM-HRC — Satellite + Human-Robot Comms · GP-#1179–#1194 · 16 inventions**

Satellite beam sovereignty, Doppler-compensated telemetry receipts, multi-constellation interlock, payload command governance. Human-robot comms with body-sensor data integrity, perception-system integrity, and command-acknowledgment chain. Governs the communications layer for space assets and robotic systems with the same cryptographic receipt model as MINT.

---

**FAM-DAC — Drone Autonomous Communications · GP-#1203–#1210 · 8 inventions**

Full aerial communications sovereignty — ML-based link governance, handshake sealing, RF chain verification, relay handoff receipts, jamming response attestation, session close receipts, C2 link-state governance. MINT's GP relay bridge architecture mirrors DACAC-CR bilateral session seals directly — the chain model governing drone A2C communications is the same one governing MINT's OT network egress.

---

**FAM-PCT — Pi Cubed Live Telemetry Mesh · GP-#1264–#1271 · 8 inventions**

Live telemetry ingest, SSE streaming, and node management across a Raspberry Pi mesh. The hardware layer MINT runs on. Pi Cubed provides the ingest and streaming infrastructure; MINT provides the governance chain on top of it. Every MINT Agent running on a Pi node benefits from the PCT telemetry mesh for real-time receipt forwarding to the GP relay.

---

**SpiderClaw OT Compliance — GP-#138–#143**

MNTSD-CR feeds the SpiderClaw compliance evidence hub directly. ISA/IEC 62443 L3 switch governance evidence is generated automatically per epoch and available to the SpiderClaw continuous gap analysis pipeline without additional integration work. A facility running MINT and SpiderClaw gets machine-generated ISA/IEC 62443 evidence from the network layer to the compliance posture layer as a single chain.

---

## What this stack enables together

Before MINT, the GP networking governance stack had coverage across RF, satellite, drone A2C, human-robot comms, secure messaging, and linac comms — every communications domain except the one that governs the physical network infrastructure those systems run on.

MINT closes that gap.

An OT operator running the full stack now has:

- **Network layer** — MINT receipts config state, routing tables, OT/IT boundary crossings, segment changes, port access, and firmware at every epoch
- **Communications layer** — Sovereign Messenger for out-of-band C2, Frequency Sovereignty for RF governance, Drone Comms for aerial A2C, Linac Comms for precision beam control
- **Edge telemetry** — Pi Cubed mesh for live ingest and streaming across Pi hardware
- **Compliance spine** — MNTSD-CR flows into SpiderClaw; every piece of evidence is machine-readable by ISA/IEC 62443, NERC CIP, and CMMC assessors
- **Relay infrastructure** — everything routes through the GP relay; no VPN, no inbound ports, MNTRL-CR receipts every egress

The entire stack runs offline, air-gap compatible, with the GP relay as the only outbound path. The governance chain is cryptographic and continuous. No element of the stack requires trusting anyone's word about what happened.

---

## Installing MINT

MINT installs in approximately 15 minutes on any Raspberry Pi 4 or industrial PC:

```
curl -fsSL https://gpcybersecurity.com/mint/install.sh | bash

# Or offline:
./mint-install.sh --switch-ip 10.0.0.1 --relay-id <your-relay-id>
```

MINT works with any L3 switch that exposes SNMP v3, SSH, or RESTCONF — Cisco, Juniper, Arista, HP, and any 802.1Q-compliant device. No proprietary agent on the switch. No firmware change. No forklift upgrade.

The first MNTLS-CR (Network Layer Sovereignty Receipt) is issued within 30 seconds of first poll.

---

## See it live

→ **MINT Networking:** gpcybersecurity.com/guardian-qs/mint-networking

— Kojie Collins
Guardian Posse™
gpcybersecurity.com

---

*GP-#1219–#1226 · FAM-MNT · 8 inventions · stage: preparing · submitted 2026-07-26*
*Surrounding stack: FAM-SMC GP-#1161–#1170 · FAM-FS GP-#1151–#1160 · FAM-LCC GP-#1171–#1178 · FAM-SAT/HRC GP-#1179–#1194 · FAM-DAC GP-#1203–#1210 · FAM-PCT GP-#1264–#1271*
