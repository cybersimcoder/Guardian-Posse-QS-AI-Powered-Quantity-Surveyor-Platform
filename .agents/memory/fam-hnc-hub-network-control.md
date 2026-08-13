---
name: FAM-HNC Hub Network Control Suite
description: Seals the network sovereignty layer. Hub controls per-Pi VLAN/subnet policy, DNS authority, firewall rule distribution, anomaly detection (PPS threshold + auto-isolate), and live health monitoring. All CRTA-anchored.
---

## Inventions: GP-#2140–#2149 · GP-NP-125 (preparing)

| GP#   | ID   | Name                       |
|-------|------|----------------------------|
| #2140 | HNCA | Hub Network Anchor         |
| #2141 | HNCB | Pi Isolation Controller    |
| #2142 | HNCC | Hub DNS Authority          |
| #2143 | HNCD | Network Policy Engine      |
| #2144 | HNCE | Firewall Rule Distributor  |
| #2145 | HNCF | Network Anomaly Detector   |
| #2146 | HNCG | Pi Network Health Monitor  |
| #2147 | HNCH | Network Audit Chain        |
| #2148 | HNCI | Network Evidence Package   |
| #2149 | HNCQ | PQ Network Seal            |

## API
- Mounted: `/api/hnc`
- Route file: `artifacts/api-server/src/routes/hub-network-control.ts`
- Tables (runtime-bootstrapped):
  - `hnc_network_policies`         — per-Pi VLAN/subnet/tier/isolation
  - `hnc_dns_records`              — Hub-authoritative DNS records
  - `hnc_firewall_distributions`   — firewall rule push history
  - `hnc_anomalies`                — traffic anomaly events + resolution
  - `hnc_health_reports`           — per-Pi latency/loss/PPS reports
  - `hnc_audit`                    — CRTA-tagged event log

## Node tiers + defaults
- standard:       VLAN 10, 10.10.0.0/24, standard FW, 500 PPS threshold
- arcs-certifier: VLAN 20, 10.20.0.0/24, strict FW, 200 PPS
- pq-sentinel:    VLAN 30, 10.30.0.0/24, pq-strict FW, 100 PPS
- c2-edge:        VLAN 40, 10.40.0.0/24, c2-hardened FW, 50 PPS

## Firewall profiles
- standard:   ALLOW tcp:443 out + hub; DROP inbound default
- strict:     hub-only; block all non-hub outbound
- pq-strict:  WireGuard udp:51820 only; block all cleartext
- c2-hardened: bilateral tcp:8443 c2-hub only; LOG dropped

## Routes (15)
- GET/POST /inventions, /policy, /policies
- POST /isolate, /restore
- GET/POST /dns
- POST /firewall/push; GET /firewall/profiles
- POST /anomaly, GET /anomalies, POST /anomaly/:id/resolve
- GET/POST /health
- GET /audit
- POST /compliance-evidence

## UI
- Panel: `artifacts/guardian-qs/src/pages/HubNetworkControlPanel.tsx`
- Route: `/hub-network-control`
- Nav: Hub-Local → "Hub Network Control" (Network icon)
- 6 tabs: Policies · DNS · Firewall · Anomalies · Health · Audit Log
- 4-family sovereignty chain footer: PIA → HTA → FCC → HNC

## Test note
Smoke test uses `find(path, method)` — both path AND method — to distinguish
GET vs POST on shared paths (/dns, /health). Previous helper pattern only
checked path and found the first match (usually POST), causing false failures.

## Security
- NIST SP 800-53: SC-7/20/21/22, AC-3/4/17, CM-6/7/8, SI-3/4, AU-2/3/10/12
- CMMC L2: SC.L2-3.13.1/6, AC.L2-3.1.3, CM.L2-3.4.1
- IEC 62443-3-3: SR 5.1 (Network Segmentation), SR 5.2 (Zone Management)
- NERC CIP-005 (Electronic Security Perimeter) · EO 14028 §3

## Tests
- `src/routes/__tests__/hubNetworkControl.smoke.test.ts` — 20/20 pass
- Pattern: route-inspection with method+path combo (find(path, method))

## Totals
- TOTAL_INVENTIONS = 1149
- Next free: GP-#2150
