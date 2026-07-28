# Raspberry Pi — Nucleus SDK Full Install
## Encoder · Decoder · GCQ Codebook · PCM^RTOS Field Deployment

**Guardian Posse, LLC · Kojie.Works**
**Version:** 1.0 · **Date:** 2026-07-28
**Classification:** Field Operations — Authorized Operators Only

---

## Before You Start

### What This Document Covers

This guide installs the complete Guardian Posse Nucleus Codec SDK on a Raspberry Pi,
including:

- **SpiderClaw™ base system** — Node.js API server, nginx, PostgreSQL, Ollama inference
- **GCQ Codebook** — the domain-optimised K=16 centroid table that both field servers load
- **Nucleus Encoder** — field server on port `7340`, `NEURPAC_MODE=encoder`
- **Nucleus Decoder** — field server on port `7341`, `NEURPAC_MODE=decoder`
- **PCM^RTOS receipts** — CRTA chain running per-block on every encode/decode operation

### Hardware Requirements

| Spec | Minimum | Recommended |
|------|---------|-------------|
| Board | Raspberry Pi 4 | Raspberry Pi 5 |
| RAM | 4 GB | 8 GB |
| Storage | 32 GB microSD (Class 10) | 64 GB+ SSD via USB-3 |
| OS | Raspberry Pi OS Lite 64-bit (Bookworm) | Same |
| Power | USB-C 5V 3A | Official Pi 5 PSU |
| Network | Ethernet (install phase) | Ethernet or air-gap after install |

> **Air-gap deployments:** Ethernet is required during installation for package
> downloads. After install the Pi runs fully offline — all inference, codec, and
> compliance operations are local.

### Model Selected Automatically by RAM

The installer detects RAM and selects the inference model automatically:

| RAM | Model | Notes |
|-----|-------|-------|
| ≥ 8 GB | `llama3.1:8b` | Full capability; recommended for production |
| 4–8 GB | `llama3.2:3b` | Best fit for Pi 4 4 GB |
| < 4 GB | `tinyllama:1.1b` | Lightweight fallback only |

You can override this with `--model=<name>` on the install command.

---

## Part 1 — Base System Install

### Step 1.1 — Flash the SD Card

On your **build machine** (Mac/Linux/Windows):

1. Download **Raspberry Pi Imager** from `raspberrypi.com/software`
2. Choose OS: **Raspberry Pi OS Lite (64-bit)**
3. In Advanced Settings (`⚙` gear icon):
   - Set hostname: `spiderclaw-1` (or `spiderclaw-2` for the second node)
   - Enable SSH; set username/password or paste your public key
   - Set your WiFi credentials if not using Ethernet
4. Flash, then insert the card into the Pi and power on

### Step 1.2 — First SSH Connection

```bash
# From your build machine — wait ~60 s after power-on for the Pi to boot
ssh guardian@spiderclaw-1.local

# If .local doesn't resolve, use the IP directly
ssh guardian@<pi-ip-address>
```

### Step 1.3 — Copy the Install Bundle to the Pi

On your **build machine**, from the repo root:

```bash
# Build the application bundle (run once; takes 2–4 minutes)
bash scripts/spiderclaw-pi/bundle-app.sh

# Copy the bundle and all install scripts to the Pi
scp scripts/spiderclaw-pi/dist/spiderclaw-bundle.tar.gz \
    guardian@spiderclaw-1.local:/tmp/

scp scripts/spiderclaw-pi/{install.sh,provision-db.sql,provision-keys.mjs,\
spiderclaw-nginx.conf,spiderclaw.service,wait-for-ollama.sh,\
smoke-test.sh,firstboot-setup.sh} \
    guardian@spiderclaw-1.local:/tmp/
```

### Step 1.4 — Run the Installer

SSH into the Pi, then run as root:

```bash
ssh guardian@spiderclaw-1.local

# Switch to root
sudo -i

# Move to the working directory
cd /tmp

# Standard install (auto-selects model based on RAM)
sudo bash install.sh

# Optional overrides:
#   sudo bash install.sh --model=llama3.2:3b   # force model selection
#   sudo bash install.sh --port=8080            # force API port
#   sudo bash install.sh --with-isabelle        # include formal proof harness
#   sudo bash install.sh --api-only             # skip nginx web apps
```

**Expected duration:** 15–45 minutes (dominated by `ollama pull` for the model).

### Step 1.5 — Installer Phases (What You'll See)

The installer runs 7 phases. Confirm each one prints a green ✓ before continuing.

