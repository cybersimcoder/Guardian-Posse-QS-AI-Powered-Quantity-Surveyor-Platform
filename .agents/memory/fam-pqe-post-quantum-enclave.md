---
name: FAM-PQE Post-Quantum Enclave
description: GP-#1756–#1765; per-project ML-KEM-768 + ML-DSA-65 key vault, sealed-asset chain, SIEM bridge, C2 dispatch; next free GP-#1766.
---

# FAM-PQE Post-Quantum Project Enclave

**GP Numbers:** GP-#1756–#1765  
**Filed:** 2026-08-01  
**Next free:** GP-#1766

## Inventions

| GP# | Code | Title |
|-----|------|--------|
| GP-#1756 | PQCE-CR | Post-Quantum Cipher Enclave Receipt — classify + seal, SHA-384 manifest hash |
| GP-#1757 | PQKM-CR | Post-Quantum Key Manifest Receipt — ML-KEM-768 + ML-DSA-65 key pair init |
| GP-#1758 | PQPP-CR | Post-Quantum Photo Provenance Receipt — SHA-384 hash chain over photo batches |
| GP-#1759 | PQSC-CR | Post-Quantum SpiderClaw Compliance Receipt — SC posture gate under PQC |
| GP-#1760 | PQPC-CR | Post-Quantum PCM^RTOS Channel Receipt — PCM^RTOS as PQC-encrypted data bus |
| GP-#1761 | PQSI-CR | Post-Quantum SIEM Integration Receipt — ML-DSA-65 signed events to active SIEM |
| GP-#1762 | PQC2-CR | Post-Quantum C2 Dispatch Receipt — PQC-signed C2 over SpiderClaw/PCM^RTOS/on-prem |
| GP-#1763 | IPGR-CR | IP Governance Receipt — data classification (CONTROLLED/SENSITIVE/PUBLIC/SECRET) |
| GP-#1764 | PQEP-CR | Post-Quantum Enclave Policy Receipt — per-project lock policy |
| GP-#1765 | PQMR-CR | Post-Quantum Migration Receipt — cross-environment data mobility under PQC |

## Regulatory Grounding
- NIST FIPS 203 (ML-KEM-768), FIPS 204 (ML-DSA-65), FIPS 205 (SLH-DSA)
- NSA CNSA 2.0 Suite · NIST SP 800-208 · SP 800-111
- 10 CFR 73.54 (Nuclear CDA) · IEC 62443-3-3 · CNSSP-15 · CMMC L2 SC.28

## Architecture

**Backend:** `artifacts/api-server/src/routes/pqe-enclave.ts`  
Mounted at root via `router.use(pqeEnclaveRouter)` in routes/index.ts.  
Depends on: `src/lib/pqcCrypto.ts` (@noble/post-quantum — real ML-KEM-768/ML-DSA-65, NOT FIPS-140-3 validated).

### DB Tables
- `pqe_project_keys` — per-project key pair (kem_pub_hex, sig_pub_hex, fingerprint, sealed flag, seal_receipt JSONB, policy JSONB)
- `pqe_sealed_assets` — sealed assets with IP classification and receipt JSON
- `pqe_audit_events` — PQC audit events with siem_pushed flag

### Routes
| Route | Receipt | Description |
|---|---|---|
| `GET /api/projects/:id/enclave/status` | — | Full posture: keys, seal, SIEM, assets, events |
| `POST /api/projects/:id/enclave/keys/init` | PQKM-CR | Generate ML-KEM-768 + ML-DSA-65 key pair |
| `POST /api/projects/:id/enclave/seal` | PQCE-CR | Classify + sign manifest + seal enclave |
| `POST /api/projects/:id/enclave/photo-anchor` | PQPP-CR | SHA-384 hash chain over latest photos |
| `POST /api/projects/:id/enclave/classify` | IPGR-CR | Tag asset with IP class |
| `POST /api/projects/:id/enclave/siem-push` | PQSI-CR | Push queued events to SIEM_WEBHOOK_URL |
| `POST /api/projects/:id/enclave/c2-dispatch` | PQC2-CR | Sign + dispatch C2 command |
| `POST /api/projects/:id/enclave/policies` | PQEP-CR | Set lock policy |
| `GET /api/projects/:id/enclave/audit` | — | Events + sealed assets log |

**Frontend:** `artifacts/guardian-qs/src/pages/project/enclave.tsx`  
Route: `/projects/:id/enclave` | NavCard: "PQC Enclave" (Shield icon, violet, FIPS 203 · 204 · CNSA 2.0 stat badge)

### C2 Channels
- `spiderclaw` — GP SpiderClaw agent network
- `pcm-rtos` — PCM^RTOS codec bus (GP-NP-63)
- `on-prem-c2` — on-premises C2 (generic webhook)
- `siem` — SIEM event push

## SIEM Integration
Set `SIEM_WEBHOOK_URL` env var to activate live push. Format: JSON + CEF (compatible with Datadog/Elastic/Sumo). Events queue in `pqe_audit_events` when SIEM is unreachable.

## Key custody note
Secret keys are NOT stored in DB. `kemGenerateKeyPair()` / `sigGenerateKeyPair()` return ephemeral key pairs; only public keys are stored (hex). Secret key must be delivered to on-prem HSM out of band for production key custody. This is disclosed in code comments.

**Why:** Nuclear decommissioning projects contain highly sensitive IP (site characterization, dose data, waste volumes). PQC protection ensures project data survives "harvest now, decrypt later" attacks against ML-KEM-768 for the 15–20 year project lifecycle typical of NRC license termination.

**How to apply:** Each new project gets its own key pair via INIT KEYS. Seal after classifying assets. Anchor photo batches after each field session. Wire `SIEM_WEBHOOK_URL` for live event push. Next GP# = GP-#1766.
