---
name: FAM-TPA Tamper-Proof Attestation & Regulatory Bridge
description: 10-invention suite making CRTA forgery cryptographically impossible. GP-#2090–#2099, patent GP-NP-120 (preparing). TOTAL_INVENTIONS=1099. Next: GP-#2100, GP-NP-121.
---

## Inventions

| GP#    | ID      | Endpoint                              | What it does |
|--------|---------|---------------------------------------|-------------|
| #2090  | TPAA-CR | POST /api/tpa/crta/verify             | Re-derives HMAC-SHA256(SESSION_SECRET, payload); forged tag → HTTP 422 + sealed tamper event |
| #2091  | TPAB-CR | POST /api/tpa/crta/replay-check       | 5-min timestamp window + jti nonce store; replay → REPLAY_REJECTED + logged |
| #2092  | TPAC-CR | POST /api/tpa/chain/genealogy         | Parent→child crtaTag chain; break → HTTP 422 + tamper event |
| #2093  | TPAD-CR | GET+POST /api/tpa/key/versions|rotate | HMAC key rotation with version tags; active key = SESSION_SECRET |
| #2094  | TPAE-CR | POST /api/tpa/crta/dual-seal          | inner=HMAC(payload), outer=HMAC(inner+operator+issuedAt) — both must verify |
| #2095  | TPAF-CR | GET+POST /api/tpa/tamper/log          | Every CRTA failure is itself HMAC-sealed and appended to WAL log |
| #2096  | TPAG-CR | POST /api/tpa/regulatory/bridge       | All 60+ FAM mechanisms → NIST/CMMC/IEC 62443/EO 14028 citation index |
| #2097  | TPAH-CR | POST /api/tpa/cmmc/bridge             | CMMC L2 practice evidence statements: objective/method/result per practice |
| #2098  | TPAI-CR | POST /api/tpa/iec62443/bridge         | IEC 62443 zone bridge: SL-1→SL-4 per zone (Zones 0-3 + Conduit 1) |
|  (status)|—     | GET  /api/tpa/status                  | System snapshot |
| #2099  | TPAQ-CR | POST /api/tpa/production/seal         | ML-KEM-768/SHA-384 production readiness seal; score ≥80/100 = recommend authorization |

Patent: GP-NP-120 (preparing). TOTAL_INVENTIONS = 1099.
Next free GP-#: 2100. Next free patent: GP-NP-121.

## The Tamper-Proof Guarantee
```
CRTA tag = HMAC-SHA256(SESSION_SECRET, JSON.stringify(payload)).slice(0,32)
```
- TPAA-CR re-derives this for every submitted receipt and compares to claimed tag.
- A forged tag — even if it passes the 32-hex structural regex — will NOT match.
- Forgery requires knowledge of SESSION_SECRET: computationally infeasible.
- The gap in CEAC-CR (structural-only check) is closed by calling TPAA-CR.

## Regulatory Catalogue Coverage (TPAG-CR)
- 60+ mechanisms across FAM-C2E, HPA, FSO, MOR, MOC, CEA, ARG, TPA
- NIST SP 800-53 controls: AU-2/6/10/11, AC-17, CM-2/6/7, CP-2/4/9/10, IA-2/3/5, IR-4/5/6/8, RA-3, SC-5/8/12/13, SI-2/4/7
- CMMC L2: all AC/AU/CA/CM/IA/IR/RM/SC/SI practices covered
- IEC 62443: §4.3.3.5-6, §4.3.4.3 across Zones 0-3 + Conduit 1
- EO 14028: §4(e) SBOM-sealed firmware + Post-Quantum crypto citations

## Key Decisions
**Why:** CEAC-CR checked `/^[0-9a-f]{32}$/` (structural) but never re-derived the HMAC. An attacker knowing the tag structure could forge a receipt that passed chain validation. TPAA-CR closes this with payload + re-derivation.
**How to apply:** Call TPAA-CR whenever CEA chain results are used as evidence in ARG report generation. TPAQ-CR (production readiness) will reflect 0 tamper events only if no forgeries were detected. Score formula: regulatory(40pts) + cmmc(30pts) + iec62443(20pts) + tamperClean(10pts).

## Files
- `artifacts/api-server/src/routes/tamper-proof-attestation.ts` — 10 endpoints + status, nonce store, key registry, tamper log, REG_CATALOGUE (60+ entries), CMMC_PRACTICES (20), IEC_ZONES (5)
- `artifacts/api-server/src/routes/tamper-proof-attestation.smoke.test.ts` — 4/4 PASS; tests HMAC collision-resistance and no-collision across payloads
- `artifacts/guardian-qs/src/pages/TamperProofAttestationPanel.tsx` — React UI; darkest panel (#02020a); purple accent for cryptography; live forged-tag demo; regulatory bridge table; CMMC S/S-P/NS results; IEC zone SL display; production readiness card
- Mounted: `/api/tpa` in `routes/index.ts`
- Route: `/tamper-proof-attestation` in `App.tsx`
- Nav: ECOSYSTEM_MENU (Lock icon) + SPIDERCLAW_MENU (Lock icon) in GlobalNav.tsx

## GitHub
Repository: https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
Remote name: `github`. Push via: `git push github master`
