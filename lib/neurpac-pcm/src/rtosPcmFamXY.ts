/**
 * rtosPCM — FAM-X Power-Adaptive Encoding + FAM-Y Production SDK Integrity
 * ─────────────────────────────────────────────────────────────────────────────
 * Hardware-Rooted Compliance at RTOS Speed — Adaptive Efficiency & SDK Trust.
 *
 * PCM-LXXXIX  PBR  Power Budget Receipt          (GP-#109) power headroom → encoding tier
 * PCM-XC      WCR  Wear-Cost Encoding Receipt     (GP-#110) wear-weighted codeword allocation
 * PCM-XCI     THR  Thermal Headroom Receipt       (GP-#111) thermal ceiling → throttle level
 * PCM-XCII    ECR  Efficiency Cascade Receipt     (GP-#112) compound compression×power×wear
 * PCM-XCIII   SPA  SDK Package Anchor             (GP-#113) SDK binary sealed at build time
 * PCM-XCIV    VMR  SDK Version Matrix Receipt     (GP-#114) version × capability matrix sealed
 * PCM-XCV     UCB  Update Channel Binding Receipt (GP-#115) authorized update channel sealed
 * PCM-XCVI    SVR  SDK Self-Verification Receipt  (GP-#116) on-load SDK integrity chain close
 *
 * Browser-safe: WebCrypto only. Sensor/hardware fields are caller-asserted.
 *
 * HONESTY BOUNDARY:
 *   Power/thermal/wear readings are caller-asserted; no direct hardware sensor access.
 *   SDK binary fields (sdkBinaryHash) are caller-asserted sha256 digests.
 *   This library seals caller-provided values into CRTA chains.
 */

// ── WebCrypto helpers ──────────────────────────────────────────────────────────

async function sha256Hex(msg: string): Promise<string> {
  const enc = new TextEncoder();
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(msg));
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

async function hmacHex(key: string, msg: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey(
    "raw", enc.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return Array.from(new Uint8Array(sig))
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

export const RTOSPCM_FAMXY_GENESIS = "0".repeat(64);

// ── PCM-LXXXIX: Power Budget Receipt (PBR) ────────────────────────────────────
// Seals real-time power headroom and derived encoding tier into the CRTA chain.
// Physical grounding: PCM write energy scales with resistance transition count.
// Low power headroom → reduce encoding complexity → fewer transitions per symbol.
//
// PBR-n = HMAC(key, powerHeadroom ∥ encodingTier ∥ issuedAt ∥ prevPbrTag)
//
// PBR.1: pbrTag is valid 64-char hex (HMAC-SHA256)
// PBR.2: tier correctly derived (≥75→HIGH, ≥40→MED, ≥15→LOW, else→EMERGENCY)
// PBR.3: headroom sensitivity — different powerHeadroom → different pbrTag
// PBR.4: tier boundary — headroom=40→MED, headroom=39→LOW (boundary correct)

export type PbrTier = "HIGH" | "MED" | "LOW" | "EMERGENCY";

function derivePbrTier(headroom: number): PbrTier {
  if (headroom >= 75) return "HIGH";
  if (headroom >= 40) return "MED";
  if (headroom >= 15) return "LOW";
  return "EMERGENCY";
}

export interface PbrInput {
  powerHeadroom: number;   // 0–100 percent of power budget remaining (caller-asserted)
  issuedAt?: string;
  prevPbrTag?: string;
}

export interface PbrResult {
  powerHeadroom: number;
  encodingTier: PbrTier;
  issuedAt: string;
  prevPbrTag: string;
  pbrTag: string;
}

export async function buildPbrResult(key: string, input: PbrInput): Promise<PbrResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevPbrTag = input.prevPbrTag ?? RTOSPCM_FAMXY_GENESIS;
  const encodingTier = derivePbrTier(input.powerHeadroom);
  const msg = [String(input.powerHeadroom), encodingTier, issuedAt, prevPbrTag].join("\x00");
  const pbrTag = await hmacHex(key, msg);
  return { powerHeadroom: input.powerHeadroom, encodingTier, issuedAt, prevPbrTag, pbrTag };
}

// ── PCM-XC: Wear-Cost Encoding Receipt (WCR) ──────────────────────────────────
// Weights codeword assignment by marginal PCM wear cost per cell. High-wear cells
// receive low-complexity codewords (fewer resistance transitions) to extend lifetime.
// wearCostFixed is a Q16 fixed-point representation for deterministic HMAC input.
//
// wearCostFixed = round(wearCostWeight × 65536)   [Q16 fixed-point]
// preferredPatternCount = floor(codebookSize × (1 − wearCostWeight))
// WCR-n = HMAC(key, wearCostFixed ∥ preferredPatternCount ∥ codebookSize ∥ issuedAt ∥ prevWcrTag)
//
// WCR.1: wcrTag is 64-char hex
// WCR.2: preferredPatternCount = floor(codebookSize × (1 − wearCostWeight))
// WCR.3: weight sensitivity — different wearCostWeight → different wcrTag
// WCR.4: chaining — different prevWcrTag → different wcrTag

export interface WcrInput {
  wearCostWeight: number;  // 0.0–1.0, fraction of wear budget consumed (caller-asserted)
  codebookSize?: number;   // number of codewords (default 256)
  issuedAt?: string;
  prevWcrTag?: string;
}

export interface WcrResult {
  wearCostWeight: number;
  wearCostFixed: number;          // Q16: round(wearCostWeight × 65536)
  codebookSize: number;
  preferredPatternCount: number;  // floor(codebookSize × (1 − wearCostWeight))
  issuedAt: string;
  prevWcrTag: string;
  wcrTag: string;
}

export async function buildWcrResult(key: string, input: WcrInput): Promise<WcrResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevWcrTag = input.prevWcrTag ?? RTOSPCM_FAMXY_GENESIS;
  const codebookSize = input.codebookSize ?? 256;
  const wearCostFixed = Math.round(input.wearCostWeight * 65536);
  const preferredPatternCount = Math.floor(codebookSize * (1 - input.wearCostWeight));
  const msg = [
    String(wearCostFixed), String(preferredPatternCount), String(codebookSize),
    issuedAt, prevWcrTag,
  ].join("\x00");
  const wcrTag = await hmacHex(key, msg);
  return {
    wearCostWeight: input.wearCostWeight, wearCostFixed, codebookSize,
    preferredPatternCount, issuedAt, prevWcrTag, wcrTag,
  };
}