```
▶ Phase 1 — Site Lace: detecting hardware
  ✓ Architecture: aarch64
  ✓ RAM: 4096 MB
  ✓ Board: Raspberry Pi 4 Model B Rev 1.5
  ✓ Selected model: llama3.2:3b
  ✓ SCSL-CR lace receipt written → /etc/spiderclaw/keys/scsl-receipt.json

▶ Phase 2 — Installing Node.js 20 LTS
  ✓ Node.js v20.x.x installed

▶ Phase 2 — Installing nginx
  ✓ nginx installed

▶ Phase 2b — PostgreSQL + database
  ✓ PostgreSQL installed and running
  ✓ Database 'spiderclaw' created
  ✓ SCDB-CR receipt written

▶ Phase 3 — Pulling Ollama model llama3.2:3b
  ✓ Model pull complete
  ✓ SCMP-CR receipt written

▶ Phase 4 — Key Provisioning
  ✓ ECDSA P-256 genesis key pair generated
  ✓ Genesis bundle signed
  ✓ SCGN-CR receipt written → /etc/spiderclaw/keys/genesis-bundle.json

▶ Phase 5 — Installing systemd service
  ✓ spiderclaw.service installed and enabled

▶ Phase 6 — Web apps deployed via nginx
  ✓ Guardian Posse QS deployed
  ✓ Guardian Posse PCM^RTOS deployed
  ✓ Nuclear D&D Tools deployed

▶ Phase 7 — Launch
  ✓ SpiderClaw API started on :8080
  ✓ nginx started
  ✓ Installation complete
```

