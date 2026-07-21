---
name: CyberDoc V3→V2 Pipeline
description: Cybersecurity document upload pipeline — guardian-qs → AI analysis → Nucleus chain seal → gpcybersecurity.com relay; OTComply.com fully bypassed.
---

## Architecture
V3 (guardian-qs) → POST /api/cyberdoc/submit → AI analysis → CDOC-CR receipt → POST /api/cyberdoc/push-gpcyber → gpcybersecurity.com

## Backend
- Route file: `artifacts/api-server/src/routes/cyberdoc.ts`
- Registered in: `artifacts/api-server/src/routes/index.ts` (near authentiaad block)
- State dir: `~/.local/state/cyberdoc/` (store.json, push-queue.json, push-log.json)
- Endpoints: POST /cyberdoc/submit · GET /cyberdoc/list · GET /cyberdoc/:docId · POST /cyberdoc/push-gpcyber

## Frontend
- Page: `artifacts/guardian-qs/src/pages/CyberDocUpload.tsx`
- Route: `/cyber-doc-upload` (added to App.tsx)
- Hub card: "Cybersecurity Document Audit" added to CORE_PRODUCTS in hub.tsx (emerald tone, ShieldCheck icon)

## AI Analysis
- Primary: `AI_INTEGRATIONS_OPENAI_BASE_URL` with `AI_CYBERDOC_MODEL=gemini-2.5-flash`
- Fallback: structural heuristic (keyword/pattern matching) when AI model offline
- Prompt: classifies doc type, threat classification (IEC 62443/NIST 800-82/10 CFR 73.54), compliance gaps, AI authorship flag

## Chain Receipt (CDOC-CR)
- fingerprint = SHA-256(docText)
- compressedPayload = NeurPac-style SHA-256(risk+findings hash spine)
- chainTag = SHA-256(fingerprint:compressedPayload:prevTag:hmac[:16])
- chainHmac = HMAC-SHA-384(ephemeral key, payload JSON)

## Push to gpcybersecurity.com
- Endpoint: `${GP_RELAY_BASE_URL}/local-agent/api/relay/cyberdoc`
- Headers: X-SpiderClaw-Node, X-Seal-HMAC, X-Bundle-Type: cyberdoc-v1
- Payload: compressed findings only — NO raw document text ever leaves

**Why:** OTComply.com platform ownership was uncertain; bypassing it gives GP full control. OTCOMPLY_NODE_KEY not needed.