// ── PCM-XCI: Thermal Headroom Receipt (THR) ───────────────────────────────────
// PCM cells generate heat during resistance state transitions. Thermal headroom
// seals the current thermal margin into the CRTA chain. When headroom is low,
// the RTOS scheduler throttles write frequency to prevent thermal runaway.
//
// THR-n = HMAC(key, thermalHeadroomC ∥ throttleLevel ∥ issuedAt ∥ prevThrTag)
//
// THR.1: thrTag is 64-char hex
// THR.2: throttleLevel correct (≥30→NOMINAL, ≥15→WARM, ≥5→THROTTLE, else→CRITICAL)
// THR.3: thermal sensitivity — different thermalHeadroomC → different thrTag
// THR.4: chaining — prevThrTag binds to prior thermal epoch

export type ThrLevel = "NOMINAL" | "WARM" | "THROTTLE" | "CRITICAL";

function deriveThrLevel(headroomC: number): ThrLevel {
  if (headroomC >= 30) return "NOMINAL";
  if (headroomC >= 15) return "WARM";
  if (headroomC >= 5)  return "THROTTLE";
  return "CRITICAL";
}

export interface ThrInput {
  thermalHeadroomC: number;  // degrees Celsius below thermal ceiling (caller-asserted)
  issuedAt?: string;
  prevThrTag?: string;
}

export interface ThrResult {
  thermalHeadroomC: number;
  throttleLevel: ThrLevel;
  issuedAt: string;
  prevThrTag: string;
  thrTag: string;
}

export async function buildThrResult(key: string, input: ThrInput): Promise<ThrResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevThrTag = input.prevThrTag ?? RTOSPCM_FAMXY_GENESIS;
  const throttleLevel = deriveThrLevel(input.thermalHeadroomC);
  const msg = [String(input.thermalHeadroomC), throttleLevel, issuedAt, prevThrTag].join("\x00");
  const thrTag = await hmacHex(key, msg);
  return { thermalHeadroomC: input.thermalHeadroomC, throttleLevel, issuedAt, prevThrTag, thrTag };
}

// ── PCM-XCII: Efficiency Cascade Receipt (ECR) ────────────────────────────────
// Compound savings receipt: NeurPac compression × PCM-adaptive power reduction ×
// PCM wear-life extension — the three savings multiply together exponentially.
// All ratios sealed in Q12 fixed-point for deterministic HMAC input.
//
// cascadeScore = compRatio × powerRatio × wearRatio
// ECR-n = HMAC(key, compFixed ∥ powerFixed ∥ wearFixed ∥ cascadeFixed ∥ issuedAt ∥ prevEcrTag)
//
// ECR.1: ecrTag is 64-char hex
// ECR.2: cascadeScore = compRatio × powerRatio × wearRatio (floating-point)
// ECR.3: cascade sensitivity — changing any ratio changes ecrTag
// ECR.4: chaining — prevEcrTag binds

