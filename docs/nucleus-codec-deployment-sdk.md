# Nucleus Codec Deployment SDK
## VPS² / VPS³ Cross-Platform Governance Architecture

**Guardian Posse, LLC · Kojie.Works**  
**Version:** 1.0  
**Date:** 2026-07-17  
**Classification:** Confidential — Internal Technical Specification

---

## Executive Summary

The Nucleus Codec Deployment SDK defines a three-node cross-VPS governance architecture — referred to as **VPS³** — where documents ingested on one platform are losslessly compressed, cryptographically receipted, envelope-encrypted, and transferred to an authorized compliance boundary. Compression and receipts do not provide confidentiality: CUI requires authenticated encryption with enclave-held key custody and mutually authenticated transport.

The three nodes form a directed pipeline:

```
VPS (IN) ──────────────────────────────────────────────────────────────
  kojie.works          ROLE: Engine
  The governance origin. PCM^rtos engine, Nucleus Codec SDK,
  AI Governance layer, SSO issuer, chain root.

VPS (pass-through) ─────────────────────────────────────────────────────
  otcomply.com         ROLE: Fuel
  Document repository. Compresses via VPS(IN) SDK. Seals with
  DOC-SEAL-CR. Forwards NucleusBundle downstream.

VPS (compliance) ───────────────────────────────────────────────────────
  gpcybersecurity.com  ROLE: Speedometer
  Chain validation, decompression via VPS(IN) SDK, compliance
  framework mapping, audit posture report generation.
```

Data flow between approved CUI nodes carries only **authenticated ciphertext containing Nucleus-compressed bytes + sanitized PCM receipt metadata** — never raw plaintext documents, unwrapped data keys, prompts, or unreceipted AI outputs.

For the CUI exchange deployment, the enclave server terminates mutual TLS
directly when `CUI_TLS_CERT_PATH`, `CUI_TLS_KEY_PATH`, and
`CUI_TLS_CLIENT_CA_PATH` identify the server certificate, private key, and
trusted client CA. All three are required. Recipient acknowledgement and
all CUI custody, review, and transfer operations remain unavailable when the
enclave cannot directly verify the client certificate.
Both browser artifacts must set `VITE_CUI_ENCLAVE_ORIGIN` to that dedicated
HTTPS enclave service. The enclave must list each exact authorized browser
origin in `CUI_UI_ORIGINS`. CUI routes are intentionally absent from the
general API process.

---

## 1. Architecture: VPS³ Topology

### 1.1 Node Definitions

| Node | ID | Platform | Role | PCM Families |
|------|----|----------|------|--------------|
| VPS (IN) | VPS-IN | kojie.works | Engine | FAM-OC, FAM-WG, FAM-PI, FAM-DP |
| VPS (pass-through) | VPS-PT | otcomply.com | Fuel | DOC-COMP-CR, DOC-SEAL-CR |
| VPS (compliance) | VPS-CO | gpcybersecurity.com | Speedometer | CMMC-L2, NIST-171, IEC62443, NERC-CIP |

### 1.2 Chain Structure

```
CHAIN_ROOT_CR          ← minted by VPS(IN) at session init
  └─ DOC-COMP-CR[0..n] ← one per document, minted by VPS(IN) /sdk/compress
       └─ DOC-SEAL-CR  ← bundle seal, minted by VPS(PT)
            └─ CHAIN-VALID-CR ← validation receipt, minted by VPS(IN) for VPS(CO)
                 └─ COMPLIANCE-CR ← audit posture receipt, minted by VPS(CO)
```

Every hop is cryptographically bound (HMAC-SHA256). A tampered intermediate receipt breaks chain validation at VPS(IN) `/sdk/chain/validate`. The receiving VPS(CO) only proceeds to decompression after receiving a valid CHAIN-VALID-CR.

### 1.3 The VPS² Concept

**VPS²** (VPS-squared) is the foundational abstraction: any two VPS nodes where Node A is the governance origin and Node B consumes sealed artifacts from Node A. The VPS³ deployment is the three-node instantiation of this abstraction, where:

- VPS-IN ↔ VPS-PT: VPS² (compression governance)
- VPS-IN ↔ VPS-CO: VPS² (chain validation + decompression governance)
- VPS-PT ↔ VPS-CO: pass-through only (no raw I/O — VPS-IN is always the authority)

---

## 2. Nucleus Codec SDK

### 2.1 Package

```
npm install @kojie/nucleus-codec-sdk
```

Private registry: `https://registry.kojie.works`  
Authentication: Bearer token from VPS(IN) SSO.

### 2.2 SDK Endpoints (hosted on VPS-IN)

#### `POST /sdk/compress`
Compress a document using the Nucleus Codec. Returns compressed bytes + DOC-COMP-CR receipt.

