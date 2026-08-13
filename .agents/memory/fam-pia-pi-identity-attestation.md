---
name: FAM-PIA Pi Identity Attestation Suite
description: Closes the FAM-HTA zero-trust loop — Pi must prove hardware identity (challenge-response + fingerprint + boot hash) before Hub issues JWT. Drift → quarantine.
---

## Inventions: GP-#2120–#2129 · GP-NP-123 (preparing)

| GP#   | ID   | Name                          |
|-------|------|-------------------------------|
| #2120 | PIAA | Pi Attestation Anchor         |
| #2121 | PIAB | Boot Integrity Verifier       |
| #2122 | PIAC | Challenge-Response Engine     |
| #2123 | PIAD | Attestation Evidence Collector|
| #2124 | PIAE | Attestation Drift Detector    |
| #2125 | PIAF | Golden Record Registry        |
| #2126 | PIAG | Remediation Workflow          |
| #2127 | PIAH | Attestation Audit Chain       |
| #2128 | PIAI | Compliance Evidence Generator |
| #2129 | PIAQ | PQ Attestation Seal           |

## API
- Mounted: `/api/pi-ia`
- Route file: `artifacts/api-server/src/routes/pi-identity-attestation.ts`
- Tables (runtime-bootstrapped):
  - `pi_attestation_challenges` — nonce store (5min TTL, single-use)
  - `pi_attestation_records`   — CRTA-tagged attestation history
  - `pi_golden_records`        — trusted baseline per node
  - `pi_quarantine`            — drift quarantine log

## Attestation flow
1. Pi → POST /challenge → Hub issues nonce
2. Pi computes fingerprint = SHA256(nodeId|serial|MAC|diskUuid|cpuModel)
3. Pi computes sig = HMAC-SHA256(nodeId:nonce:fingerprint, GP_RELAY_JWT_SECRET)
4. Pi → POST /attest (nonce + sig + bootHash + hwFacts)
5. Hub verifies nonce (consumed, not expired), sig, drift vs golden record
6. PASS → attestation receipt (PIAQ PQ seal) → Hub may now issue JWT
7. DRIFT → pi_quarantine entry, 409 response, admin review required

## Routes
- GET  /inventions
- POST /challenge        — nonce issuance (PIAC)
- POST /attest           — full attestation (PIAA+PIAB+PIAC+PIAD+PIAE+PIAH+PIAQ)
- POST /golden-record    — admin sets trusted baseline (PIAF)
- GET  /golden-records   — list baselines (PIAF)
- GET  /attestation-log  — CRTA audit chain (PIAH)
- GET  /quarantine       — active quarantines (PIAG)
- POST /quarantine/:id/clear — admin clears after remediation (PIAG)
- POST /compliance-evidence  — NIST/CMMC/EO14028 mapped export (PIAI+PIAQ)

## UI
- Panel: `artifacts/guardian-qs/src/pages/PiIdentityAttestationPanel.tsx`
- Route: `/pi-identity-attestation`
- Nav: Hub-Local → "Pi Identity Attestation" (ShieldCheck icon)
- 4 tabs: Attest Pi (3-step wizard) · Golden Records · Quarantine · Audit Log

## Security
- NIST SP 800-193 (Firmware Resiliency) · SP 800-155 (BIOS Integrity)
- NIST SP 800-53: CA-7/8, SI-2/7, CM-6/7, IA-9, AU-2/3/10/12
- CMMC CA.L2-3.12.3/4, IA.L2-3.5.3 · FIPS 140-3 · EO 14028 §4

## Tests
- `src/routes/__tests__/piIdentityAttestation.smoke.test.ts` — 12/12 pass
- Pattern: route-inspection (no supertest)

## Key design decisions
- Signature = HMAC-SHA256(nodeId:nonce:fingerprint, GP_RELAY_JWT_SECRET)
  Reuses relay secret so Pi scripts don't need a separate key store.
- Golden record check is optional on first attest (no record = no drift check).
  Admin must call /golden-record to enable drift detection.
- Nonces are single-use (consumed=TRUE on verification) — replay-safe.

## Totals
- TOTAL_INVENTIONS = 1129
- Next free: GP-#2130