export interface EcrInput {
  compRatio: number;   // compression ratio (e.g. 3.2 = 3.2× data compressed per cycle)
  powerRatio: number;  // power savings multiplier (e.g. 2.1 = 2.1× less write energy)
  wearRatio: number;   // wear-life extension multiplier (e.g. 1.8 = 1.8× longer PCM lifetime)
  issuedAt?: string;
  prevEcrTag?: string;
}

export interface EcrResult {
  compRatio: number;
  powerRatio: number;
  wearRatio: number;
  cascadeScore: number;   // compRatio × powerRatio × wearRatio
  compFixed: number;      // Q12: round(compRatio × 4096)
  powerFixed: number;     // Q12: round(powerRatio × 4096)
  wearFixed: number;      // Q12: round(wearRatio × 4096)
  cascadeFixed: number;   // Q12: round(cascadeScore × 4096)
  issuedAt: string;
  prevEcrTag: string;
  ecrTag: string;
}

export async function buildEcrResult(key: string, input: EcrInput): Promise<EcrResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevEcrTag = input.prevEcrTag ?? RTOSPCM_FAMXY_GENESIS;
  const cascadeScore = input.compRatio * input.powerRatio * input.wearRatio;
  const compFixed    = Math.round(input.compRatio  * 4096);
  const powerFixed   = Math.round(input.powerRatio * 4096);
  const wearFixed    = Math.round(input.wearRatio  * 4096);
  const cascadeFixed = Math.round(cascadeScore     * 4096);
  const msg = [
    String(compFixed), String(powerFixed), String(wearFixed), String(cascadeFixed),
    issuedAt, prevEcrTag,
  ].join("\x00");
  const ecrTag = await hmacHex(key, msg);
  return {
    compRatio: input.compRatio, powerRatio: input.powerRatio, wearRatio: input.wearRatio,
    cascadeScore, compFixed, powerFixed, wearFixed, cascadeFixed, issuedAt, prevEcrTag, ecrTag,
  };
}

// ── PCM-XCIII: SDK Package Anchor (SPA) ───────────────────────────────────────
// Seals the SDK binary hash into the CRTA chain at build time.
// Any tampered package has a different sdkBinaryHash → different spaTag → fails verification.
// Grounds the "deploy and just works" guarantee in cryptographic evidence.
//
// SPA-n = HMAC(key, sdkBinaryHash ∥ sdkVersion ∥ buildAt ∥ prevSpaTag)
//
// SPA.1: spaTag is 64-char hex
// SPA.2: binary binding — different sdkBinaryHash → different spaTag
// SPA.3: version binding — different sdkVersion → different spaTag
// SPA.4: chaining — different prevSpaTag → different spaTag

export interface SpaInput {
  sdkBinaryHash: string;  // sha256(SDK binary bytes) — caller-asserted
  sdkVersion: string;     // semver or version string (e.g. "1.4.2")
  buildAt?: string;       // ISO build timestamp
  prevSpaTag?: string;
}

export interface SpaResult {
  sdkBinaryHash: string;
  sdkVersion: string;
  buildAt: string;
  prevSpaTag: string;
  spaTag: string;
}

export async function buildSpaResult(key: string, input: SpaInput): Promise<SpaResult> {
  const buildAt = input.buildAt ?? new Date().toISOString();
  const prevSpaTag = input.prevSpaTag ?? RTOSPCM_FAMXY_GENESIS;
  const msg = [input.sdkBinaryHash, input.sdkVersion, buildAt, prevSpaTag].join("\x00");
  const spaTag = await hmacHex(key, msg);
  return { sdkBinaryHash: input.sdkBinaryHash, sdkVersion: input.sdkVersion, buildAt, prevSpaTag, spaTag };
}

// ── PCM-XCIV: SDK Version Matrix Receipt (VMR) ────────────────────────────────
// Seals the version × capability matrix into the CRTA chain.
// Any capability addition/removal or version bump changes vmrRoot → changes vmrTag.
// Deployed SDK can prove exactly which capabilities it was built with.
//
// vmrRoot = sha256(versionVector ∥ capabilities.join("\x00"))
// VMR-n = HMAC(key, vmrRoot ∥ issuedAt ∥ prevVmrTag)
//
// VMR.1: vmrTag is 64-char hex
// VMR.2: vmrRoot is 64-char hex (sha256)
// VMR.3: capability sensitivity — adding/removing capability changes vmrTag
// VMR.4: version sensitivity — different versionVector → different vmrTag

export interface VmrInput {
  versionVector: string;   // semver or version string (e.g. "1.4.2")
  capabilities: string[];  // SDK capability list (e.g. ["rtosPCM", "pcm-encoding", "verigate"])
  issuedAt?: string;
  prevVmrTag?: string;
}

