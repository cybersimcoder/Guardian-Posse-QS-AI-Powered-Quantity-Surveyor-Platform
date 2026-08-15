# GP Unified Compression + Model Layer — Architecture Blueprint
**Filed:** 2026-08-15 · **Author:** Guardian Posse, LLC  
**Status:** Blueprint — no code changed yet

---

## Vision in One Sentence

Every byte that flows through the GP platform — calculator output, compliance posture, SSP/SAR/IR relay, automation triggers — is Nucleus-compressed, CRTA-sealed, and served to free local models through a GP-domain RAG layer so the intelligence chain is fast, verifiable, and works air-gapped.

---

## Three Layers, One Stack

```
┌────────────────────────────────────────────────────────────────────────────┐
│  LAYER 3 — Free Model Domain Adaptation (FAM-FDA)                          │
│  Ollama / Gemma3 / Llama3.2 + GP Corpus RAG                                │
│  "Models that know what CMMC AC.1.001 means in the nuclear context"        │
├────────────────────────────────────────────────────────────────────────────┤
│  LAYER 2 — Compression-First Platform Posture (FAM-CPP)                    │
│  Nucleus FastCodec on calculators · posture scorecards · OSCAL bundles     │
│  "Read = decompress + CRTA verify = human-readable + cryptographically proven"│
├────────────────────────────────────────────────────────────────────────────┤
│  LAYER 1 — GP Route Codec (FAM-GRC)                                         │
│  Nucleus encode/decode at API route level · CRTA-sealed cross-site relay   │
│  "SSP/SAR/IR data compressed before it leaves gpcybersecurity.com"         │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## Layer 1 — GP Route Codec (FAM-GRC)

### Problem
SSP, SAR, and Incident Response reports move between gpcybersecurity.com and guardian-qs in plain JSON. These are large documents (SSP = 200–500 KB, SAR = 50–150 KB, IR bundles = 10–40 KB per event). No compression, no proof of integrity in transit.

### Solution — GP_RTOS Route Middleware

```
gpcybersecurity.com (origin)
  │
  ├─ GRC-ENCODE middleware
  │    1. Nucleus FastCodec compress (LUT + nibble pack + Huffman)
  │    2. CRTA-seal the compressed blob (sha256 chain, seal_tag)
  │    3. Encode as base64 + embed seal_tag in header X-GP-CRTA
  │
  ▼  ← compressed + sealed ← smaller payload, tamper-evident
guardian-qs API server
  │
  └─ GRC-DECODE middleware
       1. Verify X-GP-CRTA seal_tag matches blob hash
       2. Nucleus decompress
       3. Forward clean JSON to route handler
       ↑ route sees normal JSON — codec is transparent
```

### GP_RTOS Harness Integration
The existing GP_RTOS harness (SHA-256 built-in, FreeRTOSConfig.h static-alloc, POSIX simulator) validates:
- **WCET gate** — encode + decode must complete under 50ms for route-level use
- **BOUNDARY check** — compressed size < original size (reject if codec inflates)
- **CRTA chain** — each encode emits a receipt; each decode verifies it

### Routes in scope (Phase 1)
| Route prefix | Data type | Compression target |
|---|---|---|
| `POST /api/rmf/ssp*` | System Security Plan | 60–80% reduction |
| `POST /api/arg/sar*` | Security Assessment Report | 55–75% reduction |
| `POST /api/sta/incident*` | Incident Response reports | 50–70% reduction |
| `GET /api/cea/evidence-pack*` | Compliance evidence bundles | 65–80% reduction |
| `POST /api/lsoa/relay*` | LSOA cross-site relay payloads | 40–60% reduction |

### Cross-Site Protocol
```
gpcybersecurity.com            guardian-qs (GP platform)
─────────────────             ────────────────────────
POST /api/relay/outbound  →   compressed blob + X-GP-CRTA header
                         ←   receipt: { ok, seal_tag, bytes_in, bytes_out, ratio }
```
The relay endpoint at guardian-qs returns the compression ratio — every relay call proves its own efficiency.

### GP_RTOS Real-Time Harness (existing, reuse)
- File: `artifacts/api-server/src/rtos/gp-rtos-harness.ts`
- Add `runGrcBoundaryCheck(input, compressed)` — same PASS/WARN/FAIL gate pattern
- WCET budget: 50ms encode, 20ms decode (well within existing harness limits)

---

## Layer 2 — Compression-First Platform Posture (FAM-CPP)

### Problem
Calculator outputs (QS, MDA, MARSSIM, EVM) and posture scorecards are stored as fat JSON blobs. When a compliance brief is generated, it's assembled from multiple tables, returned as 50–200 KB, rendered as text the user reads once. None of it is compressed. None of the reading proves the data is unmodified.

### Solution — Read = Decompress + Verify

```
WRITE PATH
  Calculator / Posture Engine output
      │
      ▼
  Nucleus compress → compressed_payload (BYTEA)
  CRTA seal       → seal_tag (TEXT)
  Store both in DB: { compressed_payload, seal_tag, created_at }
      │
      ▼
  DB row is ≤30% of original size
  
