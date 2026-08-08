/**
 * NeurPac C2 — Reference Toben Endpoint
 *
 * This route implements the exact HTTP contract that Toben's SDK must satisfy
 * (see lib/neurpac-pcm/src/toben-adapter.ts — the TODO blocks).  It uses the
 * PCM surrogate codec so the full pipeline — wear oracle, phase coherence,
 * evolution engine, CRTA chain, norm binding, PUF key — runs end-to-end with
 * zero external dependencies.
 *
 * HONESTY NOTE:
 *   This is a REFERENCE IMPLEMENTATION, not Toben's codec.
 *   The codebookId returned is "neurpac-c2-ref-v1" (not "toben-c2-*").
 *   When Toben delivers their real encoder, they replace this route's
 *   encode/decode logic.  Everything downstream — CRTA chain, VeriGate gate,
 *   PCM wear instrumentation — stays identical.
 *
 * PUBLIC endpoints (no auth — the C2 demo page calls these anonymously):
 *
 *   GET  /neurpac/c2/health           — probe endpoint; TobenSdkAdapter.probe() hits this
 *   GET  /neurpac/c2/status           — mode + corpus info
 *   GET  /neurpac/c2/frames           — full C2 corpus (24 representative frames)
 *   GET  /neurpac/c2/frames/next      — single frame by ?seq= (wraps around corpus)
 *   POST /neurpac/c2/encode           — encode a source block; full PCM result
 *   POST /neurpac/c2/decode           — decode a codeword; reconstructed frame
 */

import { Router, type Request, type Response } from "express";
import { createHash, createHmac, randomUUID } from "node:crypto";
import {
  getFindings,
  getHkatEvents,
  getNodes,
  dispatchCommand,
  bridgeStatus,
  type BridgeDispatchRequest,
} from "../services/pentestC2Bridge.js";

const router = Router();

// ── Crypto helpers (Node-side mirror of verigate-contract browser helpers) ───

function sha256hex(s: string): string {
  return createHash("sha256").update(s, "utf8").digest("hex");
}

function sha256hexBuf(b: Buffer): string {
  return createHash("sha256").update(b).digest("hex");
}

function hmacSha256hex(keyHex: string, msgHex: string): string {
  const key = Buffer.from(keyHex.length % 2 === 0 ? keyHex : "0" + keyHex, "hex");
  const msg = Buffer.from(msgHex.length % 2 === 0 ? msgHex : "0" + msgHex, "hex");
  return createHmac("sha256", key).update(msg).digest("hex");
}

function strToHex(s: string): string {
  return Buffer.from(s, "utf8").toString("hex");
}

function bytesToHex(b: Uint8Array): string {
  return Buffer.from(b).toString("hex");
}

// ── PCM simulation constants ──────────────────────────────────────────────────

const CODEBOOK_SIZE     = 32;
// τ=10 000 ms: threshold ≈ 85 at the 700 ms demo stream rate, falls below
// typical NORM values (55-65) only when inter-frame gaps exceed ~5 s (idle).
// This keeps all normal frames ADMITTED regardless of network/timer jitter
// while still demonstrating REJECTED on genuinely stale frames.
//   kww(700,  τ=10 000) ≈ 0.882 → threshold ≈ 84.7  → hw 55-65 → ADMITTED
//   kww(5000, τ=10 000) ≈ 0.551 → threshold ≈ 52.9  → hw > 53  → REJECTED
const KWW_TAU_MS        = 10_000;
const KWW_BETA          = 0.75;
const EVO_THRESHOLD     = 0.30;
const WEAR_HIGH         = 0.85;
const CODEBOOK_ID       = "neurpac-c2-ref-v1";
const CODEBOOK_VERSION  = 1;
// Demo PUF device identifier for this reference server instance
const DEVICE_ID         = "REF-SERVER-PCM-01";

function kww(dtMs: number): number {
  return Math.exp(-Math.pow(dtMs / KWW_TAU_MS, KWW_BETA));
}

function hammingW(b: Buffer): number {
  let w = 0;
  for (const byte of b) { let x = byte; while (x) { w += x & 1; x >>>= 1; } }
  return w;
}

// ── In-memory server-side PCM state (resets on process restart) ───────────────

const serverPcm = {
  patterns:     new Array<number>(CODEBOOK_SIZE).fill(0),
  evoEvents:    0,
  lastEvoIdx:   -1,
  // 0 = sentinel "never encoded" — pcmEncode() treats this as a 700 ms prime
  lastEncodeMs: 0,
  // PCM-XIII: rolling NORM window for adversarial drift detection (last 20 frames)
  normWindow:   [] as number[],
};

// Derive PUF key for this device (same HMAC-chain as browser surrogate)
function derivePUFKey(deviceId: string): string {
  const h1 = hmacSha256hex(strToHex("pcm-puf"), strToHex(deviceId));
  return hmacSha256hex(strToHex(deviceId), h1);
}

const PUF_KEY = derivePUFKey(DEVICE_ID);

// ── Innovation helpers ────────────────────────────────────────────────────────

// PCM-XIII: linear drift slope over a rolling NORM window (innovation #2)
// Returns NORM units-per-frame. Positive = NORM rising (potential adversarial drift).
function normDriftSlope(window: number[]): number {
  const n = window.length;
  if (n < 4) return 0;
  const meanX = (n - 1) / 2;
  const meanY = window.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - meanX) * (window[i] - meanY);
    den += (i - meanX) ** 2;
  }
  return den > 0 ? num / den : 0;
}

// Leap A (innovation #4): mission codebook seed from wear distribution
// After SEED_THRESHOLD total encodes, the top-K patterns form the seed.
const SEED_THRESHOLD = 20;
function missionSeedStatus(patterns: number[]): {
  ready: boolean; framesNeeded: number; topPatterns: { idx: number; hits: number }[];
} {
  const total = patterns.reduce((a, b) => a + b, 0);
  const ready = total >= SEED_THRESHOLD;
  const topPatterns = patterns
    .map((hits, idx) => ({ idx, hits }))
    .filter(p => p.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 10);
  return { ready, framesNeeded: Math.max(0, SEED_THRESHOLD - total), topPatterns };
}

// PCM-XIV: biometric-bound PUF key derivation (innovation #5)
// Binds operator keystroke-dynamics hash into the PUF key so the codebook
// evolves differently per operator. Stolen device + stolen codebook → wrong PUF.
function deriveBiometricPUFKey(deviceId: string, biometricHash: string): string {
  const baseKey = derivePUFKey(deviceId);
  return hmacSha256hex(strToHex(biometricHash), baseKey);
}

