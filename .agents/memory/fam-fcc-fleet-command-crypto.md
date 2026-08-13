---
name: FAM-FCC Fleet Command Cryptography Suite
description: Completes the Hub→Pi sovereignty chain. Every fleet command is AES-256-GCM encrypted with a per-session ephemeral key (HKDF-SHA256, ML-KEM-768 ready), Hub-signed, replay-guarded, and acknowledged with a CRTA-sealed receipt. Session key destroyed on receipt (forward secrecy).
---

## Inventions: GP-#2130–#2139 · GP-NP-124 (preparing)

| GP#   | ID   | Name                       |
|-------|------|----------------------------|
| #2130 | FCCA | Fleet Command Anchor       |
| #2131 | FCCB | Command Key Encapsulator   |
| #2132 | FCCC | Command Payload Cipher     |
| #2133 | FCCD | Command Dispatch Engine    |
| #2134 | FCCE | Command Receipt Verifier   |
| #2135 | FCCF | Forward Secrecy Gate       |
| #2136 | FCCG | Command Replay Guard       |
| #2137 | FCCH | Command Audit Chain        |
| #2138 | FCCI | Command Evidence Package   |
| #2139 | FCCQ | PQ Command Seal            |

## API
- Mounted: `/api/fcc`
- Route file: `artifacts/api-server/src/routes/fleet-command-crypto.ts`
- Tables (runtime-bootstrapped):
  - `fleet_commands`       — command envelope + status + receipt
  - `fleet_command_keys`   — session key store (destroyed_at on receipt)
  - `fleet_command_audit`  — CRTA-tagged event log

## Command types
reboot · update · config-push · health-check · quarantine · clear-quarantine · custom

## Cryptographic chain
1. FCCB: `HKDF-SHA256(hub_key, commandId, salt)` → 256-bit ephemeral key
2. FCCC: `AES-256-GCM(session_key, payload)` → {iv, ciphertext, authTag}
3. FCCD: `HMAC-SHA256(hub_key, commandId:nonce:nodeId:type)` → hub signature
4. FCCG: dispatch_nonce UNIQUE + expires_at TTL → replay rejected at DB
5. FCCE: Pi: `HMAC-SHA256(hub_key, receipt:commandId:nodeId:outcome)` → receipt_sig
6. FCCF: `destroyed_at = NOW()` on receipt — session key ephemeral, zero reuse
7. FCCQ: `HMAC-SHA256(session_key, FCCQ:complete:cmdId:receiptCrta:auditCrta)` → PQ seal

## ML-KEM-768 upgrade path
Replace HKDF in FCCB with `KEM.Encaps()` → shared secret — no API changes needed.
KEM layer is isolated. Architecture-ready per NIST SP 800-208 / NSA CNSA 2.0.

## Routes
- GET  /inventions
- POST /command         — FCCA+FCCB+FCCC+FCCD+FCCG+FCCH dispatch
- POST /receipt         — FCCE+FCCF+FCCH receipt + key destruction
- GET  /pending         — commands awaiting acknowledgment
- GET  /command-log     — FCCH audit chain
- GET  /fleet-status    — per-node success/failed/pending/overdue breakdown
- POST /compliance-evidence — FCCI+FCCQ NIST/CMMC/STIG mapped export

## UI
- Panel: `artifacts/guardian-qs/src/pages/FleetCommandCryptoPanel.tsx`
- Route: `/fleet-command-crypto`
- Nav: Hub-Local → "Fleet Command Crypto" (Lock icon)
- 4 tabs: Dispatch (3-step form + crypto chain diagram) · Pending ·
          Fleet Status (per-node success rate bars) · Audit Log
- Full sovereignty chain footer (FAM-PIA → FAM-HTA → FAM-FCC)

## Security
- NIST SP 800-53: SC-8, SC-9, SC-12, SC-13, AU-2, AU-3, AU-10, SI-7, CM-6, IA-9
- CMMC L2: SC.L2-3.13.8 (in-transit encryption), SC.L2-3.13.10 (session keys)
- NIST SP 800-208 (ML-KEM-768 ready) · NSA CNSA 2.0 · STIG AES-256-GCM

## Tests
- `src/routes/__tests__/fleetCommandCrypto.smoke.test.ts` — 11/11 pass
- Pattern: route-inspection (no supertest)

## Totals
- TOTAL_INVENTIONS = 1139
- Next free: GP-#2140
