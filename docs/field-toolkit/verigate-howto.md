# How To: VeriGate Telemetry Verification & Live Data Integration

**Doc:** VG-HOW-001 · **Rev:** A · **Issued:** 2026-07-04  
**Owner:** Guardian Posse engineering · **Status:** Current

---

## Overview

VeriGate is the Guardian Posse sub-millisecond verification gate for compressed telemetry streams. It sits at the decode boundary of an AtomBeam NeurPac encoder/decoder pipeline and runs seven deterministic checks on every decoded payload before the data reaches any mission system.

This document covers three levels of use:

| Level | What you are doing |
|---|---|
| **Demo** | Run the synthetic surrogate against the live gate in the browser |
| **Smoke test** | Exercise all 6 fault scenarios; confirm all verdicts match expected |
| **Live swap** | Replace the surrogate with AtomBeam's real SDK and real telemetry |

The gate code never changes between levels — only the source of the `PayloadEnvelope` changes.

---

## Part 1 — Using the VeriGate Demo (Surrogate Mode)

### 1.1 Open the page

Navigate to `/verigate` on the AtomBeam × Energration deployment.  
The page is a live, in-browser prototype — no server required for the edge gate.

### 1.2 Run a scenario

Click any of the six **Run** buttons to generate a synthetic telemetry payload and pass it through the gate:

| Scenario | What it simulates | Expected verdict |
|---|---|---|
| **Clean track** | Valid payload, current codebook | `verified` |
| **Codebook drift** | Unknown codebook version | `caveated` (soft) |
| **Silent corruption** | Field mutated after checksum stamp | `rejected` (hard) |
| **Codeword injection** | Physically impossible field value | `rejected` (hard) |
| **Cross-field incoherence** | Supersonic speed at ground level | `caveated` (soft) |
| **Forged codeword** | Valid payload, substituted codebook CRTA tag | `rejected` (hard, CRTA only) |

Click **Run All** to exercise all six in sequence. Each run produces a distinct receipt.

### 1.3 Read an attestation receipt

Every receipt has these key fields:

```
receiptId       — unique identifier for this verification pass
inputHash       — SHA-256 over the canonicalized PayloadEnvelope
codebookVersion — codebook version the decoder reported
checksRun       — list of individual check results (see Part 5)
verdict         — verified | caveated | rejected
confidence      — VTS score 0–100 (see §5.4)
latencyMicros   — hot-path wall time in microseconds
digest          — SHA-256 over the receipt body (tamper-evidence)
```

The **digest** is tamper-evidence for transport — it detects accidental corruption in transit. It is not a signature: authenticity comes from the core re-deriving the verdict from the raw payload.

### 1.4 Request a deep-check

On any receipt, click **Deep Check (Core)**. This uplinks the receipt and payload to the api-server core tier, which runs a multi-agent consensus pass and returns:

- `reconciledVerdict` — the core's verdict (should match the edge)
- `calibratedConfidence` — weighted-consensus confidence
- `stable` — whether a replay reproduced the same verdict
- `thresholdDelta` — optional edge threshold adjustment recommendation

Deep-check is off the hot path — it may take 2–10 seconds.

### 1.5 Relay status

The relay indicator in the top-right shows how many receipts have been forwarded to the Guardian Posse ledger (`ok` / `failed` / `pending`). A failed relay never blocks the edge gate — the local receipt is still valid.

---

## Part 2 — Integration Testbed Page

### 2.1 Open the testbed

Navigate to `/verigate-integration` (or click **Integration Testbed** in the VeriGate nav).  
This page is doc **VG-INTEG-001** — the production-readiness scaffold for swapping in AtomBeam's SDK.

### 2.2 Architecture at a glance

```
RPi 4 (encoder node)
  Nucleus Encoder → Codewords + CRTA tag → link

RPi 4 (decoder + edge node)
  Nucleus Decoder → PayloadEnvelope → VeriGate Edge Gate
                                      7 checks, <1 ms
                                      AttestationReceipt → core (C2)

API server (core)
  Deep-check consensus → Guardian Posse relay → durable ledger
```

The `NucleusSdk` interface is the only swap point. Everything to the right of it (gate, checks, VTS, receipts, relay) is unchanged.

### 2.3 Run the smoke test

Click **▶ Run All 6 Scenarios** in §3 of the testbed page. The summary badges must show:

- ✓ ALL VERDICTS MATCHED
- ✓ <1 ms REBUILD
- All digests OK

This is the surrogate baseline. Run this first; use the same button after live swap-in to confirm no regressions.

---

## Part 3 — Swapping In Live Telemetry Data

### 3.1 What AtomBeam provides

AtomBeam delivers:

- `nucleus-encoder` Docker image (linux/arm64)
- `nucleus-decoder` Docker image (linux/arm64)
- Codebook files (`.cb` format, one per codebook ID + version)
- Offline test suite (encoder/decoder self-tests)
- SDK documentation (encoder API, decoder API)

Run AtomBeam's offline test suite first and confirm it passes before connecting to VeriGate.

### 3.2 Implement the NucleusSdk interface

The full interface contract is in `artifacts/guardianposse-grid/src/data/atombeamAdapter.ts`. You need to implement (or wrap AtomBeam's client into) this shape:

```typescript
const sdk: NucleusSdk = {
  encoder:   /* AtomBeam encoder client */,
  decoder:   /* AtomBeam decoder client */,
  codebooks: /* AtomBeam codebook loader */,
  version:   "1.0.0",        // from AtomBeam SDK package.json
  mode:      "production",

  async healthCheck() {
    // return true if encoder/decoder/codebook are all reachable
  },
};
```

The four interfaces to implement:

| Interface | Methods | Key patent |
|---|---|---|
| `NeurPacEncoder` | `encode(block)`, `codebookId()`, `codebookVersion()`, `compressionMode()` | US11700013B2 |
| `NeurPacDecoder` | `decode(codeword)`, `codebookId()`, `codebookVersion()`, `isAsymmetric()` | US12566548B2 |
| `CodebookProvider` | `load(id, version)`, `listAvailable()`, `stats(id, version)` | US11422978B2 |
| `NeurPacSdk` | `encoder`, `decoder`, `codebooks`, `version`, `mode`, `healthCheck()` | — |

### 3.3 Provision CRTA keys out of band

CRTA (Codeword Round-Trip Attestation) is the only check that catches a forged or substituted codebook. It requires a shared HMAC-SHA256 key on both the encoder and the VeriGate edge gate.

```bash
# Generate a 32-byte key (64 hex chars)
openssl rand -hex 32
```

Set the key as a Docker secret (never in source control):

```bash
CRTA_KEY_ID="prod-link16-2026"          # human-readable label
CRTA_KEY="<64-hex-char output above>"   # the actual key
```

Add the key to the verifier config before smoke testing:

```typescript
import { DEFAULT_CONFIG } from "@workspace/verigate-edge";

const config = {
  ...DEFAULT_CONFIG,
  codewordKeys: {
    "prod-link16-2026": process.env.CRTA_KEY!,
  },
};
```

### 3.4 Register the codebook

Add the expected codebook ID and accepted versions to the verifier config:

```typescript
const config = {
  ...DEFAULT_CONFIG,
  codebooks: {
    "nrp-link16": { versions: ["1.1.0"] },    // update when AtomBeam releases new versions
    "nrp-uas-isr": { versions: ["2.0.0"] },
  },
  codewordKeys: { "prod-link16-2026": process.env.CRTA_KEY! },
};
```

A payload whose `codebook.version` is not in the accepted set receives a **soft** `caveated` verdict (drift check). This is intentional — it surfaces version mismatches without hard-rejecting.

### 3.5 Wire the adapter into the pipeline

Replace `makeTrack()` with the real codec at the single conversion point:

```typescript
import { buildPayloadEnvelope } from "@/data/atombeamAdapter";
import { verifyPayload }        from "@workspace/verigate-edge";

// One iteration of the production encode → decode → verify loop:
const sourceBlock = {
  bytes:      rawTelemetryBytes,   // 64, 128, or 200-bit segment
  sourceNode: "rpi-edge-A7",
  sequence:   blockCounter++,
};

const codeword = await sdk.encoder.encode(sourceBlock);
const frame    = await sdk.decoder.decode(codeword);
const envelope = buildPayloadEnvelope(frame, `pl-${Date.now()}-${frame.codeword.sequence}`);

const { receipt, timing } = verifyPayload(envelope, config);
// receipt.verdict, receipt.confidence, timing.totalMicros available immediately
```

Nothing else changes. The smoke test page, deep-check, relay — all still work.

### 3.6 Confirm <1 ms rebuild

After swap-in, check `timing.totalMicros` on a clean payload. On a modern host the edge gate runs in 100–400 µs. On a Raspberry Pi 4 (arm64) expect 400–900 µs — within the 1000 µs budget.

If latency exceeds the budget:
1. Confirm the codebook version is in the accepted set (version lookup is O(n) over the list).
2. Confirm CRTA key lookup is O(1) (keyed by `keyId` string in a flat object).
3. Run the gate as a compiled Node.js process, not via `tsx` or Vite.

---

## Part 4 — Raspberry Pi Docker Deployment

### 4.1 What you need

- Two Raspberry Pi 4 (4 GB+ RAM, arm64) — one for the transmit side, one for the receive/gate side
- Docker + Docker Compose installed on each RPi
- AtomBeam SDK Docker images loaded (`docker pull` or `docker load` from offline bundle)
- Codebook `.cb` files on each RPi (mounted as a read-only volume)
- CRTA key provisioned as an environment variable or Docker secret on both

### 4.2 Deploy the encoder node (RPi 1 — transmit side)

```bash
# On RPi 1
export CRTA_KEY_ID="prod-link16-2026"
export CRTA_KEY="<64-hex-char key>"
export DECODER_NODE="<IP of RPi 2>"

docker compose -f docker-compose.encoder.yml up -d
```

The encoder listens on port `8800` for raw telemetry frames (REST or gRPC per AtomBeam SDK docs) and forwards compressed codewords + CRTA tags to the decoder node.

### 4.3 Deploy the decoder + VeriGate edge node (RPi 2 — receive side)

```bash
# On RPi 2
export CRTA_KEY_ID="prod-link16-2026"
export CRTA_KEY="<64-hex-char key>"
export CORE_ENDPOINT="https://api.kojie.works/api-server/"

docker compose -f docker-compose.edge.yml up -d
```

Two containers start:
- `atombeam-decoder` on port `8801` — receives codewords, reconstructs telemetry frames
- `verigate-edge` on port `8802` — calls the decoder, runs the gate, emits receipts

### 4.4 Run the live smoke test

```bash
# From any host that can reach RPi 2
export EDGE_NODE="<IP of RPi 2>"
bash smoke-test.sh
```

Expected output (all 6 lines):
```
clean        verdict=verified   latency=XXXµs
drifted      verdict=caveated   latency=XXXµs
corrupted    verdict=rejected   latency=XXXµs
injected     verdict=rejected   latency=XXXµs
incoherent   verdict=caveated   latency=XXXµs
forged       verdict=rejected   latency=XXXµs
```

All six must match. The `forged` scenario failing to reject means the CRTA key is wrong or the encoder is not stamping tags — stop and fix before going live.

### 4.5 Connect to core (C2)

The `verigate-edge` container automatically uplinks rejected and caveated receipts to `CORE_ENDPOINT`. Verified receipts are sampled at a configurable rate. Monitor uplink health at `/api-server/verigate/status` on the core.

---

## Part 5 — Reading Verification Results

### 5.1 The three verdicts

| Verdict | Meaning | Trigger |
|---|---|---|
| `verified` | All checks passed | No failures |
| `caveated` | At least one soft failure | Drift, consistency, or range with soft severity |
| `rejected` | At least one hard failure | Checksum, range (hard), CRTA, schema |

A `caveated` payload **should** be reviewed but may be usable. A `rejected` payload **must not** be acted on.

### 5.2 Check families and IDs

| Check ID prefix | What it tests | Failure severity |
|---|---|---|
| `codebook.*` | Codebook ID exists and version is accepted | soft (drift) |
| `schema.*` | Required fields present, correct types | hard |
| `range.*` | Numeric fields within physical bounds | configurable (default hard) |
| `corruption.*` | SHA-256 checksum over decoded fields | hard |
| `consistency.*` | Cross-field physical plausibility | configurable (default soft) |
| `codeword.roundtrip` | CRTA tag recomputation (base) | hard |
| `codeword.chain` | CRTA chain binding (when prevTag present) | hard |
| `drift.*` | Decoded byte count within expected window | soft |

### 5.3 CRTA — why the forged codeword scenario matters

The CRTA check (`codeword.roundtrip`) is the only check that catches a substituted codebook. All other checks look at the decoded *data*; a perfect substitute produces a valid-looking payload. CRTA catches it because the encoder keyed the tag against the real codebook version — the recomputed tag against the claimed version won't match.

This is why the `forged` smoke scenario is a hard requirement: if it does not reject, the gate cannot detect codebook substitution attacks.

### 5.4 VTS confidence score

The VeriGate Trust Score (VTS) is a number from 0–100 computed as a weighted geometric mean of per-check reliabilities. It is designed so:

- A single hard check failure mathematically bounds the score well below 50.
- Raising any check's margin never lowers the score (monotone).
- These properties are proved in Isabelle/HOL and asserted at runtime by the OPM.

A score of 95–100 means all checks passed with comfortable margins. A score below 10 means at least one hard failure occurred. Use the `checkSensitivity` array on the receipt to identify which check would most improve the score.

### 5.5 Formal assertions (OPM)

The `formalAssertions` array on the receipt lists Outvoting-Prevention Monitor results — one entry per hard-failed check. Each asserts the machine-proved bound: a single hard failure cannot produce a score above `round(100 · ε_hard ^ (w_j / Σ w_i))`. A `passed: false` entry in this array is a security event — the runtime diverged from the formal spec. Report it immediately.

---

## Appendix A — Environment Variables

| Variable | Required on | Description |
|---|---|---|
| `CRTA_KEY_ID` | encoder, edge | Key identifier string (e.g. `prod-link16-2026`) |
| `CRTA_KEY` | encoder, edge | 64-hex-char HMAC-SHA256 key. Never committed to source. |
| `CORE_ENDPOINT` | edge | Full URL of the api-server core tier |
| `DECODER_NODE` | encoder | IP/hostname of the decoder RPi |
| `EDGE_NODE` | smoke test script | IP/hostname of the edge RPi |
| `FAST_PATH_BUDGET_MICROS` | edge | Latency budget in µs (default `1000`) |

---

## Appendix B — Adapter File Reference

| File | Purpose |
|---|---|
| `artifacts/guardianposse-grid/src/data/atombeamAdapter.ts` | TypeScript interface contract (NeurPacSdk, buildPayloadEnvelope) |
| `lib/verigate-edge/src/synthetic.ts` | Surrogate codec (makeTrack) — reference for what the production adapter must produce |
| `lib/verigate-edge/src/verifier.ts` | EdgeVerifier — the gate; verifyPayload() |
| `lib/verigate-edge/src/registry.ts` | VerifierConfig, DEFAULT_CONFIG, schema/codebook spec |
| `lib/verigate-contract/src/schemas.ts` | PayloadEnvelope, AttestationReceipt, CheckResult Zod schemas |

---

## Appendix C — Grounding Patents

| Patent | Claims relevant to this integration |
|---|---|
| US11700013B2 | Core encoder/decoder sourceblock-codeword architecture |
| US11232076B2 | Codeword bit-width (3–10 bits), sourceblock sizes (64/128/200 bits) |
| US12566548B2 | Asymmetric dual-codebook decode (data codebook only at receiver) |
| US12199643B1 | VQ-VAE edge encoder, LSTM temporal model, lossless/lossy mode |
| US12375101B1 | Lightweight edge encoder, edge/cloud computational split |
| US11687241B2 | Mismatch probability estimation, statistical profile per sourceblock |
| US11422978B2 | Codebook auto-retraining from stream statistical analysis |
| US20250291485A1 | Binary tree codebooks optimized for minimal-resource nodes (RPi class) |

VeriGate's verification constructions (CRTA, CRTA Chain Binding, VTS) are Guardian Posse inventions, not AtomBeam patents. They operate at the decode boundary regardless of which codec produced the payload.

---

## Part 6 — Reading the Nucleus Telemetry Monitor

**Route:** `/nucleus-telemetry`
**Nav path:** VeriGate Spec → Nucleus Telemetry (also reachable from Integration Testbed nav)

The NeurPac Telemetry Monitor runs a live illustrative NeurPac-profile codec against four mission profiles simultaneously through the VeriGate gate. Every frame is real: real codec, real CRTA tag, real `verifyPayload()` call. This is the primary tool for assessing FreeRTOS encoder node telemetry readiness before upgrading to SafeRTOS.

---

### 6.1 — Mission Profile Selector

Four profiles are available. Select one to tune the codec, schema, and frequency:

| Profile | Schema | Codebook | Frequency | Key signals |
|---|---|---|---|---|
| Link 16 Track | `link16.track` | `nrp-link16` | 10 Hz | Altitude + Speed |
| UAS ISR Mission | `uas.mission` | `nrp-uas-isr` | 5 Hz | Altitude + Battery % |
| C2 Command Stream | `link16.track` | `nrp-link16` | 2 Hz | Asset altitude + Heading |
| Sensor Fusion | `link16.track` | `nrp-link16` | 20 Hz | Speed + Heading |

The frequency drives the interval timer — Sensor Fusion (20 Hz) will accumulate 40 history frames quickly; C2 (2 Hz) builds up more slowly. Switching profiles resets history and restarts the CRTA chain.

---

### 6.2 — Stats Strip

Five headline metrics update live across the top:

| Metric | What it means | Healthy range |
|---|---|---|
| **Compaction Ratio** | Total raw bytes ÷ total compacted bytes (session avg) | ≥ 1.3× for most profiles |
| **Bandwidth Saved** | 1 − (compacted / raw) × 100%, session cumulative | Profile-dependent; Link16 typically 20–35% |
| **Avg Confidence** | Mean VTS score across all history frames | ≥ 80% = clean stream |
| **Avg Latency** | Mean `verifyPayload()` hot-path time in µs | ≤ 1000 µs to stay inside rebuild budget |
| **Last Verdict** | Verdict from the most recent frame | `verified` expected on clean profiles |

If Avg Confidence drops below 80%, check whether the codebook version in the envelope matches the registered version (`nrp-link16 v1.1.0`). A mismatch produces a `caveated` verdict.

---

### 6.3 — Signal Waveform Graph

The upper-left panel shows two overlapping rolling SVG traces — one per key signal field for the active profile (e.g., Altitude and Speed for Link16). Each trace is independently normalized to fill the panel height, so the wave shape matters more than the absolute scale.

- **Cyan trace** — primary signal (first listed in the profile's signal pair)
- **Amber trace** — secondary signal (overlaid at 75% opacity)
- **Current-value dots** — filled circles at the rightmost point show the live value with the matching color
- **Grid lines** at 25%, 50%, 75% height give rough scale reference

Reading the shape:
- Smooth sinusoidal variation = synthetic mission-profile generator behaving normally
- Abrupt vertical jump or flat line = look at the frame log — an unlikely but possible edge in the generator math
- Two flat traces = the monitor is paused (Resume button, top right)

---

### 6.4 — Compaction AreaChart

The upper-right recharts AreaChart shows per-frame raw bytes (gray fill) stacked against compacted bytes (cyan fill) for the last 30 frames. The Y-axis is absolute bytes.

What to look for:
- **Wide gray gap above the cyan** = good compaction; the codec is finding many pattern matches
- **Cyan nearly touching gray** = low compaction; the payload fields changed significantly (e.g., long numeric values, new field names not in the codebook)
- **Hover tooltip** shows frame #, raw B, compact B, and exact savings % for that frame
- **Profile effect**: UAS ISR has additional fields (`sensorMode`, `imageRateFps`) that hit the codebook well; Sensor Fusion runs at 20 Hz so the chart fills quickly

---

### 6.5 — VTS Confidence LineChart

The lower-left recharts LineChart shows per-frame VTS confidence (0–100%) for the last 30 frames.

Reference lines:
- **Cyan dashed at 80%** — clean threshold; verified frames typically sit above this
- **Amber dashed at 50%** — caveat threshold; frames below this are likely `caveated` or `rejected`

All four profiles on a clean run should show confidence consistently above 80%. If you see a sudden dip:
1. Check the frame log (§6.7) — look at the verdict and CRTA column for that frame
2. Codebook version mismatch (`codeword.roundtrip` check) → `caveated`
3. CRTA chain break (wrong `prevTag`) → `rejected`, CRTA column shows `✗ chain fail`
4. Schema range violation → `rejected`

---

### 6.6 — Gate Latency LineChart

The lower-right recharts LineChart shows `verifyPayload()` hot-path time in µs per frame.

- **Amber dashed at 1000 µs** = SafeRTOS rebuild budget reference line. The gate's contribution to your end-to-end latency budget must stay below this.
- In-browser JS execution is not representative of embedded MCU timing — this graph shows the gate's algorithmic complexity at work, not the on-target number. Use the RTOS SDK gate's FreeRTOS POSIX simulator run for a better proxy.
- Typical browser values: 50–300 µs depending on machine load. On a dedicated FreeRTOS task at 200 MHz, the equivalent is well under 100 µs.

---

### 6.7 — Frame Log

The frame log table shows the last 8 frames (newest first) with these columns:

| Column | Content |
|---|---|
| `#` | Frame sequence number (resets on profile switch) |
| `Verdict` | Color-coded pill: cyan = verified, amber = caveated, red = rejected |
| `Conf.` | VTS confidence %, cyan ≥ 80%, amber < 80% |
| `Raw B` | Raw JSON payload byte count |
| `Cmp B` | Nucleus-compressed byte count |
| `Ratio` | Raw ÷ Compacted for this frame |
| `µs` | Gate hot-path latency; cyan ≤ 1000 µs, amber = over budget |
| `CRTA` | Chain status: `✓ chain ok` = HMAC verified + chain binding active; `✗ chain fail` = tag mismatch; `digest!` = receipt digest invalid (this would indicate a verifier integrity issue) |

If you see `✗ chain fail` on any frame after frame 0, the CRTA chain has broken. This means a replay was detected, the CRTA key changed mid-stream, or a prevTag was incorrectly carried. In production, any chain break is a security event — do not accept that frame's data.

---

### 6.8 — FreeRTOS → SafeRTOS Upgrade Assessment Panel

The assessment panel appears below the charts. It has two halves:

**Upgrade Ladder (left):**

```
IEC 61508 SIL 3 Certified    ○  [FUTURE — on-target WCET, toolchain cert]
SafeRTOS Licensed            ◑  [NEXT — purchase + port; our gate validates the boundary]
SafeRTOS Subset Validated    ●  [PROVEN — RTOS SDK gate passes this today]
FreeRTOS (open source)       ●  [CURRENT — amber, running now]
```

- The **amber-filled dot** marks where the AtomBeam NeurPac encoder node currently sits (FreeRTOS, no safety cert).
- The **primary-filled dot** at SafeRTOS Subset Validated means the RTOS SDK gate has already proven the codec + edge-gate integration stays inside the SafeRTOS-safe API subset (no dynamic allocation, no `vTaskDelete`, no heap). This is the key readiness evidence for the upgrade conversation.
- The **empty dot** at SafeRTOS Licensed is the next purchase decision. The code compiles and runs clean against the subset rules today.
- The **empty dot** at SIL 3 requires on-target hardware, WCET analysis, and formal toolchain certification — future work.

**Live Telemetry Readiness Signal (right):**

Four metrics map live telemetry data to specific SafeRTOS upgrade requirements:

| Metric | What it gates | Target |
|---|---|---|
| Decode latency | VeriGate contribution to WCET timing budget | ≤ 1000 µs |
| Compaction ratio | Bandwidth constraint on the mission link | ≥ 1.3× |
| Avg VTS confidence | Data integrity baseline (Isabelle/HOL P1–P3) | ≥ 80% |
| CRTA chain frames | Replay resistance (all frames must be chain-bound) | 100% |

A cyan bar = this metric meets the SafeRTOS readiness threshold. An amber bar = below threshold; address before upgrading. All four cyan = the telemetry stream is behaving correctly at the FreeRTOS tier and the codec + gate are ready for the SafeRTOS port.

**The key message for AtomBeam:** VeriGate's `verifyPayload()` call is RTOS-agnostic. It will work identically on SafeRTOS after the upgrade with zero code changes. The upgrade path is: purchase SafeRTOS → replace FreeRTOS kernel headers → run `make safertos_gate` to confirm the subset boundary still passes → proceed to on-target WCET analysis.

---

### 6.9 — Disclaimer Banner

A footer note on every page load confirms:

> Synthetic · Illustrative. Telemetry values and compaction are generated in-browser from mission-profile generators — not live sensor data. The compaction codec is an illustrative greedy pattern-substitution (same technique as `native/atombeam-codec-harness`), not the licensed AtomBeam NeurPac production codec. VeriGate gate checks and CRTA tags are real.

This disclaimer is intentional and must not be removed. The VTS scores, latency numbers, and CRTA chain status are real outputs of the production `@workspace/verigate-edge` library. The telemetry payloads are synthetic.
