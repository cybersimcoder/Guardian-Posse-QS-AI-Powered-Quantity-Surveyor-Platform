---
name: FAM-SCS Sovereign Code Seal
description: Merkle-tree + CRTA chain seal of source code (IP protection), NC2 compressed training pack delivery, and training pack optimizer pipeline.
---

# FAM-SCS Sovereign Code Seal

**Patent numbers:** GP-#2355 (SCSM), GP-#2356 (SCSV), GP-#2357 (SCSH), GP-#2358 (SCSO), GP-#2359 (SCSX)

## Source Code Merkle Seal (`sourceSeal.ts`)

- **DB table:** `source_code_seals` (id, root_hash, seal_tag, prior_tag, file_count, source_bytes, manifest JSONB, sealed_at TEXT)
- Bootstrap runs at server start; `[SCS] source_code_seals table ready`
- **Import path:** `import { pool } from "@workspace/db"` (not `../db.js`)
- Routes (all require `requireAuth`; seal creation also requires `requireAdmin`):
  - `POST /source-seal/seal` — scan dirs → Merkle root → CRTA seal → DB insert
  - `GET  /source-seal/latest` — most recent seal summary
  - `POST /source-seal/verify` — re-scan + compare to stored root; returns drift list
  - `GET  /source-seal/history` — full chain newest-first
  - `GET  /source-seal/proof/*` — Merkle proof for a single file path
- Wildcard proof route uses `req.params["0"]` pattern (not named `:encodedPath(*)`)
- Scans: `artifacts/api-server/src`, `lib/db/src`, `lib/neurpac-sdk/src`, `scripts`

## NC2 Compressed Training Pack Delivery (`kojie-hub.ts`)

- `GET /kojie/training-pack/:domain?compressed=1` — NC2-LZ77 v2 compressed base64 + manifest JSON
- `GET /kojie/training-pack/:domain?stats=1` — compression preview only (no payload)
- `GET /kojie/training-pack-stats` — all packs: size, compressed, ratio, tokenGain
- On-disk cache: `training-packs/.cache/{domain}.nc2` + `{domain}.manifest.json`
- Inline `compressTrainingPack()` helper in kojie-hub.ts — no external dep
- `TRAINING_PACK_ALLOWED` and `TRAINING_PACK_FAMILY` extracted as module-level constants

## Compress-Transfer Primitive (`nucleus-proxy.ts`)

- `POST /nucleus/compress-transfer` — body `{data, label}` → NC2-encode → CRTA HMAC seal
- Uses `nc2Encode` from embeddedCodec (always active, no external VPS needed)
- Returns: compressed base64, originalBytes, compressedBytes, ratio, sealTag, blockId, receiptId

## Training Pack Optimizer Script (`scripts/optimize-training-packs.ts`)

- Three passes: Jaccard dedup (threshold 0.72), boilerplate condensation (4 patterns), NC2 preview
- Run: `pnpm --filter @workspace/scripts exec tsx scripts/optimize-training-packs.ts [--write] [--pack DOMAIN]`
- With `--write`: updates JSONL in-place + writes `.cache/*.nc2` + `.cache/*.manifest.json`
- **Real numbers (6 packs, 60 rows total, 55.7KB raw):**
  - Overall: 1.32x more compliance signal per byte, 24.3% smaller after NC2
  - Per-pack ratios: ot-security 1.37x, doe-facility 1.36x, nuclear-dnd 1.36x, arcs-cert 1.29x, medical-device 1.29x, drone-c2 1.26x
  - 194 bytes boilerplate stripped from nuclear-dnd (receipt suffix patterns)
  - 0 near-duplicates found in current packs (all 10-example packs are unique)

## Why

- Source seal: CRTA-provable IP protection — any file tamper breaks the Merkle root, chain links prove no seal was backdated
- Compressed delivery: finite Pi model context windows get 1.32x more regulation/compliance training per token budget
- Boilerplate condensation: receipt suffix patterns repeated in 40+ examples add zero training signal; stripping them frees tokens for unique regulatory content
