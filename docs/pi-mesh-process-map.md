# GP SovereignPi Mesh — Process Map
**v1.0 · 2026-08-05 · GP Hardware Intelligence Series**

---

## 1. Where the Codec Lives in a Data Center (and Why It Is NOT Per-Server)

### The core principle: bump-in-the-wire, not endpoint agent

The Nucleus codec (PCM-SIGNAL-Pi) compresses at the **network boundary**, not on individual servers. Personal user data at the application layer never passes through our stack — we operate below the server at the network fabric level.

```
DATA CENTER INTERIOR                                      OUTSIDE / WAN / PARTNER
─────────────────────────────────────────────            ─────────────────────────

 [Server A]──┐
 [Server B]──┤
 [Server C]──┤──[ToR Switch]──[Aggregation Switch]──[ENCODER Pi]──── WAN link ────[DECODER Pi]──destination
 [Server D]──┤                     │
 [Server E]──┘                     │
                            [MINT Pi]
                          (adjacent to switch,
                           SNMP/SSH/RESTCONF)
```

**ENCODER Pi** sits at the data center edge, just before your WAN hand-off point (BGP router, MPLS PE, or ISP hand-off).  
**DECODER Pi** sits at the destination — remote facility, partner data center, or cloud edge.  
**MINT Pi** sits adjacent to your Layer 3 aggregation or distribution switch — not in the traffic path, polling via SNMP v3 / SSH / RESTCONF.

All server traffic compresses transparently through the encoder without any configuration change on the servers themselves.

---

## 1a. Where the Hub Connects

The GP-HUB-Pi Pro connects to your **management network** — the same out-of-band VLAN used for switch SSH, SNMP, and remote administration. It is not in any traffic path.

```
MANAGEMENT NETWORK (out-of-band VLAN)
──────────────────────────────────────────────────────────────────

  [GP-HUB-Pi Pro] ──── management switch ──── L3 switch mgmt port
                    │                     └─── MINT-Pi  (SNMP/SSH)
                    │                     └─── CMMC-Pi
                    │                     └─── PostQuantum-Pi
                    │
                    └── outbound HTTPS only ── GP relay (gpcybersecurity.com)
                                                    │
                                                    ├── PCM-SIGNAL-Pi encoder (WAN edge VLAN)
                                                    ├── PCM-SIGNAL-Pi decoder (remote site)
                                                    └── PenTest-Pi (temporary, test VLAN)
```

**Rules:**
- **One outbound HTTPS port** on the management firewall — that is the only firewall rule the hub needs. No inbound.
- All Pi nodes phone home through the GP relay — they do not need L2 adjacency with the hub.
- Nodes on remote sites or different VLANs (encoder, decoder, field Pis) reach the hub via the relay, not directly.
- Hub serves install scripts to Pis joining on the same management LAN; remote Pis pull their scripts from the relay.
- Strict-segmentation environments: hub on the OOB management VLAN (typically 172.16.x.x or dedicated OOB range). MINT-Pi on the same management VLAN since it polls the switch management port. PCM-SIGNAL-Pi on the WAN-edge VLAN or physically in-line — reports to the relay independently.

---

## 1b. Using a MacBook Pro as the Hub

The hub software is Node.js (Guardian QS + API server). It runs identically on macOS / Apple Silicon. The macOS hub path is already validated (`scripts/offline/test-mac-hub-env.sh`).

**Advantages of M-series MacBook Pro over Pi hub:**
- AI components (log aggregation queries, pentest triage) run faster on unified memory
- Built-in battery = hub survives brief power events without a UPS
- Run the dashboard in a browser on the same machine while the hub serves
- Full macOS developer tooling available for script changes and debugging

**One difference:** macOS uses `launchd` instead of `systemd` for service persistence. Running `bash scripts/offline/install-mac-hub.sh` writes a LaunchAgent plist so the hub restarts automatically on reboot and after sleep — no operator intervention required.

**launchd service details:**