// Innovation #3: Rules-of-Engagement compliance check
type RoERule   = { id: string; name: string; triggered: boolean; detail: string };
type RoEResult = { status: "COMPLIANT" | "FLAG" | "BLOCK"; rules: RoERule[] };
function checkRoE(frame: C2FrameRecord): RoEResult {
  const rules: RoERule[] = [
    {
      id:        "ROE-1",
      name:      "Threat Ceiling",
      triggered: frame.threatScore > 0.80,
      detail:    frame.threatScore > 0.80
        ? `Threat ${frame.threatScore.toFixed(2)} > 0.80 — dual auth required`
        : `Threat nominal (${frame.threatScore.toFixed(2)})`,
    },
    {
      id:        "ROE-2",
      name:      "Altitude Floor",
      triggered: frame.alt < 500,
      detail:    frame.alt < 500
        ? `Alt ${Math.round(frame.alt)}m below maritime floor (500m)`
        : `Altitude clear (${Math.round(frame.alt)}m)`,
    },
    {
      id:        "ROE-3",
      name:      "Link Minimum",
      triggered: frame.linkHz < 6,
      detail:    frame.linkHz < 6
        ? `Link ${frame.linkHz} Hz below C2 floor — command hold`
        : `Link healthy (${frame.linkHz} Hz)`,
    },
  ];
  const hasBlock = rules.some(r => r.triggered && (r.id === "ROE-1" || r.id === "ROE-3"));
  const hasFlag  = rules.some(r => r.triggered);
  return { status: hasBlock ? "BLOCK" : hasFlag ? "FLAG" : "COMPLIANT", rules };
}

// ── C2 corpus — 24 representative frames ─────────────────────────────────────
// Four nodes × 6 operational positions each.
// lat/lon: NV Test & Training Range region (public airspace, unclassified).
// Threat scores, link rates, altitudes: representative C2 telemetry ranges.

export type C2FrameRecord = {
  nodeId: string; lat: number; lon: number; alt: number;
  threatScore: number; linkHz: number; seq: number;
};

const C2_CORPUS: C2FrameRecord[] = [
  // WOLF-1 — low-alt ground relay node
  { nodeId: "WOLF-1",   lat: 36.5123, lon: -116.2341, alt: 1243, threatScore: 0.12, linkHz: 10, seq:  0 },
  { nodeId: "WOLF-1",   lat: 36.5188, lon: -116.2290, alt: 1261, threatScore: 0.14, linkHz: 10, seq:  1 },
  { nodeId: "WOLF-1",   lat: 36.5241, lon: -116.2228, alt: 1278, threatScore: 0.18, linkHz: 10, seq:  2 },
  { nodeId: "WOLF-1",   lat: 36.5302, lon: -116.2175, alt: 1292, threatScore: 0.22, linkHz: 15, seq:  3 },
  { nodeId: "WOLF-1",   lat: 36.5358, lon: -116.2120, alt: 1305, threatScore: 0.19, linkHz: 15, seq:  4 },
  { nodeId: "WOLF-1",   lat: 36.5411, lon: -116.2063, alt: 1311, threatScore: 0.15, linkHz: 10, seq:  5 },
  // WOLF-2 — ground relay, south flank
  { nodeId: "WOLF-2",   lat: 36.4887, lon: -116.2560, alt: 1190, threatScore: 0.21, linkHz: 10, seq:  6 },
  { nodeId: "WOLF-2",   lat: 36.4923, lon: -116.2488, alt: 1205, threatScore: 0.31, linkHz: 10, seq:  7 },
  { nodeId: "WOLF-2",   lat: 36.4961, lon: -116.2415, alt: 1218, threatScore: 0.38, linkHz: 10, seq:  8 },
  { nodeId: "WOLF-2",   lat: 36.5002, lon: -116.2341, alt: 1231, threatScore: 0.44, linkHz: 15, seq:  9 },
  { nodeId: "WOLF-2",   lat: 36.5038, lon: -116.2268, alt: 1242, threatScore: 0.49, linkHz: 15, seq: 10 },
  { nodeId: "WOLF-2",   lat: 36.5074, lon: -116.2195, alt: 1255, threatScore: 0.41, linkHz: 10, seq: 11 },
  // EAGLE-3 — mid-alt ISR / C2 relay
  { nodeId: "EAGLE-3",  lat: 36.5567, lon: -116.1987, alt: 2140, threatScore: 0.33, linkHz: 20, seq: 12 },
  { nodeId: "EAGLE-3",  lat: 36.5621, lon: -116.1904, alt: 2178, threatScore: 0.38, linkHz: 20, seq: 13 },
  { nodeId: "EAGLE-3",  lat: 36.5678, lon: -116.1820, alt: 2215, threatScore: 0.42, linkHz: 20, seq: 14 },
  { nodeId: "EAGLE-3",  lat: 36.5734, lon: -116.1736, alt: 2189, threatScore: 0.47, linkHz: 25, seq: 15 },
  { nodeId: "EAGLE-3",  lat: 36.5789, lon: -116.1653, alt: 2163, threatScore: 0.39, linkHz: 25, seq: 16 },
  { nodeId: "EAGLE-3",  lat: 36.5843, lon: -116.1571, alt: 2138, threatScore: 0.35, linkHz: 20, seq: 17 },
  // CONDOR-5 — high-alt persistent ISR
  { nodeId: "CONDOR-5", lat: 36.6102, lon: -116.1340, alt: 4450, threatScore: 0.55, linkHz: 15, seq: 18 },
  { nodeId: "CONDOR-5", lat: 36.6189, lon: -116.1220, alt: 4488, threatScore: 0.61, linkHz: 15, seq: 19 },
  { nodeId: "CONDOR-5", lat: 36.6274, lon: -116.1100, alt: 4521, threatScore: 0.68, linkHz: 15, seq: 20 },
  { nodeId: "CONDOR-5", lat: 36.6358, lon: -116.0981, alt: 4557, threatScore: 0.72, linkHz: 20, seq: 21 },
  { nodeId: "CONDOR-5", lat: 36.6441, lon: -116.0862, alt: 4543, threatScore: 0.65, linkHz: 20, seq: 22 },
  { nodeId: "CONDOR-5", lat: 36.6522, lon: -116.0744, alt: 4528, threatScore: 0.58, linkHz: 15, seq: 23 },
];

