/**
 * nucleusC2LinkIntelligence.ts — FAM-C3 AI-Governed C2 Link Intelligence
 * GP-#673–#680 · PCM-DLX–DLXVII
 *
 * AI Governer reads live C2 link conditions and adapts the compression layer
 * before the first packet is sent. Every link-state adaptation is CRTA-receipted.
 * Jamming, mission tier, and link budget are all governance events.
 *
 * LACG  GP-#673 / PCM-DLX     Link-Adaptive Compression Governance
 * JAMR  GP-#674 / PCM-DLXI    Jamming-Resistant Compression Receipt
 * MTCG  GP-#675 / PCM-DLXII   Mission-Tier Compression Governance
 * LBCE  GP-#676 / PCM-DLXIII  Link Budget Compression Epoch
 * CLAS  GP-#677 / PCM-DLXIV   C2 Link Attestation Seal
 * DLTG  GP-#678 / PCM-DLXV    Disconnected Link Transition Governance
 * CAMA  GP-#679 / PCM-DLXVI   Compression Anomaly Mission Alert
 * C3SD  GP-#680 / PCM-DLXVII  C2 Link Intelligence Sovereignty Declaration
 */

const enc = new TextEncoder();

async function sha256hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? enc.encode(data) : data;
  const buf = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function hmac384hex(keyMaterial: string, message: string): Promise<string> {
  const raw = enc.encode(keyMaterial.padEnd(32, '\0').slice(0, 32));
  const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-384' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');
}

// ── Link condition model ──────────────────────────────────────────────────────

export type MissionTier = 'FLASH' | 'IMMEDIATE' | 'PRIORITY' | 'ROUTINE';
export type LinkHealth = 'excellent' | 'good' | 'degraded' | 'critical';

export interface LinkConditions {
  snrDb: number;
  bandwidthKbps: number;
  latencyMs: number;
  berEstimate: number;
  health: LinkHealth;
}

export interface C2CodecParams {
  windowKB: 4 | 8 | 16 | 32 | 64;
  chainDepth: 2 | 4 | 8 | 16 | 32;
  minMatch: 3 | 4;
  strategy: string;
  maxLatencyMs: number;
}

export function assessLinkHealth(c: LinkConditions): LinkHealth {
  if (c.snrDb >= 20 && c.bandwidthKbps >= 512 && c.latencyMs <= 100) return 'excellent';
  if (c.snrDb >= 12 && c.bandwidthKbps >= 128 && c.latencyMs <= 300) return 'good';
  if (c.snrDb >= 6  && c.bandwidthKbps >= 48  && c.latencyMs <= 800) return 'degraded';
  return 'critical';
}

export function selectC2Params(link: LinkConditions, tier: MissionTier): C2CodecParams {
  if (tier === 'FLASH' || link.health === 'critical') {
    return { windowKB: 4,  chainDepth: 2,  minMatch: 3, strategy: 'speed-max',    maxLatencyMs: 2   };
  }
  if (tier === 'IMMEDIATE' || link.health === 'degraded') {
    return { windowKB: 8,  chainDepth: 4,  minMatch: 3, strategy: 'speed-first',  maxLatencyMs: 10  };
  }
  if (tier === 'PRIORITY') {
    return { windowKB: 16, chainDepth: 16, minMatch: 3, strategy: 'balanced',     maxLatencyMs: 50  };
  }
  return { windowKB: 64, chainDepth: 32, minMatch: 3, strategy: 'ratio-max', maxLatencyMs: 500 };
}

// ── GP-#673 / PCM-DLX — LACG ─────────────────────────────────────────────────
export interface LacgReceipt {
  snrDb: number; bandwidthKbps: number; latencyMs: number;
  health: LinkHealth; tier: MissionTier;
  params: C2CodecParams; prevTag: string; lacgTag: string; latencyUs: number;
}

export async function lacgReceipt(
  link: LinkConditions, tier: MissionTier, params: C2CodecParams,
  prevTag: string, key = 'GP-LACG-KEY-2026',
): Promise<LacgReceipt> {
  const t0 = performance.now();
  const lacgTag = await hmac384hex(key,
    `lacg·snr:${link.snrDb}·bw:${link.bandwidthKbps}·lat:${link.latencyMs}·health:${link.health}·tier:${tier}·window:${params.windowKB}·depth:${params.chainDepth}·${prevTag}`
  );
  return { snrDb: link.snrDb, bandwidthKbps: link.bandwidthKbps, latencyMs: link.latencyMs, health: link.health, tier, params, prevTag, lacgTag, latencyUs: Math.round((performance.now() - t0) * 1000) };
}

// ── GP-#674 / PCM-DLXI — JAMR ────────────────────────────────────────────────
export interface JamrReceipt {
  jammingScore: number; prevSnrDb: number; currSnrDb: number; berEstimate: number;
  emergencyParams: C2CodecParams; jamrTag: string; ts: string;
}