| Property | Value |
|---|---|
| Plist path | `~/Library/LaunchAgents/com.guardianposse.hub.plist` |
| Label | `com.guardianposse.hub` |
| `RunAtLoad` | `true` — hub starts immediately on login |
| `KeepAlive` | `true` — launchd restarts the hub if it exits for any reason |
| Logs | `/tmp/guardianposse-hub.log`, `/tmp/guardianposse-hub-err.log` |
| Remove | `bash scripts/offline/install-mac-hub.sh --remove-autostart` |

**What survives a sleep/reboot:**
- macOS sleep: launchd keeps the plist bootstrapped in `gui/<uid>` session. After wake, if the hub process exited (e.g. Postgres was unavailable), `KeepAlive` causes launchd to restart it automatically.
- Reboot: `RunAtLoad true` means launchd starts the hub as soon as the user logs in — no manual intervention.

**Dashboard badge:** the hub node panel shows a "macOS / launchd" badge (or "Linux / systemd" on Pi) sourced from `GET /api/hub/service-info`. This lets operators confirm at a glance that the persistence layer is correctly configured.

Connect via standard Ethernet to the management switch (or Wi-Fi if the management VLAN is accessible over Wi-Fi). Outbound HTTPS to the GP relay is the only port needed.

---

## 1c. Physical Cabling — Pi Nodes to Switch

All Pi nodes connect to the switch with standard **Cat5e or Cat6 patch cables** (RJ45). Pi 4 and Pi 5 have gigabit Ethernet on-board. Auto-MDIX is supported on both the Pi and all modern managed switches — no crossover cables required.

**Single-interface Pis (one cable each):**
MINT-Pi, CMMC-Pi, PostQuantum-Pi, PenTest-Pi, FPE-HARVEST-Pi, GP-HUB-Pi — each plugs into one switch port on the management VLAN.

**Dual-interface Pi — PCM-SIGNAL-Pi (encoder or decoder):**
The codec Pi is in-line between two network devices and needs two Ethernet interfaces:

```
[Aggregation Switch port] ── eth0 (built-in GbE) ──[PCM-SIGNAL-Pi]── eth1 (USB 3.0 GbE adapter) ── [WAN Router port]
```

The second interface is any USB 3.0 Gigabit Ethernet adapter (~$15, USB-C or USB-A). This is the same physical pattern as any WAN optimization appliance (Riverbed, Cisco WAAS). Traffic flows in on eth0 and out on eth1 after codec compression.

---

## 1d. Two Pis at the Same Switch — No Crossover Needed

If two Pi nodes are connected to the same switch, they use **standard patch cables** to the switch. They are already on the same L2 segment and will find each other via IP automatically — the mesh (FAM-PCT telemetry) operates at the IP layer.

```
[Switch]
  ├── port 1 ── [MINT-Pi]       standard patch cable
  └── port 2 ── [CMMC-Pi]       standard patch cable
                    ↕
             communicate via switch at IP layer — no direct cable needed
```

**When a crossover cable makes sense:**  
Only for a direct high-bandwidth pipeline between two Pis where you want to keep that traffic completely off the switch — for example, an encoder Pi feeding directly into a second-stage signal processor. For all normal mesh operations (governance receipts, heartbeats, relay sync) the switch is simpler and correct. Crossover adds complexity with no benefit for standard deployments.

---

## 2. Install Count Formula

You need **one encoder/decoder pair per major transit corridor**, not one per server.

| Scenario | Encoders | Decoders | Notes |
|---|---|---|---|
| Single data center ↔ single remote site | 1 | 1 | One pair on the WAN link |
| Data center ↔ 3 remote sites | 1 | 3 | One encoder at DC edge; one decoder at each remote |
| Two data centers with backup path | 2 | 2 | Primary + failover pair |
| Air-gapped OT island ↔ IT DMZ | 1 | 1 | Cross-IDMZ compression; pair with MNTOB-CR boundary receipt |
| Data center ↔ cloud (multi-region) | 1 | N | N = number of cloud egress regions |

**Rule:** Count your WAN paths, not your servers.

---

## 3. The Full SovereignPi Node Roster — What Each Pi Does