If any phase shows a red ✗, stop and see [Troubleshooting](#part-5--troubleshooting).

---

## Part 2 — GCQ Codebook Generation

The Nucleus Codec field servers use a **GCQ (Geometric Centroid Quantization)
codebook** to assign codewords. Two codebook modes exist:

| Mode | Description | When to use |
|------|-------------|-------------|
| **Default (uniform)** | 16 equidistant initial centroids | OK for demos; higher initial distortion |
| **Pre-built (LBG-optimised)** | Centroids tuned by LBG over 4000+ training vectors | Required for production; lower distortion from block 1 |

For any production Pi deployment, **always generate the pre-built codebook.**

### Step 2.1 — What the Builder Does

```
Training data (4,064 vectors)
  ├── 4,000 uniform-random 2-byte vectors (covers full 16-bit space)
  └──    64 edge patterns (0x00, 0xFF, 0xAA, 0x55, ... × 8 = 64 pairs)
          │
          ▼
LBG algorithm (max 300 iterations)
  ├── Assignment: each vector → nearest centroid (Hamming distance)
  └── Update: GCQ bitwise-majority vote per cluster
          │ Converges when |ΔDistortion| < 0.1
          ▼
K=16 centroids  →  .nucleus/codebook.json  (16 CodebookEntry records)
```

**Patent basis:** GP-#34 (GCQ — Geometric Centroid Quantization), filed 2026-07-07.
The formal proof that GCQ bitwise-majority minimises total Hamming distance over a
cluster lives in `formal/LeapB/GCQ_Properties.thy`.

### Step 2.2 — Run the Codebook Builder

On the Pi (or on the build machine if running from the repo):

```bash
# From the repo root
bash scripts/offline/build-codebook.sh
```

Expected output:

```
Guardian Posse — Nucleus Codec Codebook Builder
Repo: /opt/spiderclaw

Running GCQ codebook generation...
(K=16 centroids, 2-byte blocks, LBG with bitwise-majority centroid)

[build-codebook] Guardian Posse Nucleus Codec — GCQ Codebook Builder
[build-codebook] K=16 centroids · 2-byte blocks · max 300 iterations
[build-codebook] Generating 4064 training vectors...
[build-codebook] Running GCQ LBG optimisation...
[build-codebook] iter   1 · distortion=41823.0
[build-codebook] iter   2 · distortion=38140.0
...
[build-codebook] Converged after 47 iterations.

[build-codebook] ✓ Codebook saved: /opt/spiderclaw/.nucleus/codebook.json
[build-codebook] Centroids (hex):
  [ 0]  00 00
  [ 1]  0f 0f
  ...
  [15]  ff ff
[build-codebook] Done. Field servers will load this codebook at startup via NUCLEUS_CODEBOOK_PATH.

✓ Self-check passed: 16 entries in /opt/spiderclaw/.nucleus/codebook.json

The Nucleus encoder and decoder field servers will load this codebook
automatically on next startup (via NUCLEUS_CODEBOOK_PATH env var).
```

### Step 2.3 — Verify the Codebook

```bash
# Check the file exists and has 16 entries
node -e "
  const d = JSON.parse(require('fs').readFileSync('.nucleus/codebook.json', 'utf8'));
  console.log('codebookId  :', d.codebookId);
  console.log('algorithm   :', d.algorithm);
  console.log('trainingSize:', d.trainingSize);
  console.log('generatedAt :', d.generatedAt);
  console.log('entries     :', d.entries.length, '(expect 16)');
"
```

Expected:
```
codebookId  : neurpac-gcq-field-v1
algorithm   : LBG-GCQ-bitwise-majority
trainingSize: 4064
generatedAt : 2026-07-28T...
entries     : 16 (expect 16)
```

### Step 2.4 — Understanding the Codebook JSON

```jsonc
{
  "version": "1",
  "codebookId": "neurpac-gcq-field-v1",
  "generatedAt": "2026-07-28T14:00:00.000Z",
  "algorithm": "LBG-GCQ-bitwise-majority",
  "trainingSize": 4064,
  "codebookSize": 16,
  "blockBytes": 2,
  "entries": [
    {
      "idx": 0,           // Codeword index (0–15)
      "centroid": [0, 0], // 2-byte centroid value [byte0, byte1]
      "uses": 0,          // Reset to 0 on fresh load (APWR wear counter)
      "worn": false       // APWR wear flag (false on fresh load)
    }
    // ... 15 more entries
  ]
}
```

The `uses` and `worn` fields are **live state** — they evolve as the encoder runs.
The codebook file on disk is the **initial state** only; the field servers hold the
live copy in memory. Regenerate the file with `build-codebook.sh` to reset all
wear counters and re-optimise centroids.

---

## Part 3 — Starting the Full 4-Service Stack

### Step 3.1 — Environment Variables (set by install.sh)

The installer writes these to `.env.offline` (or `/etc/spiderclaw/.env`). Confirm
they are all present before starting:

```bash
grep -E "NUCLEUS|NEURPAC|PORT|DATABASE_URL|AI_PROVIDER|ENCLAVE" .env.offline
```

| Variable | Value | Purpose |
|----------|-------|---------|
| `NUCLEUS_ENCODER_URL` | `http://localhost:7340` | API proxy target for encode calls |
| `NUCLEUS_DECODER_URL` | `http://localhost:7341` | API proxy target for decode calls |
| `NUCLEUS_CODEBOOK_PATH` | `$REPO_ROOT/.nucleus/codebook.json` | Pre-built GCQ codebook path |
| `NEURPAC_PLATFORM_TOKEN` | `<generated>` | Bearer token for field server → API registration |
| `AI_PROVIDER_DEFAULT` | `local` | Forces all AI calls to local Ollama |
| `ENCLAVE_OFFLINE` | `1` | Activates default-deny egress guard |
| `NODE_ENV` | `production` | Production mode |
| `DATABASE_URL` | `postgresql://...` | PostgreSQL connection |
| `PORT` | `8080` | API server port |

### Step 3.2 — Start All Services

```bash
# From the repo root (or /opt/spiderclaw on the Pi)
bash scripts/offline/start.sh
```

The start script brings up **4 services in sequence** and waits for each to be
ready before starting the next:

```
Step 1/4  PostgreSQL                   (already running via systemd)
Step 2/4  Ollama                       (already running via systemd)
Step 3/4  API Server        :8080      (starts; waits up to 20 s)
Step 4/4  Nucleus Encoder   :7340  ─┐  (starts together; waits 15 s each)
          Nucleus Decoder   :7341  ─┘
Step 5/4  Guardian QS       :5173      (opens browser automatically)
```

Expected final banner:
```
Offline edition is running (4 services). Press Ctrl+C to stop.
  API server:      http://localhost:8080
  Nucleus Encoder: http://localhost:7340  (POST /encode, GET /health)
  Nucleus Decoder: http://localhost:7341  (POST /decode, GET /health)
  Guardian QS:     http://localhost:5173
```

> **On Pi with `--no-open`:** The systemd service passes `--no-open` automatically
> so the browser launch is suppressed. Access Guardian QS from your build machine
> at `http://spiderclaw-1.local:5173`.

### Step 3.3 — What Each Field Server Does at Startup

Both field servers follow the same startup sequence:

```
1. Read NUCLEUS_CODEBOOK_PATH
   └─ Parse JSON → validate entries.length === 16
   └─ If valid: load as initialCodebook (pre-built centroids)
   └─ If missing/invalid: log warning → use uniform initial centroids

2. Create NucleusClient
   └─ POST $NUCLEUS_API_URL/api/nucleus/register
      → { nodeId, mode, label, port, codebookLoaded }
   └─ Start heartbeat loop (every 30 s)

3. Express server listens on 0.0.0.0:$PORT

4. Ready log:
   [neurpac-field] OtCOMPLY Encoder (encoder) listening on 0.0.0.0:7340
   [neurpac-field] node-id=encoder-node-<pid>
   [neurpac-field] nucleus=http://localhost:8080/api
```

---

## Part 4 — Verifying the SDK

### Step 4.1 — Health Check Both Field Servers

```bash
# Encoder health
curl -s http://localhost:7340/health | python3 -m json.tool

# Decoder health
curl -s http://localhost:7341/health | python3 -m json.tool
```

Expected response for each:
```json
{
  "ok": true,
  "mode": "encoder",
  "nodeId": "encoder-node-12345",
  "uptime": 42,
  "blocksProcessed": 0,
  "chainDepth": 0,
  "codebookLoaded": true
}
```

> **`codebookLoaded: true`** confirms the pre-built GCQ codebook was found and
> validated (16 entries). If this is `false`, re-run `build-codebook.sh` and
> restart the field servers.

### Step 4.2 — Check the Aggregated Status via API Proxy

```bash
# The API server aggregates both field servers into a single status response
curl -s http://localhost:8080/api/nucleus/status | python3 -m json.tool
```

Expected:
```json
{
  "encoder": {
    "ok": true,
    "chainDepth": 0,
    "codebookLoaded": true
  },
  "decoder": {
    "ok": true,
    "chainDepth": 0,
    "codebookLoaded": true
  },
  "bothUp": true
}
```

If `bothUp` is `false`, see [Troubleshooting § Field Servers Not Starting](#field-servers-not-starting).

### Step 4.3 — Run an Encode/Decode Round-Trip

This is the definitive SDK verification. Every encode call mints a **CRTA receipt**
(HMAC-SHA256, chained) and returns a codeword. The decode call verifies the chain
and returns the original bytes.

```bash
# Encode 4 bytes (hex: "deadbeef")
curl -s -X POST http://localhost:7340/encode \
  -H "Content-Type: application/json" \
  -d '{"hexData": "deadbeef"}' | python3 -m json.tool
```

Expected:
```json
{
  "ok": true,
  "blocks": [
    {
      "seq": 0,
      "hexIn": "dead",
      "codeword": 9,
      "centroidHex": "cc cc",
      "distanceBits": 4,
      "apwrRotated": false,
      "forgetGate": 1.0,
      "normAdmitted": true,
      "prevTag": "0000...0000",
      "crtaTag": "a3f2...e91b",
      "encodeMs": 0.4
    },
    {
      "seq": 1,
      "hexIn": "beef",
      "codeword": 11,
      "centroidHex": "bb ee",
      "distanceBits": 3,
      "apwrRotated": false,
      "forgetGate": 0.997,
      "normAdmitted": true,
      "prevTag": "a3f2...e91b",
      "crtaTag": "c8d1...7f4a",
      "encodeMs": 0.3
    }
  ],
  "sessionId": "a1b2c3d4e5f6g7h8",
  "chainDepth": 2
}
```

**Key fields to verify:**

| Field | What it proves |
|-------|---------------|
| `crtaTag` | HMAC-SHA256 over `{seq, prevTag, blockHex, codeword, codebookId}` — GP-#01 CRTA |
| `prevTag` on block 1 == `crtaTag` on block 0 | Chain integrity — each block binds to the previous |
| `apwrRotated` | APWR wear leveling (GP-#36) fired if true — expected false on fresh codebook |
| `forgetGate` | KWW phase-coherence gate (PCM-II) — 1.0 at t=0, decays with inter-block delay |
| `codebookLoaded` in /health | Pre-built GCQ centroids (GP-#34) are active |

### Step 4.4 — Verify PCM^RTOS Receipt Chain

The API proxy endpoint exposes the aggregated chain depth and field server state
for the NucleusStatus dashboard component:

```bash
# Check embedded codec state (admin endpoint; requires ADMIN_KEY header)
curl -s http://localhost:8080/api/nucleus/field-server/state \
  -H "x-admin-key: $ADMIN_KEY" | python3 -m json.tool
```

Expected:
```json
{
  "ok": true,
  "active": false,
  "encoderUp": true,
  "decoderUp": true,
  "blocksEncoded": 2,
  "blocksDecoded": 0,
  "chainDepth": 2,
  "startedAt": null,
  "lastReceiptId": null,
  "nodeId": "pi-node-spiderclaw-1"
}
```

> `active: false` is correct here — the **embedded** fallback codec is off.
> The real field servers on :7340/:7341 are the live path (confirmed by `encoderUp: true`).

### Step 4.5 — Run the Smoke Test

The smoke test validates all 12 system areas in a single pass:

```bash
# Full smoke test with JSON output
sudo bash /tmp/smoke-test.sh --json

# API endpoints only (no inference call, no egress check)
sudo bash /tmp/smoke-test.sh --api-only

# Quiet mode (failures only)
sudo bash /tmp/smoke-test.sh --quiet
```

A passing run ends with:
```
══════════════════════════════════════════════════════════════
 SMOKE TEST RESULT
══════════════════════════════════════════════════════════════
 Passed  : 33
 Failed  : 0
 Skipped : 0
══════════════════════════════════════════════════════════════
 ✓ PASS — node is production-ready
══════════════════════════════════════════════════════════════
```

The JSON report is written to `/tmp/sc-smoke-<timestamp>.json`. Keep this file
as the node's commissioning record.

---

## Part 5 — Troubleshooting

### Codebook Not Loading

**Symptom:** `codebookLoaded: false` in `/health` response.

```bash
# Confirm the file exists and has the right shape
ls -la .nucleus/codebook.json
node -e "
  const d = JSON.parse(require('fs').readFileSync('.nucleus/codebook.json','utf8'));
  console.log('entries:', d.entries?.length);
"

# Regenerate if missing or wrong
bash scripts/offline/build-codebook.sh

# Restart field servers
# (Ctrl+C the start.sh session and re-run, or send SIGTERM to the field server PIDs)
```

### Field Servers Not Starting

**Symptom:** `/health` on :7340 or :7341 returns connection refused.

```bash
# Check if the port is already in use
ss -tlnp | grep -E '7340|7341'

# Kill any stale processes
kill $(lsof -t -i:7340) 2>/dev/null || true
kill $(lsof -t -i:7341) 2>/dev/null || true

# Confirm Node.js >= 20 is installed
node --version   # must be v20.x.x or higher

# Re-run start.sh — it will wait up to 15 s for each field server
bash scripts/offline/start.sh
```

### API Server Not Ready (Field Servers Timeout)

`start.sh` waits 20 s for the API server before starting field servers. If the API
server does not come up in time:

```bash
# Check for crashes
cat /tmp/api-server-offline.log | tail -50

# Common cause: DATABASE_URL not set or Postgres not running
grep DATABASE_URL .env.offline
pg_isready

# Restart Postgres then retry
sudo systemctl start postgresql
bash scripts/offline/start.sh
```

### Encoder Producing APWR Rotations Immediately

If `apwrRotated: true` appears on early blocks (seq < 100), the codebook may be
stale from a previous high-volume session with many worn entries.

```bash
# Regenerate a fresh codebook (resets all use counters)
bash scripts/offline/build-codebook.sh

# The next start.sh invocation picks up the clean codebook automatically
```

### Egress Guard Blocking API Calls

**Symptom:** API calls return 403 with `{"error":"egress_denied"}` in offline mode.

```bash
# Confirm the posture endpoint
curl -s http://localhost:8080/api/enclave/posture | python3 -m json.tool
# Expected: { "policy": "default-deny", "offlineMode": true }

# All inter-service calls must use localhost — never external URLs
# Confirm ENCLAVE_OFFLINE=1 in your env
grep ENCLAVE_OFFLINE .env.offline
```

### Resetting Everything

If the installation is in an inconsistent state, a clean reinstall is the fastest fix:

```bash
# From /tmp on the Pi, as root
sudo bash install.sh --model=llama3.2:3b

# Then immediately regenerate the codebook
bash scripts/offline/build-codebook.sh

# Then start
bash scripts/offline/start.sh
```

---

## Part 6 — PCM^RTOS Technical Reference

### Nucleus Codec Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                    Nucleus SDK — Field Architecture                  │
│                                                                      │
│  Raw bytes                                                           │
│      │                                                               │
│      ▼  (2-byte blocks)                                              │
│  ┌──────────────────────────────────────────────────────────┐       │
│  │  ENCODER  :7340                                          │       │
│  │                                                          │       │
│  │  1. KWW Gate (PCM-II)                                    │       │
│  │     f(Δt) = exp(-(Δt/τ)^β)   τ=700ms  β=0.75            │       │
│  │     normThreshold = 8 × gate                            │       │
│  │     block admitted if hammingWeight(block) ≥ threshold  │       │
│  │                                                          │       │
│  │  2. APWR Assignment (GP-#36)                             │       │
│  │     distance = hamming(block, centroid)                  │       │
│  │     + APWR_SCALE × 8 if entry is worn                   │       │
│  │     → bestIdx = argmin(distance)                        │       │
│  │                                                          │       │
│  │  3. GCQ Centroid Update (GP-#34)                         │       │
│  │     centroid[j] = GCQ_ALPHA × centroid[j]               │       │
│  │                 + (1 - GCQ_ALPHA) × block[j]            │       │
│  │     α = 0.80 (EMA sticky factor)                        │       │
│  │                                                          │       │
│  │  4. CRTA Tag (GP-#01)                                    │       │
│  │     payload = {seq, prevTag, blockHex, codeword,         │       │
│  │                codebookId}                               │       │
│  │     crtaTag = HMAC-SHA256(sessionKey, payload)          │       │
│  │     → prevTag = crtaTag (for next block)                │       │
│  │                                                          │       │
│  │  Output: { codeword, crtaTag, seq, ... } per block      │       │
│  └──────────────────────────────────────────────────────────┘       │
│                              │ NucleusBundle                        │
│                              │ (codewords + CRTA chain)            │
│                              ▼                                       │
│  ┌──────────────────────────────────────────────────────────┐       │
│  │  DECODER  :7341                                          │       │
│  │                                                          │       │
│  │  1. Chain Validation                                     │       │
│  │     For each block: verify HMAC-SHA256(sessionKey,       │       │
│  │     {seq, prevTag, blockHex, codeword, codebookId})     │       │
│  │     Any mismatch → tamperReport                         │       │
│  │                                                          │       │
│  │  2. Centroid Lookup                                      │       │
│  │     centroid = codebook[codeword]                       │       │
│  │     (approximate reconstruction of original block)      │       │
│  │                                                          │       │
│  │  Output: reconstructed bytes + chainValid flag          │       │
│  └──────────────────────────────────────────────────────────┘       │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### PCM^RTOS Receipt Types

Every codec operation produces one or more **PCM receipts** that are stored in
the PostgreSQL audit chain:

| Receipt | Trigger | Key Fields |
|---------|---------|-----------|
| `SCSL-CR` | Site Lace (Phase 1 of install) | arch, RAM, board, selectedModel |
| `SCDB-CR` | Database provisioned (Phase 2b) | dbName, dbUser, schemaHash |
| `SCMP-CR` | Model pull complete (Phase 3) | model, sha256, pullMs |
| `SCGN-CR` | Genesis keys provisioned (Phase 4) | keyFingerprint, hostname, genesisTs |
| `NFSC-CR` | Field server start/stop (admin) | nodeId, mode, startedAt |
| `DOC-COMP-CR` | Per-document encode operation | documentHash, compressionRatio, chainRef |
| `DOC-SEAL-CR` | Bundle seal (downstream) | bundleId, docCount, merkleRoot |
| `CHAIN-VALID-CR` | VPS³ chain validation | chainLength, valid, tipReceiptHash |

### GCQ Codebook Parameters

| Parameter | Value | Source |
|-----------|-------|--------|
| `CODEBOOK_SIZE` | 16 | 4-bit codewords (K=16) |
| `BLOCK_BYTES` | 2 | 2-byte bigram blocks |
| `GCQ_ALPHA` | 0.80 | EMA sticky factor (centroid update) |
| `TRAINING_SIZE` | 4,000 | Uniform-random training vectors |
| Edge coverage | 64 | 8×8 edge pattern pairs |
| Max LBG iterations | 300 | Hard stop |
| Convergence threshold | 0.1 | `\|ΔDistortion\| < 0.1` per iter |
| Centroid update | Bitwise majority vote | GCQ property: minimises Hamming |

### APWR Wear Parameters

| Parameter | Value | Meaning |
|-----------|-------|---------|
| `APWR_SCALE` | 4.0 | Wear penalty multiplier × 8 bits |
| `WEAR_MIN` | 5 | Minimum uses before "worn" flag |
| `WEAR_FACTOR` | 2.0 | ×avg-use threshold for worn entry |

An entry is marked `worn` when: `uses >= WEAR_MIN AND uses > avgUse × WEAR_FACTOR`.
A worn entry has its effective distance increased by `APWR_SCALE × 8 = 32 bits`,
steering new blocks toward less-used centroids.

### KWW Phase-Coherence Gate Parameters

| Parameter | Value | Meaning |
|-----------|-------|---------|
| `KWW_TAU_MS` | 700 | Time constant (ms) |
| `KWW_BETA` | 0.75 | Stretch exponent |
| Formula | `f(Δt) = exp(-(Δt/τ)^β)` | Gate value (0–1) |
| `normThreshold` | `8 × gate` | Hamming-weight admission threshold |

The gate decays toward 0 as inter-block delay grows. A block is admitted
(`normAdmitted: true`) when its Hamming weight ≥ threshold.

### CRTA Tag Chain (GP-#01)

Each block's `crtaTag` commits to:

```
HMAC-SHA256(
  sessionKey,
  JSON({ seq, prevTag, blockHex, codeword, codebookId })
)
```

The chain property: `prevTag` of block N = `crtaTag` of block N−1.
Block 0's `prevTag` is the 64-zero sentinel:
`"0000000000000000000000000000000000000000000000000000000000000000"`.

Any single-bit modification to any past block breaks the chain at that block —
detectable by the decoder's `chainValid` check.

---

## Part 7 — Multi-Node (2-Pi) Deployment

For production two-Pi deployments, run the full install on each Pi **independently**.
The genesis keys must be unique per node.

### Step 7.1 — Install on Both Pis

Repeat Parts 1–4 on each Pi with its own hostname:

```bash
# Pi 1
sudo bash install.sh       # hostname: spiderclaw-1
bash scripts/offline/build-codebook.sh
bash scripts/offline/start.sh

# Pi 2 (separate SSH session)
sudo bash install.sh       # hostname: spiderclaw-2
bash scripts/offline/build-codebook.sh
bash scripts/offline/start.sh
```

### Step 7.2 — Verify Key Isolation

Genesis hostnames **must differ** between nodes. If two nodes share a genesis
hostname, they may be mistaken for the same node in chain validation:

```bash
# Pi 1
node -e "
  const k=JSON.parse(require('fs').readFileSync('/etc/spiderclaw/keys/genesis-bundle.json','utf8'));
  console.log('Pi 1 genesis hostname:', k.hostname);
  console.log('Pi 1 key fingerprint :', k.publicKeyFingerprint);
"

# Pi 2 (SSH to spiderclaw-2)
node -e "
  const k=JSON.parse(require('fs').readFileSync('/etc/spiderclaw/keys/genesis-bundle.json','utf8'));
  console.log('Pi 2 genesis hostname:', k.hostname);
  console.log('Pi 2 key fingerprint :', k.publicKeyFingerprint);
"
```

The `publicKeyFingerprint` values must be different. If they match, a key
provisioning error occurred — re-run Phase 4 on the affected node:

```bash
sudo bash /tmp/provision-keys.mjs
```

### Step 7.3 — VPS³ Cross-Node Registration (Optional)

In a two-Pi deployment where Pi 1 is the **Engine** (VPS-IN) and Pi 2 is the
**Fuel** (VPS-PT), configure Pi 2's field servers to register with Pi 1's API:

```bash
# On Pi 2: set the API URL to Pi 1
# Add to /etc/spiderclaw/.env or .env.offline:
NUCLEUS_API_URL=http://spiderclaw-1.local:8080/api
```

Then restart Pi 2's field servers. Pi 1's `/api/nucleus/status` will show both
the local field servers (Pi 1) and the remote field servers (Pi 2) in its registry.

---

## Part 8 — Quick Reference Card

```
┌─────────────────────────────────────────────────────────────────┐
│  NUCLEUS SDK — RASPBERRY PI QUICK REFERENCE                     │
│  Guardian Posse · PCM^RTOS                                      │
├─────────────────────────────────────────────────────────────────┤
│  SERVICE PORTS                                                  │
│    API Server      :8080    GET /health                         │
│    Nucleus Encoder :7340    POST /encode  · GET /health         │
│    Nucleus Decoder :7341    POST /decode  · GET /health         │
│    Guardian QS     :5173    Web UI                              │
│    Ollama          :11434   GET /api/version                    │
│    PostgreSQL      :5432    pg_isready                          │
├─────────────────────────────────────────────────────────────────┤
│  KEY FILES                                                      │
│    .env.offline              Environment config (mode 600)      │
│    .nucleus/codebook.json    GCQ codebook (16 entries)          │
│    .nucleus/state/           Field server live state            │
│    /etc/spiderclaw/keys/     Genesis key bundle + receipts      │
│    /var/log/spiderclaw/      Application logs                   │
├─────────────────────────────────────────────────────────────────┤
│  COMMANDS                                                       │
│    Build codebook    bash scripts/offline/build-codebook.sh     │
│    Start all (4)     bash scripts/offline/start.sh              │
│    Smoke test        sudo bash /tmp/smoke-test.sh --json        │
│    Check encoder     curl -s http://localhost:7340/health       │
│    Check decoder     curl -s http://localhost:7341/health       │
│    Check status      curl -s http://localhost:8080/api/         │
│                             nucleus/status                      │
├─────────────────────────────────────────────────────────────────┤
│  PCM PATENT BASIS                                               │
│    GP-#01  CRTA keyed tag chain (HMAC-SHA256, per block)        │
│    GP-#34  GCQ Geometric Centroid Quantization (codebook)       │
│    GP-#35  QVQ Quaternion VQ-VAE (kinematic streams)            │
│    GP-#36  APWR Write-Rotation Wear Leveling                    │
│    PCM-II  KWW Phase-Coherence Gate                             │
│    PCM-I   Wear Oracle (entry use tracking)                     │
│    All filed 2026-07-07                                         │
└─────────────────────────────────────────────────────────────────┘
```

---

## Appendix A — Manual Field Server Start (without start.sh)

When you need to start the encoder and decoder independently — for debugging,
testing a single mode, or running in a different environment:

```bash
# Prerequisites: API server already running on :8080
# and .nucleus/codebook.json exists

export REPO_ROOT="$(pwd)"
export _API_BASE="http://localhost:8080/api"
export _CODEBOOK="$REPO_ROOT/.nucleus/codebook.json"

# Encoder
PORT=7340 \
  NEURPAC_MODE=encoder \
  NUCLEUS_API_URL="$_API_BASE" \
  NUCLEUS_CODEBOOK_PATH="$_CODEBOOK" \
  NEURPAC_NODE_ID="encoder-$(hostname)" \
  NEURPAC_NODE_LABEL="$(hostname) Encoder" \
  pnpm --filter @guardian-posse/neurpac-sdk run dev &

# Decoder
PORT=7341 \
  NEURPAC_MODE=decoder \
  NUCLEUS_API_URL="$_API_BASE" \
  NUCLEUS_CODEBOOK_PATH="$_CODEBOOK" \
  NEURPAC_NODE_ID="decoder-$(hostname)" \
  NEURPAC_NODE_LABEL="$(hostname) Decoder" \
  pnpm --filter @guardian-posse/neurpac-sdk run dev &

# Wait for both
for port in 7340 7341; do
  for i in $(seq 1 15); do
    curl -sf "http://localhost:$port/health" >/dev/null && break
    sleep 1
  done
  echo "Field server :$port ready"
done
```

## Appendix B — Systemd Auto-Start After Reboot

The SpiderClaw systemd service auto-starts the API server. The Nucleus field
servers are started by `start.sh` which the service calls. Verify auto-start:

```bash
# Check service is enabled
systemctl is-enabled spiderclaw        # should output: enabled

# Check service is running after reboot
sudo reboot
# ... wait 60 s, then SSH back ...
systemctl status spiderclaw

# Confirm all 4 ports are listening
ss -tlnp | grep -E '8080|7340|7341|5173'
```

## Appendix C — Replacing the Codebook in a Running Deployment

The codebook file can be regenerated without reinstalling anything. The field
servers must be restarted to pick up the new file:

```bash
# 1. Regenerate (takes ~10 s)
bash scripts/offline/build-codebook.sh

# 2. Send SIGTERM to both field servers
#    (start.sh tracks ENCODER_PID / DECODER_PID — if you have them:)
kill $ENCODER_PID $DECODER_PID

# 3. Or kill by port
fuser -k 7340/tcp 7341/tcp

# 4. Restart just the field servers (not the full stack)
export _CODEBOOK="$(pwd)/.nucleus/codebook.json"
export _API_BASE="http://localhost:8080/api"

PORT=7340 NEURPAC_MODE=encoder NUCLEUS_API_URL="$_API_BASE" \
  NUCLEUS_CODEBOOK_PATH="$_CODEBOOK" \
  pnpm --filter @guardian-posse/neurpac-sdk run dev &

PORT=7341 NEURPAC_MODE=decoder NUCLEUS_API_URL="$_API_BASE" \
  NUCLEUS_CODEBOOK_PATH="$_CODEBOOK" \
  pnpm --filter @guardian-posse/neurpac-sdk run dev &

# 5. Verify new codebook is loaded
curl -s http://localhost:7340/health | python3 -m json.tool
# → "codebookLoaded": true
```

---

*Guardian Posse, LLC · Nucleus Codec Field SDK v1.0 · PCM^RTOS Pi Deployment Guide*
*All patents filed 2026-07-07. Internal technical document — authorized operators only.*
