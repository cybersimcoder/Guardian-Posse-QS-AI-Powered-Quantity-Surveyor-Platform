# GP Home Network — Sovereign Pi Product

GP-#2100–#2109 · FAM-GHN · Patent GP-NP-121 (preparing)

A complete, plug-and-play home network sovereignty stack that runs on a
Raspberry Pi 5 with **no cloud dependency, no GP support call required,
and no source code exposed**.

---

## Architecture

```
ISP Modem ──► Raspberry Pi 5 (GP Home Network) ──► Home LAN
                       │
                       ├─ Management:  http://gp-home.local:3000
                       ├─ OpenVPN:     port 1194/UDP (remote access)
                       ├─ WireGuard:   port 51820/UDP (optional)
                       └─ Updates:     WUP pull from GP servers
```

## Inventions

| # | Receipt | Title |
|---|---------|-------|
| GP-#2100 | GHNFB-CR  | First-Boot Sovereign Provisioning |
| GP-#2101 | GHNVPN-CR | OpenVPN Auto-Provisioning + QR Distribution |
| GP-#2102 | GHNDASH-CR | Local Sovereign Management Dashboard |
| GP-#2103 | GHNDNS-CR | Dynamic DNS Sovereign Bridge |
| GP-#2104 | GHNDIAG-CR | Self-Diagnostic Integrity Daemon |
| GP-#2105 | GHNLIC-CR | Offline License Activation |
| GP-#2106 | GHNWUP-CR | Home Network Sovereign Update Protocol |
| GP-#2107 | GHNIMG-CR | Sovereign Image Builder |
| GP-#2108 | GHNVLAN-CR | VLAN Governance Auto-Configuration |
| GP-#2109 | GHNQR-CR  | Quantum-Sealed Home Network Declaration |

## Quick Start (customer)

1. Flash the GP Home Network image to a 32 GB+ SD card
2. Insert into Raspberry Pi 5, power on
3. From any device on your network: open `http://gp-home.local:3000`
4. Follow the 5-step wizard (~3 minutes)
5. Done — your sovereign home network is live

## Script Reference

| Script | Purpose |
|--------|---------|
| `first-boot.sh`        | Orchestrates entire first-boot provisioning |
| `openvpn-provision.sh` | EasyRSA PKI + client cert + .ovpn generation |
| `vlan-config.sh`       | VLAN segmentation (IoT / Personal / Trusted) |
| `ddns-setup.sh`        | Dynamic DNS client (DuckDNS / Cloudflare) |
| `self-diagnostic.sh`   | Health check daemon + auto-heal |
| `license-activate.sh`  | Whop license validation + offline receipt |
| `update-agent.sh`      | WUP-based binary update pull |
| `build-image.sh`       | Reproducible Raspberry Pi OS image builder |
| `dashboard-server.js`  | Local management dashboard (Node.js, no npm) |

## Security

- No source code shipped — compiled binaries + bundled dist only
- All credentials generated locally on first boot
- Session secret rotated on every boot (configurable)
- OpenVPN PKI never leaves the device
- Tamper guard: SHA-256 manifest verified every 15 minutes
- Updates signed with GP key before apply