| SovereignPi Node | GP# | Role in the data center | Connects to |
|---|---|---|---|
| **GP-HUB-Pi Pro** | GP-#1848 | Fleet command hub — runs on your management network; every other Pi phones home here | All nodes via GP relay |
| **MINT-Pi Industrial** | GP-#1849 | Sits adjacent to L3 switch; polls SNMP v3/SSH/RESTCONF; issues governance receipts per epoch (60-second window) | Switch management port; GP relay egress |
| **PCM-SIGNAL-Pi** | GP-#1851 | Nucleus codec encoder OR decoder; bump-in-the-wire on WAN link | In-line between switch and WAN router |
| **PostQuantum-Pi** | GP-#1852 | ML-KEM-768 key vault + PQC channel for sensitive egress; lives at the data center edge or in the management enclave | Pairs with PCM-SIGNAL-Pi or standalone |
| **PenTest-Pi Elite** | GP-#1850 | Active engagement only; connects to target network segment during authorized test window; removed after engagement | Isolated test VLAN or temporary patch |
| **FPE-HARVEST-Pi** | GP-#1847 | Forward plan telemetry; harvests schedule/progress data from field sites | Field site network or project management API |
| **CMMC-Pi** | GP-#1853 | Continuous SpiderClaw compliance gap analysis; reads from MINT receipts + audit logs | Management network; SpiderClaw hub |

---

## 4. Typical Data Center Deployment — "Done" Looks Like This

**Physical:**
- 1× GP-HUB-Pi Pro on the management shelf (or rack-mounted in 1U enclosure)
- 1× MINT-Pi Industrial on a patch panel adjacent to the L3 aggregation switch
- 1× PCM-SIGNAL-Pi (encoder mode) in line between the aggregation switch and the WAN router
- 1× PostQuantum-Pi in the management enclave or security DMZ
- 1× CMMC-Pi on the management network
- Remote site: 1× PCM-SIGNAL-Pi (decoder mode) at the WAN ingress

**Software state when done:**
- Hub dashboard shows all nodes green with heartbeat <5 min
- Each Pi has an ARCS self-certification receipt on file
- MINT Pi is issuing MNTLS-CR sovereignty receipts every epoch
- Encoder shows active compression ratio (typically 2.8–3.4× for OT/log traffic)
- PostQuantum Pi shows ML-KEM-768 key pair initialized; PQKM-CR receipt on file
- CMMC Pi shows current posture score with green/amber/red gap status
- GP relay is the sole egress path — no VPN, no inbound firewall rules needed

**Compliance artifacts that exist when done:**
- MNTSD-CR: signed network sovereignty declaration (IEC 62443 / NERC CIP / CMMC L2 ready)
- NKSCV-CR: per-operation compression receipts (chain of custody for every compressed batch)
- PQKM-CR: post-quantum key manifest (FIPS 203/204 grounded)
- ARCS self-cert for each node (reachability + integrity chain)

---

## 5. Hot-Swap Process — Swapping Roles Without Cloning

### The key concept: **a Pi is a role, not a machine**

Each Pi's identity lives in its ARCS certificate and install receipt. The mesh tracks node IDs, not serial numbers. When you pull a Pi off the shelf and run its install script from the hub, it becomes that role. The old Pi's role goes offline when its heartbeat stops.

### Hot-swap procedure (e.g., PenTest-Pi → PostQuantum-Pi)

```
BEFORE SWAP                           AFTER SWAP
──────────────────────                ──────────────────────
HUB: node-42 = PenTest-Pi [ACTIVE]   HUB: node-42 = PenTest-Pi [OFFLINE, last heartbeat 4 min]
                                           node-47 = PostQuantum-Pi [ACTIVE, joined 2 min ago]
```

**Step-by-step:**

1. **Engagement complete** — confirm PenTest-Pi evidence export is done (PTIS-CR sovereign export receipt)
2. **Unplug PenTest-Pi** from the test VLAN. No shutdown command needed — the hub marks it offline when heartbeat lapses (default: 5-minute window)
3. **Connect PostQuantum-Pi** to the management network or security DMZ port
4. **From the hub Pi Deploy Center**, copy the PostQuantum-Pi install command (one curl line with your relay ID)
5. **Run the install on the new Pi** — the KISS installer (`nucleus-kiss-install.sh`) runs non-interactively, auto-generates a new node ID, emits an ARCS self-cert, and checks in to the hub within ~2 minutes
6. **Hub registers the new node** — PostQuantum-Pi appears in the node panel with its PQPI-CR attestation receipt
7. **Initialize PQC keys** via the Enclave page or API: `POST /api/projects/:id/enclave/keys/init` → PQKM-CR issued