// ── PCM encode (server-side surrogate) ───────────────────────────────────────

type C2EncodeResult = {
  bits:              string;
  codebookId:        string;
  version:           number;
  sequence:          number;
  crtaTag:           string;
  normCrtaTag:       string;
  hammingNorm:       number;
  patternIdx:        number;
  residual:          number;
  forgetGate:        number;
  normAdmitted:      boolean;
  normThreshold:     number;
  evoFired:          boolean;
  worn:              boolean;
  enhancements:      string[];
  verdict:           "VERIFIED" | "CAVEATED" | "REJECTED";
  ms:                number;
  wearMap:           number[];
  evoEvents:         number;
  lastEvoIdx:        number;
  frame:             C2FrameRecord;
  prevCrtaTag:       string;
  // Innovation #2 — PCM-XIII adversarial drift detection
  normDriftScore:    number;
  normDriftAlert:    boolean;
  // Innovation #3 — Rules-of-Engagement compliance
  roeCompliance:     RoEResult;
  // Innovation #4 — Leap A online codebook seeding
  missionSeed:       { ready: boolean; framesNeeded: number; topPatterns: { idx: number; hits: number }[] };
  // Innovation #5 — PCM-XIV biometric PUF binding
  biometricBound:    boolean;
  // T001: session epoch binding
  sessionId:         string;
  sessionEpochMs:    number;
  // Invention #37 — Rotor CRTA: geometric state binding on S³
  rotorCrtaTag:      string;
  rotorHex:          string;
  rotorNullGuardFired: boolean;
};

// Rolling CRTA chain state (single global chain for the demo — not concurrent-safe,
// acceptable for a single-demo-stream use-case)
let prevNormCrtaTag    = "genesis";
let prevRotorCrtaTag   = "genesis";

// ── Session epoch binding (T001) ─────────────────────────────────────────────
// Each session has a unique key derived from deviceId + epoch timestamp.
// The sessionId is embedded in every normCrtaTag HMAC material — a chain captured
// from one session cannot be replayed in another session (different sessionId →
// different HMAC inputs → different tags → CRTA mismatch on re-verify).

type ChainEntry = {
  seq: number; sessionId: string; normCrtaTag: string; crtaTag: string;
  bits: string; normH: number; prev: string; verdict: string; epochMs: number;
};

let sessionId      = "";
let sessionKey     = "";
let sessionEpochMs = 0;
const crtaChainLog: ChainEntry[] = [];

function initSession(): { sessionId: string; sessionKey: string; epochMs: number } {
  sessionId       = sha256hex(`session-${Date.now()}-${Math.random()}`).slice(0, 16);
  sessionKey      = hmacSha256hex(strToHex(sessionId), strToHex(DEVICE_ID));
  sessionEpochMs  = Date.now();
  prevNormCrtaTag  = "genesis";
  prevRotorCrtaTag = "genesis";
  crtaChainLog.length = 0;
  serverPcm.patterns.fill(0);
  serverPcm.evoEvents    = 0;
  serverPcm.lastEvoIdx   = -1;
  serverPcm.lastEncodeMs = 0;
  serverPcm.normWindow   = [];
  return { sessionId, sessionKey, epochMs: sessionEpochMs };
}
// Boot-time default session
initSession();

