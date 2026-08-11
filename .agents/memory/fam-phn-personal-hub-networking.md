---
name: FAM-PHN Personal Hub Networking Stack
description: 10-invention family securing the Pi hub's network layer — your own hardware on the chain; GP-#2010–#2019, GP-NP-113
---

# FAM-PHN — Personal Hub Networking Stack

**GP range:** GP-#2010–#2019  
**Patent:** GP-NP-113 (provisional § 119(e)), stage: submitted  
**Route:** `/personal-hub-networking`  
**Component:** `PersonalHubNetworking` in `artifacts/atombeam-grid/src/pages/PersonalHubNetworking.tsx`

## Why it's personal
The hub's identity is bound at boot to physical hardware: Pi serial + NIC MAC + hostname → HSID-CR.
Any board swap or NIC replacement produces a tamper receipt before the first session opens.

## Receipt chain (PHNX-CR orchestrates all 9 sub-receipts every 5 min)
PHNI → WGAT → HNFW → MNAT → PQTL → HBWL → HSID → HNRL → HPSI → PHNX

| Receipt | GP | What it seals |
|---|---|---|
| PHNI-CR | #2010 | Every NIC/Wi-Fi/LTE interface registration (MAC + IP + link state) |
| WGAT-CR | #2011 | WireGuard peer handshake — pubkey hash + endpoint + allowed-IPs |
| HNFW-CR | #2012 | nftables/iptables ruleset SHA-256 on every commit; tamper = immediate alert |
| MNAT-CR | #2013 | STUN binding + hole-punch result before peer-to-peer traffic flows |
| PQTL-CR | #2014 | ML-KEM-768 session key negotiation per tunnel (NIST FIPS 203, CNSA 2.0) |
| HBWL-CR | #2015 | Bytes in/out/dropped per interface per minute; anomaly = instant receipt |
| HSID-CR | #2016 | Hardware-bound boot: piSerial + primaryMac + hostname triple-hashed |
| HNRL-CR | #2017 | Relay tunnel hop count + latency + integrity (when direct path unavailable) |
| HPSI-CR | #2018 | Inline DPI — suspicious flow five-tuple + matching rule + disposition |
| PHNX-CR | #2019 | Master posture receipt chaining all 9 above — activeTunnels + firewallRuleHash |

## Wiring
- App.tsx: lazy import + `<Route path="/personal-hub-networking" />`
- PatentWall.tsx: FAM-PHN row added after SovereignPi
- Header.tsx: added to Pi Fleet dropdown under "Get Up and Running"
- SovereignPiSeries.tsx: nav link "FAM-PHN Personal Hub Networking →"

## Next free GP
GP-#2020 (FAM-PHN consumed #2010–#2019)