No cloning. No SSH key copying. No IP configuration. The script does it all.

### What carries over vs. what does not

| Carries over | Does NOT carry over |
|---|---|
| Hub relay credential (in hub's DB) | PenTest-Pi's node ID and ARCS cert |
| Codebook (fetched from hub on install) | Any in-memory pentest session state |
| GP relay registration | Temporary VLAN access rules for the pentest |
| Compliance evidence already in the hub DB | The physical Pi itself |

### Shelf-spare rule

Keep at minimum one spare Pi loaded with the KISS base image (no role configured). Any role can be flashed in <15 minutes. The install script determines the role — the hardware is interchangeable. For roles that need GPIO or hardware security modules (PostQuantum-Pi uses the Pi's TPM slot if available), confirm the spare has compatible hardware before swapping into that role.

---

## 6. Mesh Behavior During a Swap

Pi nodes communicate peer-to-peer (FAM-MNT / FAM-PCT telemetry mesh). During the gap between unplug and new node joining:

- **MINT Pi, CMMC Pi, PCM-SIGNAL Pi** — unaffected; they operate independently and report through the relay
- **PostQuantum encrypted channels** — temporarily fall back to standard relay transport until the new PQ-Pi is up and keys are initialized (PQEP-CR lock policy controls this behavior)
- **Hub** — logs the gap; the ARCS heartbeat warning fires after the 5-minute lapse window (this is expected and correct behavior for a hot-swap)
- **Compliance posture** — the CMMC-Pi will flag the node-offline event as an audit entry; mark it as a planned maintenance window in the hub (Log Aggregation → Maintenance tab, LGMW-CR GP-#1884) to prevent a false POAM item. While the window is active, `node-offline` and `heartbeat-lapse` events are tagged `planned_maintenance: true` in the audit log and are excluded from the CMMC gap analysis — they appear in a separate "Maintenance-Excluded" section for full auditability. Once the replacement Pi is online, close the window from the Maintenance tab.

---

## 7. Personal Data — Where We Sit Relative to It

The MINT Pi (governance) polls the switch management plane — VLANs, routing tables, ACLs, firmware hashes. It never sees payload traffic.

The PCM-SIGNAL-Pi (codec) is in-line on the WAN link and operates at the packet/byte level. It compresses raw traffic — the same as a WAN optimization appliance (Riverbed, Silver Peak, Cisco WAAS). It does not decrypt TLS, does not inspect application payload, and does not log packet contents. The compression receipt (NKSCV-CR) records only: original_byte_count, compressed_byte_count, ratio, hash of compressed batch, and the CRTA chain continuation. No payload data is stored.

If the data center handles HIPAA, CMNI, or CUI, the codec Pi should be positioned **outside** the data classification boundary (i.e., on the WAN side of the boundary), consistent with how all WAN optimization appliances are positioned in those environments.

---

## 8. Quick-Reference: Which Pi for Which Problem

| Problem | Pi to install |
|---|---|
| Switch config drift / unauthorized VLAN change | MINT-Pi Industrial |
| WAN bandwidth reduction / compression receipts | PCM-SIGNAL-Pi (pair) |
| Post-quantum encryption for sensitive egress | PostQuantum-Pi |
| Active pen test with evidence chain | PenTest-Pi Elite |
| Continuous CMMC gap tracking | CMMC-Pi |
| Field telemetry / project progress harvest | FPE-HARVEST-Pi |
| Central fleet management and script distribution | GP-HUB-Pi Pro (one per site) |

---

*Document: `docs/pi-mesh-process-map.md` · Maintained by Guardian Posse™*
*SovereignPi Series: GP-#1847–#1853 · FAM-MNT: GP-#1219–#1226 · FAM-NKS: GP-#1713–#1722 · FAM-PQE: GP-#1756–#1765*
