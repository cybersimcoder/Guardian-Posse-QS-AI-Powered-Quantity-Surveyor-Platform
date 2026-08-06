---
name: FAM-EMGB Emergency Beacon Bridge
description: Safety beacon system bridging FAM-EMG (FEMA ICS) ↔ ARtrails/DuckHuntingAR.com for lost hunters and riders. GP-#1980–#1985, GP-NP-107.
---

# FAM-EMGB — Emergency Management × ARtrails Safety Beacon Bridge

**Patent:** GP-NP-107  
**GP Numbers:** GP-#1980–#1985  
**TOTAL_INVENTIONS:** 984  
**Next free:** GP-#1986

## Inventions

| ID | GP# | Name |
|----|-----|------|
| EMGB-CR | #1980 | Emergency Management Bridge Receipt |
| BCNR-CR | #1981 | Safety Beacon Registration Receipt |
| SARR-CR | #1982 | Search & Rescue Relay Receipt |
| RLOC-CR | #1983 | Rider Last Known Location Receipt |
| EMGN-CR | #1984 | Emergency Notification Receipt |
| HZAR-BR | #1985 | Hazard Zone Bridge Receipt |

## Files

- API router: `artifacts/api-server/src/routes/emergency-beacon.ts`
- QS page: `artifacts/guardian-qs/src/pages/SafetyBeacon.tsx`
- Route: `/safety-beacon` in guardian-qs App.tsx (line ~671)
- Mounted in: `artifacts/api-server/src/routes/index.ts` after artailsBridgeRouter

## Auth model

- `POST /api/beacon/activate` — **PUBLIC** (no key — emergency SOS)
- `POST /api/beacon/position` — **PUBLIC** (identified by beaconId + updateToken from activation)
- `GET /api/beacon/active` — requires `x-api-key: KOJIE_API_KEY`
- `POST /api/beacon/resolve` — requires `x-api-key: KOJIE_API_KEY`
- `GET /api/beacon/intel` — requires `x-api-key: KOJIE_API_KEY`
- `GET /api/beacon/status` — public health check

## Key design decisions

- Activation returns `updateToken` — 32-char hex secret for position push (not stored after response)
- All stores are in-memory ring buffers (max 500 beacons, 100 positions per beacon, 1000 events)
- ICS incident ID format: `ICS-YYYYMMDD-<beaconId last 6>`
- Bridges to FAM-EMG (`/emergency-management`) via UI links
- Bridges to FAM-ARTB (`/artrails-bridge`) for duck migration hunting zone context in SAR intel

**Why:** Hunter/rider safety on DuckHuntingAR.com — beacon activation must be zero-friction (no key), SAR admin must be locked (key required).