export async function jamrReceipt(
  prevSnrDb: number, currSnrDb: number, berEstimate: number,
  emergencyParams: C2CodecParams, prevTag: string, key = 'GP-JAMR-KEY-2026',
): Promise<JamrReceipt> {
  const snrDrop = prevSnrDb - currSnrDb;
  const jammingScore = Math.min(1, (snrDrop / 20) * 0.6 + (berEstimate / 0.1) * 0.4);
  const ts = new Date().toISOString();
  const jamrTag = await hmac384hex(key,
    `jamr·score:${jammingScore.toFixed(3)}·prevSnr:${prevSnrDb}·currSnr:${currSnrDb}·ber:${berEstimate}·window:${emergencyParams.windowKB}·${prevTag}`
  );
  return { jammingScore, prevSnrDb, currSnrDb, berEstimate, emergencyParams, jamrTag, ts };
}

// ── GP-#675 / PCM-DLXII — MTCG ───────────────────────────────────────────────
export interface MtcgReceipt {
  tier: MissionTier; tierPriority: 1 | 2 | 3 | 4;
  params: C2CodecParams; mtcgTag: string; prevTag: string;
}

export async function mtcgReceipt(
  tier: MissionTier, params: C2CodecParams, prevTag: string, key = 'GP-MTCG-KEY-2026',
): Promise<MtcgReceipt> {
  const tierMap: Record<MissionTier, 1|2|3|4> = { FLASH: 1, IMMEDIATE: 2, PRIORITY: 3, ROUTINE: 4 };
  const tierPriority = tierMap[tier];
  const mtcgTag = await hmac384hex(key,
    `mtcg·tier:${tier}·priority:${tierPriority}·window:${params.windowKB}·depth:${params.chainDepth}·maxLat:${params.maxLatencyMs}·${prevTag}`
  );
  return { tier, tierPriority, params, mtcgTag, prevTag };
}

// ── GP-#676 / PCM-DLXIII — LBCE ──────────────────────────────────────────────
export interface LbceReceipt {
  epochId: number; allocatedBits: number; payloadBits: number;
  receiptBits: number; ratioAchieved: number; linkEfficiencyPct: number;
  lbceTag: string; prevTag: string;
}

export async function lbceReceipt(
  epochId: number, allocatedBits: number, payloadBytes: number,
  compressedBytes: number, prevTag: string, key = 'GP-LBCE-KEY-2026',
): Promise<LbceReceipt> {
  const payloadBits = payloadBytes * 8;
  const receiptBits = 96 * 8; // ~96 bytes per receipt overhead estimate
  const ratioAchieved = payloadBytes > 0 ? payloadBytes / compressedBytes : 1;
  const linkEfficiencyPct = allocatedBits > 0 ? Math.min(100, (payloadBits / allocatedBits) * ratioAchieved * 100) : 0;
  const lbceTag = await hmac384hex(key,
    `lbce·epoch:${epochId}·alloc:${allocatedBits}·payload:${payloadBits}·receipt:${receiptBits}·ratio:${ratioAchieved.toFixed(3)}·eff:${linkEfficiencyPct.toFixed(1)}·${prevTag}`
  );
  return { epochId, allocatedBits, payloadBits, receiptBits, ratioAchieved, linkEfficiencyPct, lbceTag, prevTag };
}

// ── GP-#677 / PCM-DLXIV — CLAS ───────────────────────────────────────────────
export interface ClasReceipt {
  txId: string; snrDb: number; latencyMs: number;
  payloadDigest: string; params: C2CodecParams;
  clasTag: string; seqNo: number; prevTag: string;
}

export async function clasAttestation(
  txId: string, seqNo: number, link: LinkConditions,
  params: C2CodecParams, payload: Uint8Array, prevTag: string, key = 'GP-CLAS-KEY-2026',
): Promise<ClasReceipt> {
  const payloadDigest = await sha256hex(payload);
  const clasTag = await hmac384hex(key,
    `clas·tx:${txId}·seq:${seqNo}·snr:${link.snrDb}·lat:${link.latencyMs}·window:${params.windowKB}·payload:${payloadDigest.slice(0, 16)}·${prevTag}`
  );
  return { txId, snrDb: link.snrDb, latencyMs: link.latencyMs, payloadDigest: payloadDigest.slice(0, 20) + '…', params, clasTag, seqNo, prevTag };
}

// ── GP-#678 / PCM-DLXV — DLTG ────────────────────────────────────────────────
export interface DltgReceipt {
  lastConnectedHead: string; disconnectedEpochId: number;
  reason: string; transitionTs: string; dltgTag: string;
}