```typescript
interface CompressRequest {
  documentHash: string;   // SHA-256 of raw bytes
  raw: Buffer;            // The raw document bytes
  vertical: string;       // 'energy' | 'defense' | 'healthcare' | 'manufacturing' | 'water'
  prevReceiptHash?: string; // For chaining; omit for first doc in session
}

interface CompressResponse {
  compressedBytes: Buffer;
  docCompCr: PCMReceipt;     // DOC-COMP-CR
  chainRef: string;          // Chain reference for subsequent calls
  compressionRatio: number;  // Achieved compression ratio
}
```

#### `POST /sdk/decompress`
Decompress a Nucleus bundle. Validates chain before returning bytes.

```typescript
interface DecompressRequest {
  compressedBytes: Buffer;
  docCompCr: PCMReceipt;
  chainRef: string;
}

interface DecompressResponse {
  raw: Buffer;
  chainValid: boolean;
  tamperReport?: TamperReport; // Present only if chainValid === false
}
```

#### `POST /sdk/receipt/mint`
Mint a PCM receipt for a governance event on a downstream VPS node.

```typescript
interface MintReceiptRequest {
  eventType: string;
  prevReceiptHash: string;
  payload: Record<string, unknown>;
}

interface MintReceiptResponse {
  receiptHash: string;
  timestamp: string;
  pcmCr: PCMReceipt;
}
```

#### `POST /sdk/chain/validate`
Validate a complete PCM chain from CHAIN_ROOT_CR to the presented tip receipt.

```typescript
interface ChainValidateRequest {
  chainRootCr: PCMReceipt;
  tipCr: PCMReceipt;
  receipts: PCMReceipt[];
}

interface ChainValidateResponse {
  valid: boolean;
  chainLength: number;
  firstBreak?: { index: number; receipt: PCMReceipt };
}
```

#### `GET /sdk/health`
Health check for SDK readiness.

```json
{
  "pcmChain": "active",
  "codec": "ready",
  "sso": "issuing",
  "version": "1.0.0"
}
```

---

## 3. PCM^rtos Integration

### 3.1 What PCM^rtos Adds

PCM^rtos (Persistent Cryptographic Manifest, real-time operating system variant) extends the standard PCM receipt model to RTOS task contexts. In the VPS³ deployment:

- **VPS(IN)** runs PCM^rtos natively — every SDK call that mints a receipt binds the RTOS task context hash (task ID, priority, stack depth, scheduler tick) into the receipt.
- **VPS(PT)** and **VPS(CO)** are general-purpose VPS nodes that do not run PCM^rtos directly. They call the VPS(IN) SDK endpoints for all receipt minting, ensuring all receipts carry RTOS provenance.

### 3.2 FAM-OC Binding (OT-AI Command Provenance)

