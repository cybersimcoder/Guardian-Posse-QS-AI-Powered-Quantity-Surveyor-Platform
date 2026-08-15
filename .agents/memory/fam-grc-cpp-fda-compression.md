---
name: FAM-GRC/CPP/FDA Compression + Intelligence Layer
description: Nucleus route codec, compression-first posture, and GP-domain RAG for free model inference — three-layer stack built 2026-08-15.
---

# FAM-GRC / FAM-CPP / FAM-FDA — Compression + Intelligence Layer

## Summary
Three-layer unified compression + model stack. Blueprint at `ARCHITECTURE-COMPRESSION-MODEL.md`.

## Layer 1 — FAM-GRC GP Route Codec (GP-#2370–#2372)
- Middleware: `artifacts/api-server/src/middleware/grcCodec.ts`
  - `grcEncode(data)` → compressed+sealTag+cps
  - `grcDecode(compressed, sealTag)` → verified data
  - `grcRespond(res, data)` — compressed JSON response helper
  - `cpsScore(original, compressed)` → 0–100 CPS
- Routes: `artifacts/api-server/src/routes/grc-relay.ts`
  - `POST /grc/relay/encode` — compress+seal for outbound
  - `POST /grc/relay/inbound` — receive+verify from gpcybersecurity.com
  - `POST /grc/relay/decode` — decode+verify utility
  - `POST /grc/compress` — compress for DB storage
  - `GET  /grc/compliance-brief/:refType/:refId` — fetch+decompress+verify
  - `GET  /grc/status` — live CPS + relay stats
  - `GET  /grc/relay-log` — audit log
- Tables: `grc_relay_log`, `grc_compressed_store`

## Layer 2 — FAM-CPP Compression-First Platform Posture (GP-#2373–#2375)
- Library: `artifacts/api-server/src/lib/nucleusCompress.ts`
  - `cpCompress(data)` → `{ compressedPayload, sealTag, cps, receiptId, algorithm }`
  - `cpDecompress(payload, sealTag)` → `{ ok, verified, data, decodeMs }`
  - `cpBriefEnvelope(data, meta)` — human-readable verified response envelope
- Key principle: **Read = decompress + verify** — the act of reading IS the cryptographic proof.
- CPS thresholds: 70–100 = green, 40–69 = flagged, 0–39 = refused.

## Layer 3 — FAM-FDA Free Model Domain Adaptation (GP-#2376–#2379)
- Routes: `artifacts/api-server/src/routes/fda-corpus.ts`
  - `POST /fda/corpus/ingest` — add corpus chunk (CMMC, NRC, NIST, GP, IEC-62443)
  - `POST /fda/corpus/query` — retrieve top-K chunks via pg_trgm similarity
  - `POST /fda/infer` — RAG → Ollama (local, free) → OpenAI fallback
  - `GET  /fda/status` — corpus stats + model availability
  - `GET  /fda/corpus/chunks` — paginated chunk browser
- Tables: `fda_corpus_chunks` (with pg_trgm index), `fda_inference_log`
- Seeded: 12 GP-domain chunks at boot (CMMC L1/L2, NIST IR-4/AC-2, NRC 10 CFR 73.54/50.55a, IEC 62443 SR 1.1, GP CRTA schema, GP posture scoring, CMMC L2 summary, Nuclear D&D workflow)
- Ollama probe: `http://localhost:11434/api/tags` with 2s timeout; falls back to OpenAI proxy.
- Retrieval: `similarity(content, $1) > 0.05` cosine via pg_trgm; no pgvector needed yet.

## Frontend
- Page: `artifacts/guardian-qs/src/pages/GrcDashboard.tsx`
- Route: `/grc-dashboard`
- Nav: GlobalNav + Sidebar "Compression + Intelligence"
- Tabs: Route Codec (encode/decode UI) · Compression Posture (CPS spec + artifact table) · Domain RAG (inference + corpus browser) · Relay Log

## Critical import rules
- Pool: `import { pool } from "@workspace/db"` (NOT `../db/pool.js`)
- Crypto: `import crypto from "crypto"` (NOT `node:crypto` — tsx ESM quirk)
- Auth middleware: `import { requireAuth } from "../middleware/security.js"` (NOT auth.js)

**Why:** These import paths caused three separate API server boot crashes during build. Canonical pattern: grep `awb.ts` or `sourceSeal.ts` before writing new routes.

## SSP/SAR/IR Relay Flow (gpcybersecurity.com → guardian-qs)
1. Origin: `POST /grc/relay/encode` → get { compressed, sealTag }
2. Transit: send compressed + X-GP-GRC header
3. Receiver: `POST /grc/relay/inbound` → verify + decompress → clean JSON
4. Enrich: `POST /fda/infer` → RAG-grounded free model analysis
5. Store: `POST /grc/compress` → compressed_payload + seal_tag in DB
6. Read: `GET /grc/compliance-brief/:type/:id` → decompress + verify = human-readable + ✓ CRTA Verified