export async function dltgHandoff(
  lastConnectedHead: string, disconnectedEpochId: number,
  reason: string, key = 'GP-DLTG-KEY-2026',
): Promise<DltgReceipt> {
  const transitionTs = new Date().toISOString();
  const dltgTag = await hmac384hex(key,
    `dltg·lastHead:${lastConnectedHead.slice(0, 16)}·epoch:${disconnectedEpochId}·reason:${reason}·ts:${transitionTs}`
  );
  return { lastConnectedHead: lastConnectedHead.slice(0, 20) + '…', disconnectedEpochId, reason, transitionTs, dltgTag };
}

// ── GP-#679 / PCM-DLXVI — CAMA ───────────────────────────────────────────────
export interface CamaReceipt {
  expectedRatio: number; actualRatio: number; anomalyScore: number;
  alertLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  possibleCause: string; camaTag: string; prevTag: string;
}

export async function camaAlert(
  expectedRatio: number, actualRatio: number, prevTag: string, key = 'GP-CAMA-KEY-2026',
): Promise<CamaReceipt> {
  const drop = expectedRatio > 0 ? (expectedRatio - actualRatio) / expectedRatio : 0;
  const anomalyScore = Math.min(1, Math.max(0, drop));
  const alertLevel: CamaReceipt['alertLevel'] =
    drop > 0.5 ? 'CRITICAL' : drop > 0.35 ? 'HIGH' : drop > 0.2 ? 'MEDIUM' : 'LOW';
  const possibleCause = drop > 0.4
    ? 'Possible adversarial high-entropy payload injection or codec corruption'
    : drop > 0.2
    ? 'PPAC misclassification or payload type shift'
    : 'Minor entropy variation — within tolerance';
  const camaTag = await hmac384hex(key,
    `cama·expected:${expectedRatio.toFixed(3)}·actual:${actualRatio.toFixed(3)}·score:${anomalyScore.toFixed(3)}·level:${alertLevel}·${prevTag}`
  );
  return { expectedRatio, actualRatio, anomalyScore, alertLevel, possibleCause, camaTag, prevTag };
}

// ── GP-#680 / PCM-DLXVII — C3SD-CR ──────────────────────────────────────────
export interface C3sdReceipt {
  epochId: number; heads: Record<string, string>; c3sdTag: string; ts: string;
}

export async function c3sdDeclaration(
  epochId: number, heads: Record<string, string>, key = 'GP-C3SD-KEY-2026',
): Promise<C3sdReceipt> {
  const ts = new Date().toISOString();
  const headStr = Object.entries(heads).map(([k, v]) => `${k}:${v.slice(0, 16)}`).join('|');
  const c3sdTag = await hmac384hex(key, `c3sd·epoch:${epochId}·${headStr}·${ts}`);
  return { epochId, heads, c3sdTag, ts };
}

// ── Full C2 epoch run ─────────────────────────────────────────────────────────
export interface C2EpochResult {
  link: LinkConditions; tier: MissionTier; params: C2CodecParams;
  lacg: LacgReceipt; mtcg: MtcgReceipt; clas: ClasReceipt;
  lbce: LbceReceipt; c3sd: C3sdReceipt;
  estimatedRatio: number; linkEfficiencyPct: number;
}

export async function runC2Epoch(
  snrDb: number, bandwidthKbps: number, latencyMs: number,
  tier: MissionTier, payloadText: string, epochId = 1,
): Promise<C2EpochResult> {
  const payload = enc.encode(payloadText);
  const berEstimate = Math.max(0, (0.5 - snrDb / 40));
  const link: LinkConditions = { snrDb, bandwidthKbps, latencyMs, berEstimate, health: 'good' };
  link.health = assessLinkHealth(link);
  const params = selectC2Params(link, tier);

  const [lacg, mtcg] = await Promise.all([
    lacgReceipt(link, tier, params, ''),
    mtcgReceipt(tier, params, ''),
  ]);

  const txId = `tx-${Date.now().toString(36)}`;
  const [clas] = await Promise.all([
    clasAttestation(txId, epochId, link, params, payload, lacg.lacgTag),
  ]);

  // Estimate compression (window-size proxy for ratio)
  const windowFactor = params.windowKB / 32;
  const depthFactor = params.chainDepth / 16;
  const estimatedRatio = 1.2 + windowFactor * 1.2 + depthFactor * 0.6;
  const compressedBytes = Math.max(payload.length * 0.3, payload.length / estimatedRatio);
  const allocatedBits = bandwidthKbps * 1000;

  const lbce = await lbceReceipt(epochId, allocatedBits, payload.length, compressedBytes, mtcg.mtcgTag);
  const c3sd = await c3sdDeclaration(epochId, { lacg: lacg.lacgTag, mtcg: mtcg.mtcgTag, clas: clas.clasTag, lbce: lbce.lbceTag });

  return { link, tier, params, lacg, mtcg, clas, lbce, c3sd, estimatedRatio, linkEfficiencyPct: lbce.linkEfficiencyPct };
}