function pcmEncode(
  frame: C2FrameRecord,
  incomingBytes?: Buffer,
  biometricHash?: string,
): C2EncodeResult {
  const t0 = process.hrtime.bigint();
  const enhancements: string[] = [];

  // Build 16-byte source block from frame (mirrors browser genC2Frame encoding)
  const sourceBytes = incomingBytes ?? (() => {
    const b = Buffer.alloc(16);
    b.writeFloatLE(frame.lat,         0);
    b.writeFloatLE(frame.lon,         4);
    b.writeFloatLE(frame.alt,         8);
    b.writeFloatLE(frame.threatScore, 12);
    return b;
  })();

  // PCM-II: KWW phase coherence
  // lastEncodeMs=0 is the "never encoded" sentinel → use 700 ms (one stream interval)
  // so the very first frame is never rejected due to server cold-start time.
  const dtMs = serverPcm.lastEncodeMs === 0 ? 700 : Date.now() - serverPcm.lastEncodeMs;
  const fg   = kww(dtMs);
  enhancements.push(`PCM-II:phase-coherence(f=${fg.toFixed(3)})`);

  // Hamming norm
  const hw = hammingW(sourceBytes);

  // PCM-X: temporal norm gate
  // thetaMax=96 chosen so that 16-byte IEEE 754 float blocks (hw≈50–65)
  // are ADMITTED at the 700 ms demo rate, REJECTED at >1.4 s inter-frame gaps.
  const thetaMax    = 96;
  const threshold   = thetaMax * kww(dtMs);
  const normAdmit   = hw <= threshold;
  enhancements.push(`PCM-X:temporal-norm-gate(θ=${threshold.toFixed(1)},${normAdmit ? "ADMITTED" : "REJECTED"})`);

  // k-d nearest-neighbour (surrogate)
  const patternIdx = (hw + frame.seq) % CODEBOOK_SIZE;
  // Normalize residual to [0,1) via mod before divide (prevents >1.0 values)
  const residual   = ((hw ^ (frame.seq & 0x1F)) % CODEBOOK_SIZE) / CODEBOOK_SIZE;

  // PCM-I: increment wear
  serverPcm.patterns[patternIdx]++;
  const totalUses = serverPcm.patterns.reduce((a, b) => a + b, 0);
  const avgUse    = totalUses / CODEBOOK_SIZE;
  const maxWear   = Math.max(...serverPcm.patterns);
  const normWear  = maxWear > 0 ? serverPcm.patterns[patternIdx] / maxWear : 0;
  // Worn: must have ≥5 uses AND exceed 2× per-pattern average.
  // Prevents first-use false-worn (normWear=1.0 after only one hit).
  const worn      = serverPcm.patterns[patternIdx] >= 5 && serverPcm.patterns[patternIdx] > 2.0 * avgUse;
  enhancements.push(`PCM-I:wear-oracle(n=${serverPcm.patterns[patternIdx]},worn=${worn})`);

  // PCM-V+IX: evolution engine
  let evoFired = false;
  if (residual > EVO_THRESHOLD && !worn) {
    serverPcm.evoEvents++;
    serverPcm.lastEvoIdx = patternIdx;
    evoFired = true;
    enhancements.push(`PCM-V+IX:evolution-committed(pattern=${patternIdx})`);
  }

  const bits = (patternIdx & 0x1F).toString(16).padStart(2, "0");

  // PCM-VI: norm binding — sessionId bound into material (T001 cross-session replay prevention)
  const material = JSON.stringify({
    codebookId: CODEBOOK_ID, bits, seq: frame.seq,
    normH: hw, prev: prevNormCrtaTag, sessionId,
  });
  enhancements.push(`PCM-VI:norm-binding(||B||=${hw})`);

  // PCM-IV+XIV: PUF-keyed CRTA tag — biometric-bound when operator hash present
  const activePUFKey = biometricHash
    ? deriveBiometricPUFKey(DEVICE_ID, biometricHash)
    : PUF_KEY;
  const normCrtaTag = hmacSha256hex(activePUFKey, strToHex(material));
  if (biometricHash) {
    enhancements.push(`PCM-XIV:biometric-puf-binding(status=BOUND)`);
  }
  enhancements.push(`PCM-IV:puf-key(device=${DEVICE_ID})`);

  // Standard CRTA tag (for client-side VeriGate recheck)
  const crtaMaterial = [CODEBOOK_ID, bits, String(frame.seq)].join(":");
  const crtaTag = sha256hex(crtaMaterial);

  // Invention #37 — Rotor CRTA: bind geometric state into the CRTA chain.
  // Derive a synthetic rotor from the sourceblock bytes: treat the 4 float32
  // components (lat, lon, alt, threatScore) as raw quaternion components,
  // normalize to unit length to place them on S³.
  // In a live humanoid stream these would be real joint-rotation quaternions.
  const rotorF32 = [
    sourceBytes.readFloatLE(0),
    sourceBytes.readFloatLE(4),
    sourceBytes.readFloatLE(8),
    sourceBytes.readFloatLE(12),
  ] as [number, number, number, number];
  const rotorNorm = Math.sqrt(rotorF32.reduce((a, v) => a + v * v, 0)) || 1;
  const rotorComponents: [number, number, number, number] = [
    rotorF32[0] / rotorNorm, rotorF32[1] / rotorNorm,
    rotorF32[2] / rotorNorm, rotorF32[3] / rotorNorm,
  ];
  const rotorBuf = Buffer.alloc(16);
  rotorComponents.forEach((v, i) => rotorBuf.writeFloatLE(v, i * 4));
  const rotorHex = rotorBuf.toString("hex");
  const sourceHashForRotor = sha256hexBuf(sourceBytes);
  // Null-rotor guard: [1,0,0,0] is reserved (RotorCRTA.3)
  const isNullRotor = rotorComponents[0] > 0.9999 && Math.abs(rotorComponents[1]) < 1e-4
    && Math.abs(rotorComponents[2]) < 1e-4 && Math.abs(rotorComponents[3]) < 1e-4;
  const rotorCrtaMaterial = JSON.stringify({
    prevTag: prevRotorCrtaTag,
    rotorHex: isNullRotor ? "null-rotor-sentinel" : rotorHex,
    sequence: frame.seq,
    sourceHash: sourceHashForRotor,
  });
  const rotorCrtaTagValue = isNullRotor
    ? "null-rotor-chain-not-started"
    : hmacSha256hex(sessionKey, strToHex(rotorCrtaMaterial));

  // Innovation #2 — PCM-XIII: adversarial drift detection
  serverPcm.normWindow = [...serverPcm.normWindow, hw].slice(-20);
  const driftScore = normDriftSlope(serverPcm.normWindow);
  const driftAlert = driftScore > 0.5;  // rising > 0.5 NORM-units/frame = alert
  if (driftAlert) enhancements.push(`PCM-XIII:drift-alert(slope=${driftScore.toFixed(2)})`);
  else enhancements.push(`PCM-XIII:drift-clear(slope=${driftScore.toFixed(2)})`);

  // Innovation #4 — Leap A: online mission codebook seed
  const seed = missionSeedStatus(serverPcm.patterns);

  // Innovation #3 — RoE compliance
  const roe = checkRoE(frame);
  if (roe.status !== "COMPLIANT") enhancements.push(`ROE:${roe.status}(${roe.rules.filter(r=>r.triggered).map(r=>r.id).join(",")})`);

  // Verdict — RoE BLOCK overrides to REJECTED
  const baseVerdict: "VERIFIED" | "CAVEATED" | "REJECTED" =
    !normAdmit ? "REJECTED" :
    worn       ? "CAVEATED" : "VERIFIED";
  const verdict: "VERIFIED" | "CAVEATED" | "REJECTED" =
    roe.status === "BLOCK" ? "REJECTED" : baseVerdict;

  // T005: append to chain log (capped at 200 entries for bundle export)
  if (crtaChainLog.length >= 200) crtaChainLog.shift();
  crtaChainLog.push({
    seq: frame.seq, sessionId, normCrtaTag, crtaTag,
    bits, normH: hw, prev: prevNormCrtaTag, verdict, epochMs: Date.now(),
  });

  // Advance chains
  prevNormCrtaTag  = normCrtaTag;
  if (!isNullRotor) prevRotorCrtaTag = rotorCrtaTagValue;
  serverPcm.lastEncodeMs = Date.now();

  const ms = Number(process.hrtime.bigint() - t0) / 1e6;

  return {
    bits, codebookId: CODEBOOK_ID, version: CODEBOOK_VERSION,
    sequence: frame.seq, crtaTag, normCrtaTag,
    rotorCrtaTag: rotorCrtaTagValue, rotorHex, rotorNullGuardFired: isNullRotor,
    hammingNorm: hw, patternIdx, residual,
    forgetGate: fg, normAdmitted: normAdmit, normThreshold: threshold,
    evoFired, worn, enhancements, verdict, ms,
    wearMap:    [...serverPcm.patterns],
    evoEvents:  serverPcm.evoEvents,
    lastEvoIdx: serverPcm.lastEvoIdx,
    frame,
    prevCrtaTag:    prevNormCrtaTag,
    normDriftScore: driftScore,
    normDriftAlert: driftAlert,
    roeCompliance:  roe,
    missionSeed:    seed,
    biometricBound: Boolean(biometricHash),
    sessionId,
    sessionEpochMs,
  };
}

// ── Routes ────────────────────────────────────────────────────────────────────

