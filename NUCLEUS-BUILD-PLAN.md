# Guardian Posse — Nucleus Codec Local Production Build Plan
### Precision Spec · Build-by-Regulation · Compliance-Mapped

**Principle:** Write every step first. Self-check criteria defined before code is touched.
Each step maps to a compliance control. No step is considered done until its self-check passes.

---

## Compliance Map

| Step | CMMC L2 | NIST CSF 2.0 | FedRAMP |
|------|---------|--------------|---------|
| S-01 Rebrand codec comment | CM.2.061 (baseline config accuracy) | PR.IP-1 | CM-7 |
| S-02 State persistence | AU.2.041 (audit record retention) | PR.PT-1 | AU-3 |
| S-03 Field servers in start.sh | CM.2.061 (authorised software list) | PR.IP-1 | CM-2 |
| S-04 API proxy routes | AC.2.006 (least privilege path) | PR.AC-3 | SC-8 |
| S-05 Codebook build script | SI.2.214 (code integrity) | PR.DS-1 | SI-7 |
| S-06 Load pre-built codebook | CM.3.068 (config change control) | PR.IP-3 | CM-6 |
| S-07 Vertical status panel | SI.2.214 (continuous monitoring) | DE.CM-1 | SI-4 |
| S-08 INSTALL-LOCAL.md update | CM.2.061 (documented baseline) | PR.IP-1 | CM-7 |
| S-09 Nucleus status endpoint | CA.2.157 (security assessments) | ID.AM-1 | CA-7 |

---

## System Architecture (Local)

```
 Browser (guardian-qs :5173)
         │
         │  getApiBase() → localhost:8080
         ▼
 API Server (:8080)
         │  /api/nucleus/encode  → proxy →  Encoder Field Server (:7340)
         │  /api/nucleus/decode  → proxy →  Decoder Field Server (:7341)
         │  /api/nucleus/status  → health aggregate
         │  /api/nucleus/field/* → CRTA receipt chain
         │
         ├── Encoder (:7340) [NEURPAC_MODE=encoder]
         │     POST /encode  →  GCQ+APWR+KWW+CRTA  →  sends CRTA receipt to :8080
         │
         └── Decoder (:7341) [NEURPAC_MODE=decoder]
               POST /decode  →  verify CRTA chain, decompress
```

State persistence: `.nucleus/state/` (SPIDERCLAW_STATE_DIR)
Pre-built codebook: `.nucleus/codebook.json` (loaded by both field servers at startup)

---

## Step-by-Step Execution

### S-01 · Rebrand codec.ts honest-scope comment
**File:** `lib/neurpac-sdk/src/codec.ts` lines 14–16
**Change:** Remove reference to "AtomBeam NeurPac SDK". Replace with Guardian Posse Nucleus Codec framing.
**Self-check:** `grep -r "AtomBeam" lib/neurpac-sdk/src/` returns zero results.
**Compliance:** CM.2.061 — configuration records must accurately reflect owned assets.

### S-02 · Persist field-server state between restarts
**Files:** `scripts/offline/install.sh`, `.env.offline` template section
**Changes:**
  - `set_env_var "SPIDERCLAW_STATE_DIR" "$REPO_ROOT/.nucleus/state"` — tells neurpac-field router to write JSON snapshots
  - `set_env_var "NUCLEUS_ENCODER_URL" "http://localhost:7340"`
  - `set_env_var "NUCLEUS_DECODER_URL" "http://localhost:7341"`
  - `mkdir -p "$REPO_ROOT/.nucleus/state"` during install
**Self-check:** After `bash scripts/offline/start.sh` + Ctrl-C + restart, `GET /api/nucleus/field/nodes` still lists the encoder and decoder nodes.
**Compliance:** AU.2.041 — audit trail records must survive process restarts.

### S-03 · Start encoder + decoder in start.sh
**File:** `scripts/offline/start.sh`
**Changes:**
  - After api-server starts: wait up to 20 s for `:8080/health` to respond.
  - Launch encoder: `PORT=7340 NEURPAC_MODE=encoder NUCLEUS_API_URL=http://localhost:${PORT:-8080}/api NUCLEUS_CODEBOOK_PATH=$REPO_ROOT/.nucleus/codebook.json pnpm --filter @guardian-posse/neurpac-sdk run dev &`
  - Launch decoder: same with `PORT=7341 NEURPAC_MODE=decoder`
  - Wait up to 15 s for both `/health` endpoints.
  - Update `wait` at end to include `$ENCODER_PID $DECODER_PID`.
**Self-check:** `curl http://localhost:7340/health` returns `{"ok":true,"mode":"encoder",...}`.
**Compliance:** CM.2.061 — authorised software inventory must include all running processes.

### S-04 · Nucleus proxy routes in API server
**File:** `artifacts/api-server/src/routes/nucleus-proxy.ts` (new)
**Routes:**
  - `POST /api/nucleus/encode` — forward body to NUCLEUS_ENCODER_URL/encode
  - `POST /api/nucleus/decode` — forward body to NUCLEUS_DECODER_URL/decode
  - `GET  /api/nucleus/status` — aggregate health of encoder + decoder field servers