READ PATH (human-readable + verified)
  GET /api/[route]/[id]
      │
      ├─ Pull compressed_payload + seal_tag from DB
      ├─ CRTA verify seal_tag → integrity confirmed
      ├─ Nucleus decompress → original JSON
      ├─ Format as human-readable compliance brief
      └─ Response includes: { data, verified: true, seal_tag, ratio }
      
  The ACT OF READING IS THE VERIFICATION.
  User sees "✓ Verified" — not a badge, a cryptographic fact.
```

### Tables to compress (Phase 1)
| Table | Current avg size | Target after compression |
|---|---|---|
| `qs_schedule_snapshots` | 180 KB avg | ~45 KB |
| `legal_verify_runs` | 120 KB avg | ~30 KB |
| `source_code_seals` (manifest) | 200 KB avg | ~40 KB |
| `cea_evidence_packs` | 95 KB avg | ~24 KB |
| `arg_reports` | 160 KB avg | ~40 KB |

### Regulation-Driven Compliance Posture — Human Readable Flow
```
Raw posture score + CMMC/NIST/NRC citations
    │
    ├─ Nucleus compress → store (sealed)
    │
    ▼  ← on demand decode →
    
Regulation-Driven Compliance Brief:
  ┌─────────────────────────────────────────────────────┐
  │ CMMC Level 2 Posture: 87/110 practices              │
  │ ✓ Verified via CRTA seal: abc123…                   │
  │                                                      │
  │ AC.1.001 — Limit system access ............ PASS    │
  │ AC.2.006 — Use non-privileged accounts ..... WARN   │
  │   └─ Evidence: [3 CRTA receipts, 1 open POA&M]     │
  │                                                      │
  │ NRC 10 CFR 73.54 (Cyber) .................. PASS    │
  │ IEC 62443-3-3 SR 1.1 ..................... PASS     │
  └─────────────────────────────────────────────────────┘
  
  Nucleus decoded in 12ms · CRTA verified · chain intact
```

### Compression Posture Score (CPS) — extend existing
The FAM-SVE Sovereign Video Engine already defines CPS (0–100) as a compression efficiency metric. FAM-CPP extends this concept platform-wide:
- **CPS < 40** → payload refused (compression inflated, network load unacceptable)
- **CPS 40–70** → accepted, flagged for optimization
- **CPS 70–100** → green, platform-standard

---

## Layer 3 — Free Model Domain Adaptation (FAM-FDA)

### Problem
Free models (Ollama Gemma3:12B, Llama3.2:3B, Mistral:7B) have no knowledge of:
- CMMC Level 2 practice language
- NRC 10 CFR 50.55a / 73.54 regulatory citations
- GP's posture scoring methodology (CRTA, seal_tag, posture_score)
- SSP/SAR structure and what makes a control "implemented"
- Nuclear D&D terminology (MARSSIM, RWP, SFP, ALARA)

They hallucinate citations, misidentify control gaps, and produce briefs that read wrong to an auditor.

### Solution — GP Domain RAG Layer

```
GP Corpus (vector store, local)
  ├─ CMMC 2.0 Level 2 — 110 practices full text
  ├─ NIST SP 800-53 Rev 5 — all controls + supplemental guidance
  ├─ NRC regs — 10 CFR 50, 73, RG 5.71
  ├─ IEC 62443-3-3 SRs
  ├─ GP posture methodology — CRTA schema, seal_tag format, scoring rubric
  ├─ GP patent specs — FAM family definitions (compressed + indexed)
  ├─ Historical GP compliance briefs (anonymized) — what "PASS" looks like
  └─ GP calculator output format — QS, MDA, MARSSIM, EVM schema

Query flow:
  User question / posture request
      │
      ├─ Embed query → similarity search over GP Corpus
      ├─ Retrieve top-K chunks (K=5–8, max 2000 tokens)
      ├─ Build system prompt:
      │     [GP Domain Context: retrieved chunks]
      │     [GP Posture Schema: CRTA format, scoring rubric]
      │     [Instruction: answer only from retrieved context]
      └─ Send to free model (Ollama, local, no API cost)
             │
             └─ Response: accurate, citation-grounded, GP-vocabulary
```

### Free Model Selection by Task
| Task | Model | Why |
|---|---|---|
| CMMC control gap analysis | Gemma3:12B | Best reasoning at local scale |
| IR triage summary | Llama3.2:3B | Fast, fits in 8GB RAM |
| SSP section drafting | Mistral:7B-instruct | Instruction-following |
| Regulation citation lookup | Retrieval-only (no LLM needed) | Pure vector match |
| Posture score explanation | Gemma3:4B | Small, fast, good enough |

### Corpus Build Process
1. **Ingest** — pull CMMC, NIST, NRC docs (public PDFs → text chunks)
2. **Chunk** — 512-token overlapping chunks with metadata (source, section, framework)
3. **Nucleus compress** each chunk before storage (FAM-CPP applies here too)
4. **Embed** — use local nomic-embed-text (Ollama, free) to generate vectors
5. **Index** — pgvector extension on the existing Postgres DB (no new infra)
6. **Retrieve** — cosine similarity search, filter by framework tag

### Platform-Specific Prompt Engineering
GP models should speak GP. The system prompt always includes:
```
You are a GP Sovereign Compliance AI operating on the Guardian Posse platform.
You speak in CRTA-sealed posture language. You cite regulations by exact number.
You never hallucinate a control — if you cannot find it in context, say so.
Your output feeds a human-readable compliance brief that is cryptographically verified.
```

---

## How the Three Layers Connect — The Full SSP/SAR/IR Flow

```
gpcybersecurity.com — IR Report submitted
        │
        ▼