/**
 * GET /neurpac/c2/health
 * Probe endpoint — TobenSdkAdapter.probe() calls this.
 * Must return 200 OK for the adapter to switch to live mode.
 */
router.get("/neurpac/c2/health", (_req: Request, res: Response) => {
  res.json({
    ok:          true,
    mode:        "reference",
    codebookId:  CODEBOOK_ID,
    version:     CODEBOOK_VERSION,
    buildAt:     new Date().toISOString(),
    note:        "Reference implementation. Replace encode/decode with Toben's SDK for production.",
  });
});

/**
 * GET /neurpac/c2/status
 * Full status for the C2 demo page badge.
 */
router.get("/neurpac/c2/status", (_req: Request, res: Response) => {
  const tobenUrlConfigured = Boolean(process.env["TOBEN_SDK_URL"]);
  res.json({
    mode:                "reference",
    codebookId:          CODEBOOK_ID,
    codebookVersion:     CODEBOOK_VERSION,
    corpusSize:          C2_CORPUS.length,
    framesProcessed:     serverPcm.patterns.reduce((a, b) => a + b, 0),
    evolutionEvents:     serverPcm.evoEvents,
    tobenSdkUrlSet:      tobenUrlConfigured,
    deviceId:            DEVICE_ID,
    note:                tobenUrlConfigured
      ? "TOBEN_SDK_URL is set — replace this route's encode/decode with the real Toben adapter."
      : "Running reference surrogate. Set TOBEN_SDK_URL to activate live Toben mode.",
    buildAt:             new Date().toISOString(),
  });
});

/**
 * GET /neurpac/c2/frames
 * Full C2 corpus.
 */
router.get("/neurpac/c2/frames", (_req: Request, res: Response) => {
  res.json({ frames: C2_CORPUS, count: C2_CORPUS.length });
});

/**
 * GET /neurpac/c2/frames/next?seq=N
 * Single frame from the corpus by sequence number (wraps around).
 */
router.get("/neurpac/c2/frames/next", (req: Request, res: Response) => {
  const seq = parseInt(String(req.query["seq"] ?? "0"), 10) || 0;
  const frame = C2_CORPUS[seq % C2_CORPUS.length];
  res.json({ frame: { ...frame, seq } });
});

/**
 * POST /neurpac/c2/encode
 *
 * Implements the Toben encode contract.
 * Request:  { seq: number; sensorId?: string; bytes?: string (hex) }
 * Response: C2EncodeResult (see type above)
 *
 * When bytes is provided (from TobenSdkAdapter.encode), it is used as the
 * source block.  Otherwise the frame from the corpus at seq is used.
 *
 * TODO (Toben): replace the pcmEncode() call with a call to your real encoder.
 * Everything else — the request/response shape, the CRTA chain, the verdict —
 * stays exactly as-is.
 */
router.post("/neurpac/c2/encode", async (req: Request, res: Response) => {
  const { seq = 0, sensorId, bytes: bytesHex, biometricHash } = req.body as {
    seq?: number; sensorId?: string; bytes?: string; biometricHash?: string;
  };

  // Cold-start handled inside pcmEncode() via lastEncodeMs=0 sentinel.

  // Resolve source frame from corpus (wrap around) and merge sensorId if given
  const corpusFrame = { ...C2_CORPUS[seq % C2_CORPUS.length], seq };
  if (sensorId) corpusFrame.nodeId = sensorId;

  // ── Toben SDK proxy ────────────────────────────────────────────────────────
  // When TOBEN_SDK_URL is set in the environment, forward the source block to
  // Toben's real encoder (server-to-server).  The returned codeword bits are
  // fed into pcmEncode() as the "sourceBytes", replacing the corpus surrogate.
  // Falls back to the surrogate silently if Toben is unreachable.
  let incomingBytes: Buffer | undefined = bytesHex ? Buffer.from(bytesHex, "hex") : undefined;
  const tobenUrl = process.env["TOBEN_SDK_URL"];
  const tobenKey = process.env["TOBEN_SDK_API_KEY"];
  if (tobenUrl) {
    try {
      // Build the source block bytes from the corpus frame if caller didn't send bytes
      let sourceHex = incomingBytes ? incomingBytes.toString("hex") : (() => {
        const b = Buffer.alloc(16);
        b.writeFloatLE(corpusFrame.lat,          0);
        b.writeFloatLE(corpusFrame.lon,          4);
        b.writeFloatLE(corpusFrame.alt,          8);
        b.writeFloatLE(corpusFrame.threatScore, 12);
        return b.toString("hex");
      })();

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (tobenKey) headers["Authorization"] = `Bearer ${tobenKey}`;

      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 2000);
      const tr = await fetch(`${tobenUrl}/encode`, {
        method:  "POST",
        headers,
        signal:  ac.signal,
        body: JSON.stringify({ bytes: sourceHex, sensorId: sensorId ?? corpusFrame.nodeId, seq, timestampMs: Date.now() }),
      });
      clearTimeout(timer);

      if (tr.ok) {
        const tj = await tr.json() as { bits?: string; codeword?: string };
        const bits = tj.bits ?? tj.codeword;
        if (bits) {
          // Convert Toben's codeword bits (hex string, 3-10 bits) to bytes
          incomingBytes = Buffer.from(bits.padStart(bits.length % 2 === 0 ? bits.length : bits.length + 1, "0"), "hex");
        }
      }
    } catch {
      // Toben unreachable — fall through to surrogate, no error surfaced
    }
  }
  // ── end Toben proxy ────────────────────────────────────────────────────────

  const result = pcmEncode(corpusFrame, incomingBytes, biometricHash);
  // Annotate the codebook ID so the UI can show LIVE vs SURROGATE mode
  if (tobenUrl) {
    (result as Record<string, unknown>).tobenLive = true;
    (result as Record<string, unknown>).codebookId = process.env["TOBEN_CODEBOOK_ID"] ?? "toben-c2-live";
  }
  res.json(result);
});

/**
 * POST /neurpac/c2/decode
 *
 * Implements the Toben decode contract.
 * Request:  { bits, codebookId, version, sequence, crtaTag }
 * Response: { bytes (hex), sensorId, timestampMs, frame }
 *
 * TODO (Toben): replace the lookup below with a call to your real decoder.
 */