When AI inference on VPS(IN) drives a compression decision (e.g., selecting codec parameters based on document classification), the AICP-CR receipt (GP-#516) is minted alongside the DOC-COMP-CR. This binds the AI model's decision to the compressed artifact, so VPS(CO) can verify which AI process produced the compression parameters.

### 3.3 FAM-WG Binding (Watchdog Governance Oracle)

Each VPS node runs a WDT-based liveness chain. A gap in the WDGR-CR chain for VPS(PT) during a document ingestion session will be flagged by VPS(IN) chain validation as an anomalous session break — the compliance report will note the watchdog gap as an evidence quality flag.

---

## 4. Document Flow (9-Step Pipeline)

| Step | Action | Node | PCM Event |
|------|--------|------|-----------|
| 1 | SSO Authentication | VPS-IN | JWT issued |
| 2 | Document Upload | VPS-PT | bundleId assigned, SHA-256 computed |
| 3 | Nucleus Codec Compression | VPS-IN | DOC-COMP-CR minted per document |
| 4 | Document Sealing | VPS-PT | DOC-SEAL-CR minted over bundle |
| 5 | Bundle Forwarding | VPS-PT | NucleusBundle (compressed + receipts) sent to VPS-CO |
| 6 | Chain Validation | VPS-IN | CHAIN-VALID-CR minted on pass; tamper report on fail |
| 7 | Decompression | VPS-IN | Raw bytes returned only after valid chain confirmed |
| 8 | Compliance Mapping | VPS-CO | AI-assisted framework mapping (governed locally) |
| 9 | Audit Posture Report | VPS-CO | COMPLIANCE-CR minted; report delivered to user |

---

## 5. AI Governance Isolation

### 5.1 Core Principle

AI inference is a **local operation**. Its output is a **governance artifact** (PCM receipt). The receipt — not the raw model response — is what transits between VPS nodes.

### 5.2 Rules

1. **No raw AI output crosses VPS boundaries.** AI runs within its originating VPS node. Outputs are receipted before transit.

2. **AI commands bind to physical consequence boundaries (FAM-OC).** AIPH-CR seals the pre-action state. Post-action delta is the tamper evidence. Neither state crosses in plaintext.

3. **Physics constraints gate AI inference at VPS-IN (FAM-PI).** CLAW-CR checks conservation laws before any inference. Adversarial inputs violating conservation are blocked and receipted as PIAI-CR failure events.

4. **Watchdog governance receipts at every VPS node (FAM-WG).** A WDT reset at VPS(PT) or VPS(CO) generates a WDFI-CR that chain validation at VPS-IN will flag as a session anomaly.

5. **SSO JWT does not carry AI session context.** The shared token carries only identity, role, and vertical claims. No model weights, inference context, or raw responses are embedded.

6. **VPS(CO) AI runs in isolation.** Compliance mapping AI on VPS(CO) is governed by VPS(CO)'s own AI governance boundary. Its outputs are minted as local PCM receipts. If VPS(CO) needs VPS(IN) to validate an AI output, it calls `/sdk/receipt/mint` — never sends raw model output.

---

## 6. SSO Bridge

### 6.1 Architecture

| Property | Value |
|----------|-------|
| Issuer | VPS(IN) — `kojie.works/api/sso/token` |
| Algorithm | RS256 (asymmetric) |
| Private key | VPS(IN) only — never shared |
| Public key | Deployed to VPS(PT) and VPS(CO) for verification only |
| Claims | `{ iss, sub, email, vertical, roles[], vpsScope[], exp }` |
| `vpsScope` | `['vps-in', 'vps-pt', 'vps-co']` — which nodes accept the token |

### 6.2 Testing Mode

For development and integration testing, SSO is assumed succeeded. VPS(PT) and VPS(CO) are configured with `SSO_TEST_MODE=true`, which accepts any JWT signed by the VPS(IN) test private key without redirecting to a login modal.

### 6.3 Login Modal Strategy (Production)

In production, each VPS presents its own login modal that calls `kojie.works/api/sso/token` on submit. On success, the JWT is stored in `sessionStorage` and included as `Authorization: Bearer <token>` on all SDK calls. No credentials are stored in the VPS(PT) or VPS(CO) codebases.

---

## 7. Deployment Procedure

### Phase 1: VPS(IN) SDK Bootstrap

```bash
# 1. Generate chain root
POST https://kojie.works/api/sdk/chain/init
  { vertical: "energy", userId: "admin" }
# → { chainRootCr, chainRef }

# 2. Publish SDK package to private registry
pnpm --filter @workspace/nucleus-codec-sdk publish

# 3. Configure CORS
NUCLEUS_CORS_ORIGINS=https://otcomply.com,https://gpcybersecurity.com

# 4. Verify
GET https://kojie.works/api/sdk/health
# → { pcmChain: "active", codec: "ready", sso: "issuing" }
```

### Phase 2: VPS(PT) — otcomply.com

```bash
# 1. Install SDK
npm install @kojie/nucleus-codec-sdk

# 2. Configure
NUCLEUS_VPS_IN_URL=https://kojie.works/api/sdk
NUCLEUS_SSO_PUBLIC_KEY=<base64-encoded RS256 public key>

# 3. Implement /intake/document handler
# (compress → seal → forward to VPS-CO)

# 4. Verify
POST https://otcomply.com/intake/document
  multipart: { file: test.pdf, vertical: "energy", userId: "test-user" }
# → { bundleId, docCompCr, status: "queued" }
```

### Phase 3: VPS(CO) — gpcybersecurity.com

```bash
# 1. Install SDK
npm install @kojie/nucleus-codec-sdk

# 2. Configure
NUCLEUS_VPS_IN_URL=https://kojie.works/api/sdk
NUCLEUS_SSO_PUBLIC_KEY=<base64-encoded RS256 public key>
COMPLIANCE_FRAMEWORKS=cmmc-l2,nist-800-171,iec-62443,nerc-cip

# 3. Implement chain validation gate + compliance mapping

# 4. End-to-end smoke test
GET https://gpcybersecurity.com/compliance/report/<bundleId>
# → { auditPosture, gaps, roadmap, complianceCr, chainProof }
```

### Phase 4: SSO Bridge Verification

```bash
# Confirm JWT accepted on all three nodes
# Confirm tampered JWT rejected on all three nodes
# Rotate signing key — confirm old tokens rejected within TTL
```

---

## 8. Vertical Compliance Frameworks

When VPS(CO) generates the audit posture report, it maps document content to frameworks based on the `vertical` claim in the SSO JWT:

| Vertical | Primary Framework | Secondary |
|----------|-------------------|-----------|
| `energy` | NERC CIP | IEC 62443, NIST CSF |
| `defense` | CMMC Level 2 | NIST 800-171, DFARS |
| `nuclear` | 10 CFR 73.54 | NEI 08-09, NRC RG 5.71 |
| `healthcare` | HIPAA / HITECH | NIST 800-66, HITRUST |
| `manufacturing` | IEC 62443 | NIST SP 800-82, ISO 27001 |
| `water` | AWIA 2018 | ICS-CERT, NIST CSF |
| `data-center` | SOC 2 Type II | ISO 27001, FedRAMP |

---

## 9. Testing Procedure

### 9.1 Unit Tests — SDK Endpoints

```bash
# VPS(IN) compress/decompress round-trip
pnpm --filter @workspace/api-server exec vitest run src/sdk/nucleusCodec.test.ts

# Chain validation — tamper detection
pnpm --filter @workspace/api-server exec vitest run src/sdk/chainValidation.test.ts
```

### 9.2 Integration Smoke Test — VPS² (IN → PT)

```bash
# Upload a test document to VPS(PT) via VPS(IN) SDK
curl -X POST https://otcomply.com/intake/document \
  -H "Authorization: Bearer $TEST_JWT" \
  -F "file=@test-docs/sample-policy.pdf" \
  -F "vertical=energy"
# Expected: { bundleId, docCompCr: { hash: "..." }, status: "queued" }
```

### 9.3 End-to-End Smoke Test — VPS³ (IN → PT → CO)

```bash
# 1. Upload on VPS(PT)
BUNDLE_ID=$(curl -s ... | jq -r '.bundleId')

# 2. Poll VPS(CO) for compliance report
curl https://gpcybersecurity.com/compliance/report/$BUNDLE_ID \
  -H "Authorization: Bearer $TEST_JWT"
# Expected: { auditPosture: { score: ..., frameworks: [...] }, complianceCr: { hash: "..." } }
```

### 9.4 Tamper Detection Test

```bash
# Flip a single byte in a DOC-COMP-CR receipt
# Present the tampered chain to VPS(IN) /sdk/chain/validate
# Expected: { valid: false, firstBreak: { index: 2, receipt: {...} } }
# Expected: VPS(CO) returns 403 with tamperReport
```

---

## 10. Security Considerations

| Risk | Mitigation |
|------|-----------|
| Raw document exposure in transit | Per-object AES-256-GCM authenticated ciphertext transits only over mutually authenticated encrypted transport; Nucleus compression is not a confidentiality control |
| AI output injection | All AI outputs are PCM-receipted before crossing boundaries |
| SSO key compromise | RS256 asymmetric — private key on VPS(IN) only; rotation procedure in §7.4 |
| Chain forgery | HMAC-SHA256 chains; VPS(IN) is the only receipt minting authority |
| Replay attack | Each receipt includes timestamp + prevReceiptHash — stale replays fail chain sequence check |
| VPS(PT) compromise | Ciphertext only; raw bytes require recipient/purpose authorization plus ciphertext, policy, key-envelope, codec-round-trip, and receipt verification inside the approved enclave |
| VPS(CO) AI manipulation | VPS(CO) AI runs in local governance boundary; outputs cannot cross without VPS(IN) mint |

---

## 11. Glossary

| Term | Definition |
|------|-----------|
| VPS² | VPS-squared — a two-node governance relationship where one VPS is the authority and the other is a consumer of receipted artifacts |
| VPS³ | Three-node instantiation: VPS(IN) → VPS(PT) → VPS(CO) |
| VPS(IN) | The governance origin node. Issues SSO, mints all receipts, hosts the SDK |
| VPS(pass-through) | The document intake node (otcomply.com). Compresses and seals; never stores raw bytes |
| VPS(compliance) | The compliance output node (gpcybersecurity.com). Validates chain, decompresses, maps to frameworks |
| NucleusBundle | The data structure transmitted between VPS nodes: { compressedBytes[], receipts[] } |
| PCM^rtos | Persistent Cryptographic Manifest, RTOS variant — receipts bind RTOS task context |
| DOC-COMP-CR | Document Compression Receipt — minted per document by VPS(IN) /sdk/compress |
| DOC-SEAL-CR | Document Seal Receipt — minted by VPS(PT) over the full bundle |
| CHAIN-VALID-CR | Chain Validation Receipt — minted by VPS(IN) on successful chain/validate call |
| COMPLIANCE-CR | Compliance Receipt — minted by VPS(CO) on audit posture report generation |

---

*Guardian Posse, LLC · Nucleus Codec Deployment SDK v1.0 · PCM^rtos · VPS² / VPS³ Architecture*  
*Internal specification — not for distribution without written authorization*
