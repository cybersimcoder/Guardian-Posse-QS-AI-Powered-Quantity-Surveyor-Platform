---
name: Nucleus Local Production Build
description: How the Nucleus Codec field servers run locally — ports, env vars, codebook, proxy routes, status UI.
---

## Nucleus Codec Local Production Architecture

### Field Server Ports
- **Encoder**: `http://localhost:7340` — `NEURPAC_MODE=encoder`
- **Decoder**: `http://localhost:7341` — `NEURPAC_MODE=decoder`
- Both started by `scripts/offline/start.sh` as background processes

### Key Environment Variables (written by install.sh)
- `SPIDERCLAW_STATE_DIR` = `$REPO_ROOT/.nucleus/state`
- `NUCLEUS_ENCODER_URL`  = `http://localhost:7340`
- `NUCLEUS_DECODER_URL`  = `http://localhost:7341`
- `NUCLEUS_CODEBOOK_PATH` = `$REPO_ROOT/.nucleus/codebook.json`

### Codebook Builder
- Shell: `scripts/offline/build-codebook.sh` (executable, has self-check)
- TS:    `lib/neurpac-sdk/src/bin/build-codebook.ts`
- npm:   `pnpm --filter @guardian-posse/neurpac-sdk run build:codebook`
- Output: `.nucleus/codebook.json` — 16 entries, CODEBOOK_ID, `entries: CodebookEntry[]`
- Algorithm: LBG with GCQ bitwise-majority centroid, K=16, 2-byte blocks, 4000+64 training vectors

### Codebook Loading (field server)
- `lib/neurpac-sdk/src/bin/neurpac-field.ts` reads `NUCLEUS_CODEBOOK_PATH` via `readFileSync`
- Validates `raw.entries.length === 16` before passing to `createFieldServer({ initialCodebook })`
- `lib/neurpac-sdk/src/server.ts` `FieldServerConfig.initialCodebook?: CodebookEntry[]`
- `lib/neurpac-sdk/src/codec.ts` `createSession(keyHex?, initialCodebook?)` — deep-copies array

### API Proxy Routes
- File: `artifacts/api-server/src/routes/nucleus-proxy.ts`
- Registered in `routes/index.ts` after `neurpacFieldRouter`
- `POST /api/nucleus/encode` → proxies to encoder:7340/encode
- `POST /api/nucleus/decode` → proxies to decoder:7341/decode
- `GET  /api/nucleus/status` → aggregates encoder + decoder /health + chainDepth (-1 sentinel, wire-ready)

### Status UI
- Component: `artifacts/guardian-qs/src/components/NucleusStatus.tsx`
- Polls `GET /api/nucleus/status` every 30 s via `getApiBase()`
- Renders green/red dots per node; "field servers offline · run start.sh" if both down
- Added to `artifacts/guardian-qs/src/pages/dashboard.tsx` between project header and project list

### start.sh Process Management
- Waits up to 20 s for API server health before starting field servers
- `ENCODER_PID` / `DECODER_PID` tracked (cleanup trap kills via `jobs -p`)
- Waits up to 15 s each for field server /health before starting Guardian QS
- Banner: "Offline edition is running (4 services). Press Ctrl+C to stop."

### TypeScript Gotcha
- `createFieldServer` required explicit return type `{ app: Application; client: NucleusClient }`
  to avoid TS2742 "inferred type cannot be named without reference to @types/express-serve-static-core"

**Why:** Field servers are GP's own Nucleus Codec processes — no third-party SDK. The LBG codebook builder is the domain-tuning step that reduces initial encoding distortion before any real data flows.

**How to apply:** When wiring any new component that talks to encoder/decoder, always go through `/api/nucleus/*` proxy — never hardcode :7340/:7341 in frontend code. `getApiBase()` + `/api/nucleus/status` is the canonical path.