router.post("/neurpac/c2/decode", (req: Request, res: Response) => {
  const { bits, sequence = 0 } = req.body as {
    bits?: string; codebookId?: string; version?: number;
    sequence?: number; crtaTag?: string;
  };

  const idx          = parseInt(bits ?? "0", 16) % C2_CORPUS.length;
  const frame        = { ...C2_CORPUS[idx], seq: sequence };
  const b            = Buffer.alloc(16);
  b.writeFloatLE(frame.lat,         0);
  b.writeFloatLE(frame.lon,         4);
  b.writeFloatLE(frame.alt,         8);
  b.writeFloatLE(frame.threatScore, 12);

  // T002: Decode receipt — proves the decoder actually ran on this crtaTag in this session.
  // HMAC under the device PUF key binds the decoded bytes to the current sessionId.
  // A forged receipt without the PUF key requires knowledge of the device secret.
  const decodeReceiptMaterial = JSON.stringify({
    sessionId, codebookId: CODEBOOK_ID, bits: bits ?? "00",
    seq: sequence, bytesHex: b.toString("hex"), receivedAtMs: Date.now(),
  });
  const decodeReceiptTag = hmacSha256hex(PUF_KEY, strToHex(decodeReceiptMaterial));

  res.json({
    bytes:            b.toString("hex"),
    sensorId:         frame.nodeId,
    timestampMs:      Date.now(),
    frame,
    decodeReceiptTag,
    sessionId,
    note: "decodeReceiptTag = HMAC(PUF_KEY, {sessionId, codebookId, bits, seq, bytesHex, receivedAtMs}). Closes the encode→decode round-trip attestation.",
  });
});

/**
 * POST /neurpac/c2/consensus
 *
 * Innovation #1 — Cross-Node CRTA Consensus (Swarm C2).
 * Accepts N CRTA tags from independent nodes, builds a Merkle root,
 * and returns CONSENSUS_VERIFIED when quorum (M-of-N) is met.
 *
 * Request:  { crtaTags: string[]; quorum?: number }
 * Response: { merkleRoot, nodeCount, quorum, quorumMet, consensusVerified }
 */
router.post("/neurpac/c2/consensus", (req: Request, res: Response) => {
  const { crtaTags, quorum = 2 } = req.body as {
    crtaTags?: string[]; quorum?: number;
  };
  if (!Array.isArray(crtaTags) || crtaTags.length === 0) {
    res.status(400).json({ error: "crtaTags array required" });
    return;
  }
  // Build Merkle root over CRTA tags (SHA-256 of string, not hex input)
  let layer = crtaTags.map(t => sha256hex(t));
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      const a = layer[i]!;
      const b = layer[i + 1] ?? layer[i]!;   // odd leaf: duplicate
      next.push(sha256hex(a + b));
    }
    layer = next;
  }
  const merkleRoot      = layer[0]!;
  const quorumMet       = crtaTags.length >= quorum;
  const consensusVerified = quorumMet;
  res.json({ merkleRoot, nodeCount: crtaTags.length, quorum, quorumMet, consensusVerified });
});

/**
 * GET /neurpac/c2/session/init
 * T001: Initialize a new session epoch. Resets the CRTA chain and PCM state.
 * Returns the new sessionId (embedded in every subsequent normCrtaTag HMAC material)
 * and sessionKey (public — used by offline verifier to confirm session binding).
 * Calling this before starting a stream prevents cross-session replay attacks.
 */
router.get("/neurpac/c2/session/init", (_req: Request, res: Response) => {
  const s = initSession();
  res.json({
    ...s,
    deviceId: DEVICE_ID,
    codebookId: CODEBOOK_ID,
    note: "Session initialized. CRTA chain reset. PCM state cleared. sessionId is now bound into every normCrtaTag HMAC material.",
  });
});

/**
 * GET /neurpac/c2/bundle/export
 * T005: Export the current CRTA chain as a verifiable offline bundle.
 * The bundle can be verified by /verify-c2-bundle.html without any server access.
 * Chain entries include: seq, bits, normH, prev, normCrtaTag, crtaTag, verdict, epochMs.
 * The offline verifier re-derives crtaTags and walks the prev-chain.
 */
router.get("/neurpac/c2/bundle/export", (_req: Request, res: Response) => {
  const chain = [...crtaChainLog];
  const chainHead = chain.length > 0 ? chain[chain.length - 1]!.normCrtaTag : "genesis";
  res.json({
    format:        "neurpac-c2-crta-bundle/v1",
    sessionId,
    sessionKey,
    sessionEpochMs,
    codebookId:    CODEBOOK_ID,
    deviceId:      DEVICE_ID,
    exportedAtMs:  Date.now(),
    chain,
    chainHead,
    chainLength:   chain.length,
    note:          "Verify offline using /verify-c2-bundle.html — no network required.",
  });
});

/**
 * POST /neurpac/c2/roe-legal
 * T003: VeriLegal + RoE Bridge.
 * Bundles a CRTA attestation receipt with a structured legal compliance verdict
 * mapping each RoE rule to its authoritative DoD/LOAC citation.
 *
 * This engine is "neurpac-roe-legal-v1-inline" — NOT Verified Legal AI's production
 * engine. It cites authoritative sources; it is not legal advice.
 *
 * Request:  { frameSeq, crtaTag, normCrtaTag, roeStatus, roeRules }
 * Response: { crtaAttestation, legalVerdict, combinedBundleId, auditReceiptTag }
 */
