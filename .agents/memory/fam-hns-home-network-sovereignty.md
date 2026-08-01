---
name: FAM-HNS Home Network Sovereignty Suite
description: 10-invention chain bridging FAM-VSF (Sovereign Site Composer™) + FAM-MNT (MINT Networking) across the full OSI stack with IDMZ for home network cybersecurity. "Grandma's house" use case. GP-#1613–#1622.
---

# FAM-HNS — Home Network Sovereignty Suite

**GP range:** GP-#1613–#1622  
**Next free GP:** #1623  
**Page:** `/home-network-sovereignty` in guardian-qs (sidebar: "Home Net Sovereignty", Home icon)  
**Positioning:** Bridges FAM-VSF (Sovereign Site Composer™, GP-#1563–#1572) and FAM-MNT (MINT Networking, GP-#1219–#1226)

## Key files

- **Frontend page:** `artifacts/guardian-qs/src/pages/HomeNetworkSovereignty.tsx`
- **Route:** `artifacts/guardian-qs/src/App.tsx` — `/home-network-sovereignty`
- **API router:** `artifacts/api-server/src/routes/hns.ts` (registered in routes/index.ts)
- **Sidebar:** entry added after "Site Composer" in super-admin section

## API endpoints

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/hns/deploy` | requireAuth | Deploy home network; issues HNSVB-CR + HNSZN-CR + HNSGM-CR + HNSGF-CR |
| GET  | `/hns/posture/:homeId` | requireAuth | Current governance posture + event log |
| POST | `/hns/grandma-lockdown` | requireAuth | Emergency lockdown; notifies guardian; issues new HNSGM-CR |
| GET  | `/hns/deployments` | super admin | List all home deployments |

## DB tables

- **`hns_deployments`** — one row per home_id; stores all 4 receipt hashes + posture + lockdown flag
- **`hns_events`** — event log per home_id (deployed, lockdown, anomaly, etc.)

## 10 Inventions

| Code | GP | Title |
|------|----|-------|
| HNSVB-CR  | GP-#1613 | VSF-MNT Bridge Receipt |
| HNSL1-CR  | GP-#1614 | Layer 1 Physical Attestation |
| HNSL2-CR  | GP-#1615 | Layer 2 VLAN Sovereignty Gate |
| HNSZN-CR  | GP-#1616 | IDMZ Zone Placement Receipt |
| HNSL47-CR | GP-#1617 | L4–L7 Session Governance |
| HNSIOT-CR | GP-#1618 | IoT Device Sovereignty Receipt |
| HNSGM-CR  | GP-#1619 | Grandma Mode Receipt |
| HNSTL-CR  | GP-#1620 | Telemetry Loop Receipt |
| HNSGF-CR  | GP-#1621 | Home Network Governance Fusion |
| HNSSD-CR  | GP-#1622 | Home Network Sovereign Declaration |

## Bridge architecture

HNSVB-CR = HMAC-SHA256(K_home, VSFSD-CR ‖ MNTSD-CR)
- VSFSD-CR = FAM-VSF terminal declaration (site config hash)
- MNTSD-CR = FAM-MNT terminal declaration (L3 topology hash)
- HNSVB-CR is the first receipt; no further HNS receipts can be issued without it

## IDMZ topology (HNSZN-CR)

Two-firewall true DMZ:
- Internet → FW-A (ingress/IPS) → DMZ screened subnet → FW-B (VLAN enforcement) → Home interior
- DMZ can NEVER initiate connections to interior — cryptographically enforced by HNSZN-CR

## Three VLANs (HNSL2-CR)

| VLAN | ID | CIDR | Devices |
|------|----|------|---------|
| IoT | 100 | 192.168.100.0/24 | Smart TV, Ring, Thermostat, Alexa |
| Personal | 1 | 192.168.1.0/24 | Laptops, phones, tablets |
| Trusted | 10 | 192.168.10.0/24 | Grandma's device, approved family |

## Grandma Mode (HNSGM-CR)

- Traffic light posture indicator (green/amber/red) — one-click readable
- Plain-language alert translation: technical events → English sentences
- Emergency lockdown button: one tap confirms, second tap activates, notifies guardian via email
- Guardian notification sent via sendMail on deploy + on lockdown

## Fusion formula

HNSGF-CR = HMAC-SHA256(K_home, HNSVB-CR ‖ HNSL1-CR ‖ HNSL2-CR ‖ HNSZN-CR ‖ HNSL47-CR ‖ HNSIOT-CR ‖ HNSGM-CR ‖ HNSTL-CR)

**Why:** Partners needed a proven chain from the physical wire to the end user for home deployments. VSF handles site topology; MNT handles L3 switch governance; HNS bridges them across all 7 OSI layers with the IDMZ as the enforcement boundary. Grandma Mode makes enterprise-grade protection legible to a non-technical user.