**Registration:** Add import + `router.use(nucleusProxyRouter)` in `routes/index.ts`
**Self-check:** `curl -X POST http://localhost:8080/api/nucleus/encode -H "Content-Type: application/json" -d '{"data":"SGVsbG8gV29ybGQ=","encoding":"base64"}'` returns a JSON payload with `codewords` and `blocks`.
**Compliance:** AC.2.006 — verticals access codec through one governed API path, not direct field-server calls.

### S-05 · Codebook build script
**Files:** `lib/neurpac-sdk/src/bin/build-codebook.ts` (new), `scripts/offline/build-codebook.sh` (new)
**Algorithm:** LBG with GCQ bitwise-majority centroid on 4,000 synthetic 2-byte training vectors. K=16, max 300 iterations. Output: `.nucleus/codebook.json`.
**Self-check:** After running `bash scripts/offline/build-codebook.sh`, `cat .nucleus/codebook.json | python3 -m json.tool` shows 16 entries each with `idx`, `centroid` (2-element array), `uses: 0`, `worn: false`.
**Compliance:** SI.2.214 — codebook is a signed artifact; its generation must be reproducible and auditable.

### S-06 · Field server loads pre-built codebook on startup
**Files:** `lib/neurpac-sdk/src/codec.ts`, `lib/neurpac-sdk/src/server.ts`, `lib/neurpac-sdk/src/bin/neurpac-field.ts`
**Changes:**
  - `createSession(sessionKeyHex?, initialCodebook?: CodebookEntry[])` — add optional param.
  - `FieldServerConfig.initialCodebook?: CodebookEntry[]` — pass through to session.
  - `neurpac-field.ts` — if `NUCLEUS_CODEBOOK_PATH` is set and file exists, parse + pass entries.
**Self-check:** Field server logs `[nucleus-field] loaded pre-built codebook: 16 entries from .nucleus/codebook.json`. Verify with `grep "codebook" /tmp/nucleus-*.log` or console output.
**Compliance:** CM.3.068 — configuration changes (codebook) controlled, logged, and traceable.

### S-07 · NucleusStatus component on Guardian QS
**File:** `artifacts/guardian-qs/src/components/NucleusStatus.tsx` (new)
**Behaviour:** Polls `GET /api/nucleus/status` every 30 s. Shows encoder/decoder live indicators. Shown in all environments (operators need to see this).
**Integration:** Import and render in `artifacts/guardian-qs/src/pages/Home.tsx` (or equivalent dashboard entry page).
**Self-check:** With field servers running, component shows green dots. With field servers stopped, shows red dots + "field servers offline — run start.sh".
**Compliance:** DE.CM-1 — continuous monitoring of security controls requires visible status.

### S-08 · INSTALL-LOCAL.md update
**File:** `INSTALL-LOCAL.md`
**New steps inserted after Step 10:**
  - Step 10.5: Build the Nucleus Codebook (`bash scripts/offline/build-codebook.sh`)
  - Step 10.6: Verify field servers are live (`curl` both `/health` endpoints)
  - Step 10.7: Smoke-test encode/decode roundtrip (one curl command)
**Self-check:** A new reader can follow all steps from Step 1 to Step 13 on a fresh macOS or Ubuntu machine without referring to any other document.
**Compliance:** CM.2.061 — documented baseline for authorised configuration.

### S-09 · Nucleus aggregate health endpoint
**Already covered by S-04** (`GET /api/nucleus/status` in nucleus-proxy.ts returns encoder + decoder health in one call). No separate file needed.
**Enhancement:** Status response includes `chainDepth` (count of CRTA receipts in `/api/nucleus/field/chain`) so operators can see the audit trail is growing.
**Self-check:** `curl http://localhost:8080/api/nucleus/status | python3 -m json.tool` shows `ok`, `encoder.up`, `decoder.up`, `chainDepth`, `ts`.

---

## Definition of Done

- [ ] S-01: `grep -r "AtomBeam" lib/neurpac-sdk/src/` → 0 results
- [ ] S-02: Node registration survives restart
- [ ] S-03: `curl localhost:7340/health` + `curl localhost:7341/health` → `ok:true`
- [ ] S-04: `POST /api/nucleus/encode` → 200 with `codewords` array
- [ ] S-05: `.nucleus/codebook.json` has 16 entries after running build-codebook.sh
- [ ] S-06: Field server startup log shows "loaded pre-built codebook"
- [ ] S-07: NucleusStatus renders in Guardian QS with live encoder/decoder state
- [ ] S-08: INSTALL-LOCAL.md Steps 10.5/10.6/10.7 present and accurate
- [ ] S-09: `GET /api/nucleus/status` returns `chainDepth` field

---

*Every step executed in this exact order. Self-check verified before the next step begins.*
*Authored: Guardian Posse · Nucleus Codec Production Hardening · 2026-07-25*