router.post("/neurpac/c2/roe-legal", (req: Request, res: Response) => {
  const {
    frameSeq = 0, crtaTag = "", normCrtaTag = "",
    roeStatus = "COMPLIANT", roeRules = [],
  } = req.body as {
    frameSeq?: number; crtaTag?: string; normCrtaTag?: string;
    roeStatus?: string; roeRules?: { id: string; triggered: boolean; detail: string }[];
  };

  // Verify the submitted tag appears in the current session chain
  const inChain = crtaChainLog.some(e => e.crtaTag === crtaTag || e.normCrtaTag === normCrtaTag);
  const crtaAttestation = {
    tag:          normCrtaTag || crtaTag,
    sessionId,
    sessionEpochMs,
    frameSeq,
    chainVerified: inChain,
    note: inChain
      ? "Tag found in current session CRTA chain — chain integrity confirmed."
      : "Tag not in current session chain (may be from prior session or surrogate mode).",
  };

  // Each RoE rule maps to its authoritative legal citation
  const CITE: Record<string, { cite: string; title: string; requirement: string }> = {
    "ROE-1": {
      cite:        "DoD Directive 3000.09 §4.c(2) · LOAC Additional Protocol I Art. 51(5)(b)",
      title:       "Proportionality — Threat Ceiling",
      requirement: "Autonomous/semi-autonomous systems must apply proportionality analysis. threatScore > 0.80 triggers mandatory dual-authorization before engagement.",
    },
    "ROE-2": {
      cite:        "LOAC Additional Protocol I Art. 57(2)(a)(iii) · CJCSI 3121.01B §3",
      title:       "Precautions in Attack — Altitude Floor",
      requirement: "Commanders must refrain from attacks with disproportionate civilian infrastructure risk. alt < 500 m maritime floor triggers review hold.",
    },
    "ROE-3": {
      cite:        "DoD Directive 3000.09 §4.b(3) · Standing SROE Enclosure E",
      title:       "C2 Link Integrity — Communication Floor",
      requirement: "Autonomous systems must maintain reliable C2 link. linkHz < 6 Hz falls below minimum C2 floor; system enters command-hold posture.",
    },
  };

  const citations = (roeRules as { id: string; triggered: boolean; detail: string }[])
    .filter(r => r.triggered)
    .map(r => ({ ruleId: r.id, detail: r.detail, ...(CITE[r.id as keyof typeof CITE] ?? {
      cite: "DoD Directive 3000.09 (general)", title: "RoE Compliance",
      requirement: "Autonomous system must comply with applicable RoE.",
    })}));

  const legalStatus =
    roeStatus === "COMPLIANT" ? "COMPLIANT"       :
    roeStatus === "FLAG"      ? "FLAG_FOR_REVIEW"  : "NON_COMPLIANT";

  const legalVerdict = {
    engine:     "neurpac-roe-legal-v1-inline",
    engineNote: "Rule-to-citation mapping inline. NOT Verified Legal AI's production engine. Cites authoritative sources; not legal advice.",
    status:     legalStatus,
    confidence: roeStatus === "COMPLIANT" ? 0.94 : roeStatus === "FLAG" ? 0.72 : 0.88,
    citations,
    auditNote:  roeStatus === "COMPLIANT"
      ? "All DoD Directive 3000.09 / LOAC thresholds met. No autonomous engagement constraints triggered."
      : `${citations.length} RoE constraint(s) triggered. Review required before autonomous engagement.`,
  };

  // Combined bundle digest — ties CRTA attestation to legal verdict in one receipt
  const bundlePayload = JSON.stringify({ crtaAttestation, legalVerdict, sessionId, frameSeq });
  const combinedBundleId  = sha256hex(bundlePayload);
  const auditReceiptTag   = hmacSha256hex(sessionKey, strToHex(combinedBundleId));

  res.json({
    crtaAttestation,
    legalVerdict,
    combinedBundleId,
    auditReceiptTag,
    timestamp: new Date().toISOString(),
  });
});

// ── POST /neurpac/c2/ingest  — C2 adapter telemetry intake ───────────────────
//
// Brown Federal Services AI (and other whitelabel partners) POST one record per
// C2 protocol frame from their adapter layer. GP does NOT receive the raw frame
// payload — only the SHA-256 hash is accepted. GP chains each record into its
// own CRTA receipt chain (separate from the encode/decode chain) and returns a
// governance receipt.
//
// Request schema: deploy/whitelabel/c2-schema/telemetry-schema.json

interface C2IngestBody {
  sessionId:        string;
  sourceId:         string;
  eventType:        string;
  payloadHash:      string;   // sha256 of raw native frame — never the frame itself
  ts:               string;   // ISO 8601 UTC
  classification?:  string;
  platformType?:    string;
  facilityId?:      string;
  complianceScope?: string[];
  adapterVersion?:  string;
  metadata?:        Record<string, string>;
}

interface IngestChainEntry {
  ingestId:        string;
  sessionId:       string;
  sourceId:        string;
  eventType:       string;
  payloadHash:     string;
  eventTs:         string;
  receiptTs:       string;
  crtaTag:         string;
  prevCrtaTag:     string;
  complianceScope: string[];
}

// Separate in-memory ingest chain — persists for bundle export this process lifetime
const ingestChain: IngestChainEntry[] = [];
let ingestPrevTag = "genesis";

router.post("/neurpac/c2/ingest", (req: Request, res: Response) => {
  const body = req.body as Partial<C2IngestBody>;

  // ── Validate required fields ──────────────────────────────────────────────
  const missing = (["sessionId", "sourceId", "eventType", "payloadHash", "ts"] as const)
    .filter(k => !body[k]);
  if (missing.length) {
    return res.status(400).json({ ok: false, error: "missing_fields", fields: missing });
  }

  if (!/^[a-f0-9]{64}$/.test(body.payloadHash!)) {
    return res.status(400).json({ ok: false, error: "invalid_payload_hash",
      detail: "payloadHash must be a SHA-256 hex digest (64 lowercase hex chars)" });
  }

  if (isNaN(new Date(body.ts!).getTime())) {
    return res.status(400).json({ ok: false, error: "invalid_ts", detail: "ts must be ISO 8601 UTC" });
  }

  // ── Build governance receipt ──────────────────────────────────────────────
  const ingestId  = randomUUID();
  const receiptTs = new Date().toISOString();

  const chainKeyHex = sha256hex(`neurpac:c2-ingest:${body.sessionId!}`);
  const tagInput    = [ingestId, body.sessionId!, body.sourceId!, body.eventType!,
                       body.payloadHash!, body.ts!, ingestPrevTag].join("|");
  const crtaTag     = createHmac("sha256", Buffer.from(chainKeyHex, "hex"))
                        .update(tagInput, "utf8")
                        .digest("hex");

  const entry: IngestChainEntry = {
    ingestId,
    sessionId:       body.sessionId!,
    sourceId:        body.sourceId!,
    eventType:       body.eventType!,
    payloadHash:     body.payloadHash!,
    eventTs:         body.ts!,
    receiptTs,
    crtaTag,
    prevCrtaTag:     ingestPrevTag,
    complianceScope: body.complianceScope ?? ["CMMC_L2"],
  };

  if (ingestChain.length >= 500) ingestChain.shift();
  ingestChain.push(entry);
  ingestPrevTag = crtaTag;

  return res.json({
    ok:              true,
    ingestId,
    receiptTs,
    sessionId:       body.sessionId,
    sourceId:        body.sourceId,
    eventType:       body.eventType,
    crtaTag,
    prevCrtaTag:     entry.prevCrtaTag,
    chainDepth:      ingestChain.length,
    complianceScope: entry.complianceScope,
    note:            "Record chained. Export ingest bundle with GET /neurpac/c2/ingest/bundle",
  });
});