[FAM-GRC Layer 1] — GRC-ENCODE
  Nucleus compress IR payload (50KB → 15KB)
  CRTA seal → X-GP-CRTA: ir_seal_abc123
        │
        ▼ (compressed + sealed wire transfer)
        
guardian-qs POST /api/sta/incident
        │
[FAM-GRC Layer 1] — GRC-DECODE  
  Verify X-GP-CRTA → integrity confirmed
  Nucleus decompress → clean IR JSON
        │
        ▼
[FAM-FDA Layer 3] — Domain RAG enrichment
  Embed IR narrative → retrieve NIST IR-4, CMMC IR.2.093 context
  Free model (Gemma3:12B) → classify severity, map to control gaps
        │
        ▼
[FAM-CPP Layer 2] — Compress + seal enriched output
  Nucleus compress enriched IR analysis (120KB → 35KB)
  CRTA seal → analysis_seal_def456
  Store in DB (compressed)
        │
        ▼ (on demand read)

Compliance Brief — human readable:
  ┌─────────────────────────────────────────────────────┐
  │ INCIDENT RESPONSE BRIEF — IR-2026-0815-001          │
  │ ✓ CRTA Verified · Nucleus Decoded in 8ms            │
  │                                                      │
  │ Classification: Medium Severity (NIST IR-4 Level 2) │
  │ Control gap: IR.2.093 — Track/document/control      │
  │   incidents — 2 open POA&M items                    │
  │                                                      │
  │ Regulatory exposure: NRC 10 CFR 73.54 §(d)         │
  │   → Reported within required 1-hour window ✓        │
  │                                                      │
  │ Next action: Assign IR owner by 2026-08-22          │
  └─────────────────────────────────────────────────────┘
  
  Origin seal: ir_seal_abc123 (gpcybersecurity.com)
  Analysis seal: analysis_seal_def456 (guardian-qs)
  Chain intact: TRUE
```

---

## Build Sequence (Proposed)

### Sprint 1 — Route Codec (FAM-GRC)
- `artifacts/api-server/src/middleware/grcCodec.ts` — encode/decode Express middleware
- `artifacts/api-server/src/routes/relay.ts` — cross-site relay endpoint (POST /api/relay/outbound)
- Wire onto SSP, SAR, IR routes
- GP_RTOS WCET gate integration
- Estimated: 3–4 days

### Sprint 2 — Compression-First Posture (FAM-CPP)
- `artifacts/api-server/src/lib/nucleusCompress.ts` — wrapper around existing Nucleus codec
- DB migration: add `compressed_payload BYTEA, seal_tag TEXT, compression_ratio FLOAT` columns
- Read endpoints: verify + decompress before return
- Human-readable compliance brief formatter
- CPS score on every response
- Estimated: 4–5 days

### Sprint 3 — Free Model Domain Adaptation (FAM-FDA)
- pgvector extension + `gp_corpus_chunks` table
- Corpus ingest scripts (CMMC, NIST, NRC, GP patent specs)
- Local embed with nomic-embed-text (Ollama)
- RAG retrieval service + GP system prompt templates
- Wire into existing AI routes (replace hosted OpenAI calls with local RAG → Ollama)
- Estimated: 5–6 days

---

## What This Achieves

| Metric | Before | After |
|---|---|---|
| SSP relay payload size | 350 KB | ~90 KB |
| SAR relay payload size | 120 KB | ~30 KB |
| IR report relay size | 45 KB | ~12 KB |
| Compliance brief verified? | No | CRTA-verified on every read |
| AI cost per posture brief | ~$0.08 (GPT-4) | $0.00 (local Ollama) |
| Model IR citation accuracy | ~60% (hallucinations) | >90% (RAG-grounded) |
| Works air-gapped? | No | Yes (all three layers run offline) |

---

## Patent Inventory (new — to be filed)

| ID | Name | Summary |
|---|---|---|
| FAM-GRC-CR | GP Route Codec Receipt | Nucleus compress + CRTA-seal at Express middleware layer, transparent to route handlers |
| FAM-CPP-CR | Compression-First Posture Receipt | Read = decompress + verify; CPS score on every stored compliance artifact |
| FAM-FDA-CR | Free Model Domain Adaptation Receipt | GP corpus RAG + Ollama inference; no cloud dependency; platform-specific prompt engineering |

---

*This document is the authoritative blueprint. No code changes until this is reviewed and approved.*  
*Guardian Posse, LLC · Patent Pending · All rights reserved*