export interface VmrResult {
  versionVector: string;
  capabilities: string[];
  vmrRoot: string;   // sha256(versionVector ∥ capabilities joined with \x00)
  issuedAt: string;
  prevVmrTag: string;
  vmrTag: string;
}

export async function buildVmrResult(key: string, input: VmrInput): Promise<VmrResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevVmrTag = input.prevVmrTag ?? RTOSPCM_FAMXY_GENESIS;
  const vmrRoot = await sha256Hex([input.versionVector, ...input.capabilities].join("\x00"));
  const msg = [vmrRoot, issuedAt, prevVmrTag].join("\x00");
  const vmrTag = await hmacHex(key, msg);
  return {
    versionVector: input.versionVector, capabilities: input.capabilities,
    vmrRoot, issuedAt, prevVmrTag, vmrTag,
  };
}

// ── PCM-XCV: Update Channel Binding Receipt (UCB) ─────────────────────────────
// Seals the authorized update channel identity into the CRTA chain at deployment.
// A channel-swap attack changes channelId or channelKeyHash → different ucbTag
// → detected on verify. SDK update trust is rooted in this receipt.
//
// UCB-n = HMAC(key, channelId ∥ channelKeyHash ∥ issuedAt ∥ prevUcbTag)
//
// UCB.1: ucbTag is 64-char hex
// UCB.2: channel binding — different channelId → different ucbTag
// UCB.3: key binding — different channelKeyHash → different ucbTag
// UCB.4: chaining — different prevUcbTag → different ucbTag

export interface UcbInput {
  channelId: string;        // authorized update channel identifier
  channelKeyHash: string;   // sha256(channel public key) — caller-asserted
  issuedAt?: string;
  prevUcbTag?: string;
}

export interface UcbResult {
  channelId: string;
  channelKeyHash: string;
  issuedAt: string;
  prevUcbTag: string;
  ucbTag: string;
}

export async function buildUcbResult(key: string, input: UcbInput): Promise<UcbResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevUcbTag = input.prevUcbTag ?? RTOSPCM_FAMXY_GENESIS;
  const msg = [input.channelId, input.channelKeyHash, issuedAt, prevUcbTag].join("\x00");
  const ucbTag = await hmacHex(key, msg);
  return { channelId: input.channelId, channelKeyHash: input.channelKeyHash, issuedAt, prevUcbTag, ucbTag };
}

// ── PCM-XCVI: SDK Self-Verification Receipt (SVR) ─────────────────────────────
// Closes the FAM-Y composition. On SDK load, binds sdkBinaryHash + spaTag + vmrTag
// into a single selfVerifyHash, then seals it in the CRTA chain.
// Changing any upstream receipt or the binary itself diverges selfVerifyHash → svrTag.
// This is the "deploy and just works" guarantee: one hash proves the whole chain.
//
// selfVerifyHash = sha256(sdkBinaryHash ∥ spaTag ∥ vmrTag)
// SVR-n = HMAC(key, selfVerifyHash ∥ issuedAt ∥ prevSvrTag)
//
// SVR.1: selfVerifyHash is 64-char hex
// SVR.2: binary binding — changing sdkBinaryHash changes selfVerifyHash
// SVR.3: SPA binding — changing spaTag changes selfVerifyHash
// SVR.4: VMR binding — changing vmrTag changes selfVerifyHash

export interface SvrInput {
  sdkBinaryHash: string;  // sha256(SDK binary) — same digest as SPA input
  spaTag: string;         // from SPA receipt — seals the binary identity chain
  vmrTag: string;         // from VMR receipt — seals the version × capability matrix
  issuedAt?: string;
  prevSvrTag?: string;
}

export interface SvrResult {
  sdkBinaryHash: string;
  spaTag: string;
  vmrTag: string;
  selfVerifyHash: string;  // sha256(sdkBinaryHash ∥ spaTag ∥ vmrTag)
  issuedAt: string;
  prevSvrTag: string;
  svrTag: string;
}

export async function buildSvrResult(key: string, input: SvrInput): Promise<SvrResult> {
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  const prevSvrTag = input.prevSvrTag ?? RTOSPCM_FAMXY_GENESIS;
  const selfVerifyHash = await sha256Hex(
    [input.sdkBinaryHash, input.spaTag, input.vmrTag].join("\x00")
  );
  const msg = [selfVerifyHash, issuedAt, prevSvrTag].join("\x00");
  const svrTag = await hmacHex(key, msg);
  return {
    sdkBinaryHash: input.sdkBinaryHash, spaTag: input.spaTag, vmrTag: input.vmrTag,
    selfVerifyHash, issuedAt, prevSvrTag, svrTag,
  };
}