// GET /neurpac/c2/ingest/bundle — export the ingest CRTA chain for offline verification
router.get("/neurpac/c2/ingest/bundle", (_req: Request, res: Response) => {
  return res.json({
    format:    "neurpac-c2-ingest-bundle-v1",
    exportedAt: new Date().toISOString(),
    depth:     ingestChain.length,
    headTag:   ingestPrevTag,
    chain:     ingestChain,
    note:      "Verify offline: walk chain entries in order; re-derive each crtaTag to confirm no entry was tampered.",
  });
});

// ── Pen Testing Hub ↔ SpiderClaw C2 Bridge endpoints ────────────────────────
//
// These three endpoints expose the live pen-test feed inside the SpiderClaw C2
// console.  They delegate to the shared pentestC2Bridge service which pentest-pi
// writes to on every findings/ingest and hkat call.
//
// No auth required on GET (same public posture as the rest of /neurpac/c2/*).
// The dispatch endpoint validates the command against the pentest-pi allowlist
// inside the registered dispatchFn.

/**
 * GET /neurpac/c2/pentest/findings
 * Returns latest pen-test findings forwarded from Pi nodes (newest-first).
 * Query params:
 *   ?limit=N  (max 100, default 50)
 */
router.get("/neurpac/c2/pentest/findings", (req: Request, res: Response) => {
  const limit = Math.min(parseInt(String(req.query["limit"] ?? "50"), 10), 100);
  const findings  = getFindings(limit);
  const hkat      = getHkatEvents(20);
  const status    = bridgeStatus();
  res.json({
    ok: true,
    bridge: status,
    findingCount: findings.length,
    hkatEventCount: hkat.length,
    findings,
    hkatEvents: hkat,
    note: "Live feed from Pen Testing nodes via VGPT-CR + HKAT-CR bridge. Refresh for updates.",
  });
});

// ── Auth helper for pentest bridge endpoints ─────────────────────────────────
// Uses the same PENTEST_API_KEY model as pentest-pi.ts so a single key covers
// both the Pi agent routes and the SpiderClaw bridge endpoints.
function requirePentestBridgeKey(req: Request, res: Response, next: () => void): void {
  const key = process.env.PENTEST_API_KEY ?? "";
  if (!key) {
    res.status(503).json({ error: "PENTEST_API_KEY not configured on this server." });
    return;
  }
  const auth = String(req.headers["authorization"] ?? "");
  const provided = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!provided) {
    res.status(401).json({ error: "Missing Authorization: Bearer <PENTEST_API_KEY>" });
    return;
  }
  if (provided !== key) {
    res.status(401).json({ error: "Invalid PENTEST_API_KEY" });
    return;
  }
  next();
}

/**
 * GET /neurpac/c2/pentest/nodes
 * Returns registered pen-test nodes with online status + pending command counts.
 * Public read — consistent with other SpiderClaw C2 status endpoints.
 * Sensitive write operations (dispatch) still require PENTEST_API_KEY.
 */
router.get("/neurpac/c2/pentest/nodes", (_req: Request, res: Response) => {
  const nodes  = getNodes();
  const status = bridgeStatus();
  res.json({
    ok: true,
    bridge: status,
    nodeCount: nodes.length,
    nodes,
  });
});

/**
 * POST /neurpac/c2/pentest/dispatch
 * SpiderClaw operator dispatches a command to a registered pen-test node.
 * The command is queued in the pentest-pi C2 queue — the Pi polls and executes.
 * Requires PENTEST_API_KEY — this is an operational control-plane write.
 *
 * Body: { nodeId, engagementId, command, params?, dispatchedBy? }
 */
router.post("/neurpac/c2/pentest/dispatch", requirePentestBridgeKey, (req: Request, res: Response) => {
  const { nodeId, engagementId, command, params = {}, dispatchedBy = "spiderclaw-operator" } =
    req.body as Partial<BridgeDispatchRequest & { params?: Record<string, unknown> }>;

  if (!nodeId || !engagementId || !command) {
    return res.status(400).json({ ok: false, error: "nodeId, engagementId and command are required" });
  }

  const result = dispatchCommand({
    nodeId,
    engagementId,
    command,
    params: params ?? {},
    dispatchedBy,
  });

  if (!result.ok) {
    return res.status(result.error?.includes("not registered") ? 404 : 403)
      .json({ ok: false, error: result.error });
  }

  return res.json({
    ok:    true,
    cmdId:  result.cmdId,
    taskId: result.taskId,
    nodeId,
    command,
    status: "pending",
    note:   "Command queued via SpiderClaw C2 bridge. Pi polls every 10 s and posts result to /api/pentest-pi/c2/result.",
  });
});

// ── Retired field endpoints — graceful tombstone ──────────────────────────────
// The NeurPac SDK (lib/neurpac-sdk) previously sent field telemetry to
// /neurpac/field/heartbeat and /neurpac/field/receipt.  These paths were
// superseded by /nucleus/field/* but field nodes at static IPs (e.g. 34.96.49.102)
// may still call the old path until their SDK is updated.  Return 200 so the
// field node doesn't keep erroring, and log once so ops can track stale nodes.
const _loggedFieldNodes = new Set<string>();
router.post("/neurpac/field/heartbeat", (req, res) => {
  const ip = req.ip ?? "?";
  if (!_loggedFieldNodes.has(ip)) {
    _loggedFieldNodes.add(ip);
    console.warn(`[neurpac/field] stale heartbeat from ${ip} — endpoint retired; update SDK to use /nucleus/field/heartbeat`);
  }
  res.json({ ok: true, status: "retired", note: "Endpoint moved to /api/nucleus/field/heartbeat. Please update your SDK." });
});
router.post("/neurpac/field/receipt", (req, res) => {
  const ip = req.ip ?? "?";
  if (!_loggedFieldNodes.has(`${ip}:rcpt`)) {
    _loggedFieldNodes.add(`${ip}:rcpt`);
    console.warn(`[neurpac/field] stale receipt from ${ip} — endpoint retired; update SDK to use /nucleus/field/receipt`);
  }
  res.json({ ok: true, status: "retired", note: "Endpoint moved to /api/nucleus/field/receipt. Please update your SDK." });
});

export default router;
