/**
 * VeriGate² — Dual Gate Analysis API
 *
 * Gate A — Structural Integrity Gate (7 layers)
 *   L0 schema · L1 hash · L2 CRTA chain · L3 codebook lock
 *   L4 monotone sequence · L5 Merkle window · L6 entropy floor
 *
 * Gate B — Semantic Coherence Gate (6 layers)
 *   L0 field consistency · L1 Z-score drift · L2 temporal coherence
 *   L3 cross-field correlation · L4 range plausibility · L5 spike/null
 *
 * Binding: handshake_hash = SHA-256(A_verdict:B_verdict:payload_hash:epoch:idx)
 *
 * GP-#1272–#1279 (FAM-VG2)
 */
import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";
import { validateVg2ApiKey } from "./verigate2-subscriptions.js";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import { ensurePiTelemetryTables } from "./pi-telemetry.js";

const router = Router();
export const VG2_RUN_JSON_BODY_LIMIT = 8 * 1024 * 1024;
const VG2_ZSCORE_WINDOW = 8;
const VG2_RANGE_WINDOW = 256;
const VG2_RECEIPT_INSERT_BATCH_SIZE = 500;

function appendBounded(values: number[], value: number, limit: number): void {
  values.push(value);
  if (values.length > limit) values.shift();
}

// ── DB bootstrap ───────────────────────────────────────────────────────────────
async function ensureTables(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS vg2_runs (
      id            SERIAL PRIMARY KEY,
      run_id        TEXT NOT NULL UNIQUE,
      source_label  TEXT NOT NULL DEFAULT 'intake',
      record_count  INT  NOT NULL DEFAULT 0,
      summary       JSONB NOT NULL DEFAULT '{}',
      started_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      completed_at  TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS vg2_receipts (
      id               SERIAL PRIMARY KEY,
      run_id           TEXT NOT NULL,
      record_index     INT  NOT NULL,
      source_id        TEXT NOT NULL,
      combined_verdict TEXT NOT NULL,
      confidence       FLOAT NOT NULL,
      gate_a           JSONB NOT NULL DEFAULT '{}',
      gate_b           JSONB NOT NULL DEFAULT '{}',
      handshake_hash   TEXT NOT NULL,
      payload_hash     TEXT NOT NULL,
      crta_tag         TEXT NOT NULL,
      prev_tag         TEXT NOT NULL,
      analyzed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_vg2r_run   ON vg2_receipts(run_id);
    CREATE INDEX IF NOT EXISTS idx_vg2_start  ON vg2_runs(started_at DESC);
  `);
}

// ── Crypto helpers ─────────────────────────────────────────────────────────────
function sha256(data: string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function canonicalJson(value: unknown): string {
  const sort = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(sort);
    if (item !== null && typeof item === "object")
      return Object.fromEntries(Object.entries(item as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b)).map(([key, child]) => [key, sort(child)]));
    return item;
  };
  return JSON.stringify(sort(value));
}

function crtaTag(seq: number, payloadHash: string, prevTag: string, src: string): string {
  return sha256(`${src}:${seq}:${payloadHash}:${prevTag}`).slice(0, 32);
}

function merkleRoot(hashes: string[]): string {
  if (hashes.length === 0) return sha256("EMPTY");
  let layer = [...hashes];
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2)
      next.push(sha256(layer[i] + (layer[i + 1] ?? layer[i])));
    layer = next;
  }
  return layer[0];
}

function shannonEntropy(hex: string): number {
  const freq: Record<string, number> = {};
  for (const c of hex) freq[c] = (freq[c] ?? 0) + 1;
  const n = hex.length;
  return -Object.values(freq).reduce((acc, v) => {
    const p = v / n;
    return acc + p * Math.log2(p);
  }, 0);
}

// ── Statistical helpers ────────────────────────────────────────────────────────
function rollingStats(vals: number[]): { mean: number; std: number } {
  if (vals.length === 0) return { mean: 0, std: 0 };
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const std = Math.sqrt(vals.reduce((acc, v) => acc + (v - mean) ** 2, 0) / vals.length);
  return { mean, std };
}

function pctile(vals: number[], p: number): number {
  if (vals.length === 0) return 0;
  const s = [...vals].sort((a, b) => a - b);
  return s[Math.min(Math.floor((p / 100) * s.length), s.length - 1)];
}

// ── Types ──────────────────────────────────────────────────────────────────────
type LVerdict  = "PASS" | "WARN" | "FAIL" | "SKIP";
type GAVerdict = "PASS" | "WARN" | "FAIL";
type GBVerdict = "PASS" | "WARN" | "FAIL" | "INCONCLUSIVE";
export type V2Verdict = "VERIFIED²" | "VERIFIED/A" | "CAVEATED" | "CONTESTED" | "REJECTED";

interface GateLayer { id: string; name: string; verdict: LVerdict; note?: string; value?: string }
interface GateAResult { verdict: GAVerdict; layers: GateLayer[]; merkle_root: string; handshake_epoch?: number }
interface GateBResult { verdict: GBVerdict; layers: GateLayer[] }
interface V2Receipt {
  run_id: string; record_index: number; source_id: string;
  combined_verdict: V2Verdict; confidence: number;
  gate_a: GateAResult; gate_b: GateBResult;
  handshake_hash: string; payload_hash: string; crta_tag: string; prev_tag: string;
}

// ── Per-stream state ───────────────────────────────────────────────────────────
interface StreamCtx {
  prevTag: string; lastSeq: number; lastVersion: string | null;
  windowHashes: string[];
  numericHistory: Record<string, number[]>;
  gapHistory: number[];
  knownFields: string[] | null;
  allValues: Record<string, number[]>;
  lastTs: number | null;
}
function freshCtx(): StreamCtx {
  return { prevTag: "GENESIS", lastSeq: -1, lastVersion: null,
    windowHashes: [], numericHistory: {}, gapHistory: [],
    knownFields: null, allValues: {}, lastTs: null };
}

// ── Field extraction ───────────────────────────────────────────────────────────
const SEQ_KEYS  = ["seq","index","frame","id"];
const SRC_KEYS  = ["source","node_id","device_id","host","origin"];
const VER_KEYS  = ["version","codec_version","model_version","schema_version","firmware"];
const TS_KEYS   = ["ts","timestamp","time","created_at","event_time"];
const SKIP_KEYS = new Set([...SEQ_KEYS,...SRC_KEYS,...VER_KEYS,...TS_KEYS]);

function extractSeq(r: Record<string,unknown>, i: number): number {
  for (const k of SEQ_KEYS) if (typeof r[k]==="number") return Math.floor(r[k] as number);
  return i;
}
function extractSrc(r: Record<string,unknown>, fb: string): string {
  for (const k of SRC_KEYS) if (typeof r[k]==="string") return r[k] as string;
  return fb;
}
function extractVersion(r: Record<string,unknown>): string | null {
  for (const k of VER_KEYS) if (r[k]!==undefined) return String(r[k]);
  return null;
}
function extractTs(r: Record<string,unknown>): number | null {
  for (const k of TS_KEYS) {
    const v = r[k];
    if (typeof v==="number") return v;
    if (typeof v==="string") { const d = Date.parse(v); if (!isNaN(d)) return d; }
  }
  return null;
}
function numericFields(r: Record<string,unknown>): Record<string,number> {
  const out: Record<string,number> = {};
  for (const [k,v] of Object.entries(r))
    if (!SKIP_KEYS.has(k) && typeof v==="number") out[k]=v;
  return out;
}

// ── Gate A: Structural Integrity Gate ─────────────────────────────────────────
function runGateA(r: Record<string,unknown>, idx: number, ctx: StreamCtx, src: string): GateAResult {
  const layers: GateLayer[] = [];
  let hardFail = false;

  // L0 — Schema presence
  const fc = Object.keys(r).length;
  const l0v: LVerdict = fc===0 ? "FAIL" : "PASS";
  layers.push({ id:"schema", name:"Schema Presence", verdict:l0v,
    note: fc===0 ? "empty record" : `${fc} fields`, value:`${fc}` });
  if (fc===0) hardFail=true;

  // L1 — Hash integrity
  const norm = canonicalJson(r);
  const payloadHash = sha256(norm);
  layers.push({ id:"hash_integrity", name:"Payload Hash Integrity", verdict:"PASS",
    note:"Computed SHA-256 (including nested fields); no upstream signature checked", value:payloadHash.slice(0,16)+"…" });

  // L2 — CRTA tag continuity
  const seq = extractSeq(r, idx);
  const prevTag = ctx.prevTag;
  const tag = crtaTag(seq, payloadHash, prevTag, src);
  layers.push({ id:"crta_continuity", name:"CRTA Tag Continuity", verdict:"PASS",
    note:`Local chain construction; not an upstream source proof`, value:tag.slice(0,16)+"…" });

  // L3 — Codebook / version lock
  const ver = extractVersion(r);
  let l3v: LVerdict = "SKIP", l3n = "no version field";
  if (ver!==null) {
    if (ctx.lastVersion===null)       { l3v="PASS"; l3n=`initial: ${ver}`; }
    else if (ver===ctx.lastVersion)   { l3v="PASS"; l3n=`stable: ${ver}`; }
    else                               { l3v="WARN"; l3n=`rotated: ${ctx.lastVersion} → ${ver}`; }
    ctx.lastVersion=ver;
  }
  layers.push({ id:"codebook_lock", name:"Codebook / Version Lock", verdict:l3v, note:l3n, value:ver??"—" });

  // L4 — Monotonic sequence gate
  let l4v: LVerdict = "PASS";
  let l4n = `seq ${seq} accepted`;
  if (seq<=ctx.lastSeq && ctx.lastSeq>=0) {
    l4v="FAIL"; l4n=`seq ${seq} ≤ last_seen ${ctx.lastSeq} — REPLAY DETECTED`; hardFail=true;
  }
  layers.push({ id:"sequence_monotone", name:"Monotonic Sequence Gate", verdict:l4v, note:l4n, value:String(seq) });

  // Advance state before L5
  ctx.prevTag  = tag;
  if (seq > ctx.lastSeq) ctx.lastSeq = seq;
  ctx.windowHashes.push(payloadHash);
  if (ctx.windowHashes.length>5) ctx.windowHashes.shift();

  // L5 — Merkle window root
  const merkle = merkleRoot(ctx.windowHashes);
  layers.push({ id:"merkle_window", name:"Merkle Window Root", verdict:"PASS",
    note: ctx.windowHashes.length===5 ? "5-frame root sealed" : `window ${ctx.windowHashes.length}/5`,
    value:merkle.slice(0,16)+"…" });

  // L6 — Shannon entropy floor
  const entropy = shannonEntropy(payloadHash);
  const l6v: LVerdict = entropy>=3.5 ? "PASS" : "WARN";
  layers.push({ id:"entropy_floor", name:"Shannon Entropy Floor", verdict:l6v,
    note:`${entropy.toFixed(3)} bits/symbol ${l6v==="WARN" ? "< 3.5 — low entropy" : "≥ 3.5 ✓"}`,
    value:entropy.toFixed(3) });

  const hasWarn = layers.some(l=>l.verdict==="WARN");
  const verdict: GAVerdict = hardFail ? "FAIL" : hasWarn ? "WARN" : "PASS";
  return { verdict, layers, merkle_root:merkle };
}

// ── Gate B: Semantic Coherence Gate ───────────────────────────────────────────
function runGateB(r: Record<string,unknown>, ctx: StreamCtx): GateBResult {
  const layers: GateLayer[] = [];
  let hardFail = false;
  let warnCount = 0;
  const numeric = numericFields(r);
  const numKeys = Object.keys(numeric);
  const fields = Object.keys(r).sort();
  const W = VG2_ZSCORE_WINDOW;

  // L0 — Field schema consistency
  if (ctx.knownFields===null) {
    ctx.knownFields=fields;
    layers.push({ id:"field_consistency", name:"Field Schema Consistency", verdict:"PASS",
      note:`schema established: ${fields.length} fields`, value:`${fields.length}` });
  } else {
    const added   = fields.filter(f=>!ctx.knownFields!.includes(f));
    const removed = ctx.knownFields.filter(f=>!fields.includes(f));
    if (added.length>0||removed.length>0) {
      warnCount++;
      layers.push({ id:"field_consistency", name:"Field Schema Consistency", verdict:"WARN",
        note:`schema drift — +[${added.join(",")||"none"}] -[${removed.join(",")||"none"}]`,
        value:`Δ${added.length+removed.length}` });
    } else {
      layers.push({ id:"field_consistency", name:"Field Schema Consistency", verdict:"PASS",
        note:"schema stable", value:`${fields.length}` });
    }
  }

  // L1 — Z-score drift detection
  const Z_SOFT = 2.5, Z_HARD = 6.0;
  let zVerdict: LVerdict = "SKIP", zNote="no numeric fields", zMax=0;
  const zFlagged: string[] = [];
  if (numKeys.length>0) {
    for (const [field,val] of Object.entries(numeric)) {
      if (!ctx.numericHistory[field]) ctx.numericHistory[field]=[];
      if (!ctx.allValues[field]) ctx.allValues[field]=[];
      const hist = ctx.numericHistory[field];
      if (hist.length>=3) {
        const {mean,std} = rollingStats(hist.slice(-W));
        if (std>0) {
          const z = Math.abs((val-mean)/std);
          if (z>zMax) zMax=z;
          if (z>=Z_HARD)  { zFlagged.push(`${field} z=${z.toFixed(1)} [EXTREME]`); hardFail=true; }
          else if (z>=Z_SOFT) { zFlagged.push(`${field} z=${z.toFixed(2)}`); warnCount++; }
        }
      }
      appendBounded(hist, val, VG2_ZSCORE_WINDOW);
      appendBounded(ctx.allValues[field], val, VG2_RANGE_WINDOW);
    }
    const hasHistory = Object.values(ctx.numericHistory).some(h=>h.length>=3);
    if (hardFail) { zVerdict="FAIL"; zNote=`EXTREME drift: ${zFlagged.join(", ")}`; }
    else if (zFlagged.length>0) { zVerdict="WARN"; zNote=`anomaly: ${zFlagged.join(", ")}`; }
    else if (hasHistory) { zVerdict="PASS"; zNote=`all fields within z<${Z_SOFT}`; }
    else { zVerdict="SKIP"; zNote="building history window"; }
  }
  layers.push({ id:"zscore_drift", name:"Z-Score Drift Detection", verdict:zVerdict,
    note:zNote, value:zMax>0?`z=${zMax.toFixed(2)}`:"—" });

  // L2 — Temporal coherence
  const ts = extractTs(r);
  let tVerdict: LVerdict = "SKIP", tNote="no timestamp field";
  if (ts!==null) {
    if (ctx.lastTs!==null) {
      const gap = ts-ctx.lastTs;
      appendBounded(ctx.gapHistory, gap, VG2_ZSCORE_WINDOW);
      if (ctx.gapHistory.length>=4) {
        const {mean,std} = rollingStats(ctx.gapHistory.slice(-W));
        if (std>0) {
          const z = Math.abs((gap-mean)/std);
          if (z>3) { tVerdict="WARN"; tNote=`Δt=${gap}ms z=${z.toFixed(2)} — gap anomaly`; warnCount++; }
          else       { tVerdict="PASS"; tNote=`Δt=${gap}ms within 3σ`; }
        } else { tVerdict="PASS"; tNote=`Δt=${gap}ms (uniform)`; }
      } else { tVerdict="SKIP"; tNote=`gap window ${ctx.gapHistory.length}/4`; }
    }
    ctx.lastTs=ts;
  }
  layers.push({ id:"temporal_coherence", name:"Temporal Coherence", verdict:tVerdict, note:tNote });

  // L3 — Cross-field correlation stability
  let corrVerdict: LVerdict = "SKIP", corrNote="need ≥ 2 numeric fields";
  if (numKeys.length>=2) {
    const [fA,fB] = numKeys;
    const hA = ctx.numericHistory[fA]??[], hB = ctx.numericHistory[fB]??[];
    const minLen = Math.min(hA.length, hB.length);
    if (minLen>=4) {
      const ratios: number[] = [];
      for (let i=Math.max(0,minLen-6); i<minLen; i++)
        if (hB[i]!==0) ratios.push(hA[i]/hB[i]);
      if (ratios.length>=3) {
        const {mean} = rollingStats(ratios);
        const curR = (hB[hB.length-1]!==0) ? (hA[hA.length-1]/hB[hB.length-1]) : mean;
        const dev = mean!==0 ? Math.abs(curR-mean)/Math.abs(mean) : 0;
        if (dev>0.60) { corrVerdict="WARN"; corrNote=`${fA}/${fB} ratio ${(dev*100).toFixed(0)}% shift`; warnCount++; }
        else           { corrVerdict="PASS"; corrNote=`${fA}/${fB} stable (Δ${(dev*100).toFixed(0)}%)`; }
      } else { corrVerdict="SKIP"; corrNote="building ratio window"; }
    } else { corrVerdict="SKIP"; corrNote="building correlation history"; }
  }
  layers.push({ id:"cross_correlation", name:"Cross-Field Correlation", verdict:corrVerdict, note:corrNote });

  // L4 — Range plausibility (P5–P95 with 50% margin)
  let rangeVerdict: LVerdict = "SKIP", rangeNote="no numeric fields";
  if (numKeys.length>0) {
    const hasEnvelope = Object.values(ctx.allValues).some(v=>v.length>=6);
    if (hasEnvelope) {
      const flagged: string[] = [];
      for (const [field,val] of Object.entries(numeric)) {
        const all = ctx.allValues[field]??[];
        if (all.length>=6) {
          const p5=pctile(all,5), p95=pctile(all,95), margin=(p95-p5)*0.5;
          if (val<p5-margin||val>p95+margin) flagged.push(`${field}=${val.toFixed(1)}`);
        }
      }
      if (flagged.length>0) { rangeVerdict="WARN"; rangeNote=`out-of-envelope: ${flagged.join(", ")}`; warnCount++; }
      else                    { rangeVerdict="PASS"; rangeNote="all values within P5–P95 envelope"; }
    } else { rangeVerdict="SKIP"; rangeNote="building range envelope (need 6+ records)"; }
  }
  layers.push({ id:"range_plausibility", name:"Range Plausibility Gate", verdict:rangeVerdict, note:rangeNote });

  // L5 — Spike & null detection (> 10× rolling mean on any field)
  let spikeVerdict: LVerdict = "PASS", spikeNote="no anomalies detected";
  if (numKeys.length>0) {
    const spikes: string[] = [];
    for (const [field,val] of Object.entries(numeric)) {
      const hist = ctx.numericHistory[field]??[];
      if (hist.length>=3) {
        const {mean} = rollingStats(hist.slice(-5));
        if (mean>0 && Math.abs(val)>mean*10) spikes.push(`${field} spike: ${val.toFixed(1)} vs μ=${mean.toFixed(1)}`);
        if (val===0 && mean>1)               spikes.push(`${field} sudden zero (μ=${mean.toFixed(1)})`);
      }
    }
    if (spikes.length>0) { spikeVerdict="WARN"; spikeNote=spikes.join("; "); warnCount++; }
    else if (numKeys.length===0) { spikeVerdict="SKIP"; spikeNote="no numeric fields"; }
  } else { spikeVerdict="SKIP"; spikeNote="no numeric fields"; }
  layers.push({ id:"spike_null", name:"Spike & Null Detection", verdict:spikeVerdict, note:spikeNote });

  // Gate B verdict
  const hasHistory = Object.values(ctx.numericHistory).some(h=>h.length>=3) || ctx.gapHistory.length>=3;
  let verdict: GBVerdict;
  if (hardFail)         verdict="FAIL";
  else if (!hasHistory) verdict="INCONCLUSIVE";
  else if (warnCount>0) verdict="WARN";
  else                   verdict="PASS";

  return { verdict, layers };
}

// ── Combined verdict + confidence ──────────────────────────────────────────────
function combineVerdicts(a: GAVerdict, b: GBVerdict): V2Verdict {
  if (a==="FAIL" && b==="FAIL") return "REJECTED";
  if (a==="FAIL")               return "REJECTED";
  if (b==="FAIL" && a==="PASS") return "CONTESTED";
  if (b==="FAIL" && a==="WARN") return "REJECTED";
  if (b==="INCONCLUSIVE" && a==="PASS") return "VERIFIED/A";
  if (b==="INCONCLUSIVE" && a==="WARN") return "CAVEATED";
  if (a==="PASS" && b==="PASS") return "VERIFIED²";
  return "CAVEATED";
}

function computeConfidence(a: GateAResult, b: GateBResult): number {
  let c = 1.0;
  for (const l of a.layers) {
    if (l.verdict==="SKIP") c-=0.04;
    if (l.verdict==="WARN") c-=0.07;
    if (l.verdict==="FAIL") c-=0.28;
  }
  for (const l of b.layers) {
    if (l.verdict==="SKIP") c-=0.04;
    if (l.verdict==="WARN") c-=0.07;
    if (l.verdict==="FAIL") c-=0.22;
  }
  return Math.max(0, Math.min(1, Number(c.toFixed(3))));
}

// ── Main analysis ──────────────────────────────────────────────────────────────
export function analyzeRecords(records: Record<string,unknown>[], srcLabel: string, runId: string): V2Receipt[] {
  const ctxMap = new Map<string,StreamCtx>();
  const epoch  = Date.now();
  const receipts: V2Receipt[] = [];

  for (let i=0; i<records.length; i++) {
    const r    = records[i];
    const src  = extractSrc(r, srcLabel);
    if (!ctxMap.has(src)) ctxMap.set(src, freshCtx());
    const ctx  = ctxMap.get(src)!;

    const prevTag = ctx.prevTag;
    const gateA = runGateA(r, i, ctx, src);
    const gateB = runGateB(r, ctx);

    const payloadHash = sha256(canonicalJson(r));
    const handshakeHash = sha256(`${gateA.verdict}:${gateB.verdict}:${payloadHash}:${epoch}:${i}`).slice(0, 32);
    const combined  = combineVerdicts(gateA.verdict, gateB.verdict);
    const confidence = computeConfidence(gateA, gateB);

    const seq = extractSeq(r, i);

    receipts.push({
      run_id:runId, record_index:i, source_id:src,
      combined_verdict:combined, confidence,
      gate_a:{ ...gateA, handshake_epoch:epoch }, gate_b:gateB,
      handshake_hash:handshakeHash,
      payload_hash:payloadHash,
      crta_tag:crtaTag(seq, payloadHash, prevTag, src),
      prev_tag:prevTag,
    });
  }
  return receipts;
}

/** Checks receipt field consistency only. It cannot authenticate the source or recover the raw input. */
export function verifyV2ReceiptIntegrity(receipt: V2Receipt): boolean {
  const seqLayer = receipt.gate_a?.layers?.find(layer => layer.id === "sequence_monotone");
  const seq = Number(seqLayer?.value);
  const epoch = receipt.gate_a?.handshake_epoch;
  if (!Number.isSafeInteger(seq) || !Number.isSafeInteger(epoch) || !Number.isSafeInteger(receipt.record_index)
    || !/^[0-9a-f]{64}$/.test(receipt.payload_hash)
    || !/^(GENESIS|[0-9a-f]{32})$/.test(receipt.prev_tag)
    || !/^[0-9a-f]{32}$/.test(receipt.crta_tag)
    || !/^[0-9a-f]{32}$/.test(receipt.handshake_hash)) return false;
  return receipt.crta_tag === crtaTag(seq, receipt.payload_hash, receipt.prev_tag, receipt.source_id)
    && receipt.handshake_hash === sha256(
      `${receipt.gate_a.verdict}:${receipt.gate_b.verdict}:${receipt.payload_hash}:${epoch}:${receipt.record_index}`,
    ).slice(0, 32);
}

/** Verifies sequence linkage within this exported run, not sender identity or raw payload custody. */
export function verifyV2ChainIntegrity(receipts: V2Receipt[]): boolean {
  const previousBySource = new Map<string, string>();
  for (const [index, receipt] of receipts.entries()) {
    if (receipt.record_index !== index || !verifyV2ReceiptIntegrity(receipt)
      || receipt.prev_tag !== (previousBySource.get(receipt.source_id) ?? "GENESIS")) return false;
    previousBySource.set(receipt.source_id, receipt.crta_tag);
  }
  return true;
}

type MintLiveRow = {
  node_id: string;
  epoch_seq: string;
  payload: Record<string, unknown>;
  received_at: string;
  crypto_status: string;
};

type NucleusBinding = {
  codebook_artifact_digest: string | null;
  runtime_version: string | null;
  event_ts: string;
};

async function collectMintLiveRecords(): Promise<{
  nodeId: string | null;
  latestAt: string | null;
  fresh: boolean;
  records: Record<string, unknown>[];
  sourceAuthentication: "signed_nucleus_receipt" | "authenticated_hub_heartbeat" | "unavailable";
  codebookBound: boolean;
}> {
  await ensurePiTelemetryTables();
  const rows = await pool.query<MintLiveRow>(`
    SELECT p.node_id, p.epoch_seq, p.payload, p.received_at, p.crypto_status
    FROM pi_telemetry_packets p
    WHERE p.accepted = TRUE
      AND p.payload->>'receiptType' = 'MNTX-CR'
      AND p.node_id = (
        SELECT node_id
        FROM pi_telemetry_packets
        WHERE accepted = TRUE AND payload->>'receiptType' = 'MNTX-CR'
        ORDER BY received_at DESC
        LIMIT 1
      )
      AND p.received_at > NOW() - INTERVAL '10 minutes'
    ORDER BY p.received_at DESC
    LIMIT 8
  `);
  if (rows.rows.length === 0) {
    return {
      nodeId: null,
      latestAt: null,
      fresh: false,
      records: [],
      sourceAuthentication: "unavailable",
      codebookBound: false,
    };
  }

  const nodeId = rows.rows[0].node_id;
  let nucleus: NucleusBinding | null = null;
  try {
    const binding = await pool.query<NucleusBinding>(
      `SELECT codebook_artifact_digest, runtime_version, event_ts
       FROM nucleus_field_receipts
       WHERE node_id = $1
         AND codebook_artifact_digest IS NOT NULL
         AND runtime_version IS NOT NULL
       ORDER BY sequence DESC
       LIMIT 1`,
      [nodeId],
    );
    nucleus = binding.rows[0] ?? null;
  } catch {
    // Nucleus field custody may not be installed on this Hub. Absence remains explicit.
  }

  const latestAt = rows.rows[0].received_at;
  const fresh = Date.now() - Date.parse(latestAt) <= 90_000;
  const records = rows.rows.slice().reverse().map((row) => {
    const payload = row.payload ?? {};
    const reportedNucleus = payload.nucleus && typeof payload.nucleus === "object"
      ? payload.nucleus as Record<string, unknown>
      : null;
    const reportedCodecVersion = reportedNucleus?.encoderHealthy === true
      && reportedNucleus?.decoderHealthy === true
      && typeof reportedNucleus?.codebookDigest === "string"
      && reportedNucleus.codebookDigest.length >= 16
      && typeof reportedNucleus?.codecVersion === "string"
      ? reportedNucleus.codecVersion
      : null;
    const interfaces = Array.isArray(payload.interfaces)
      ? payload.interfaces.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      : [];
    const uniqueMacs = new Set(
      interfaces.map(item => item.mac).filter((value): value is string => typeof value === "string" && value.length > 0),
    );
    return {
      source: row.node_id,
      seq: Number(row.epoch_seq),
      timestamp: row.received_at,
      interface_count: interfaces.length,
      peer_count: typeof payload.peerCount === "number" ? payload.peerCount : interfaces.length,
      unique_mac_count: uniqueMacs.size,
      ...(reportedCodecVersion ? {
        codec_version: reportedCodecVersion,
        nucleus_encoder_healthy: 1,
        nucleus_decoder_healthy: 1,
      } : {}),
      ...(nucleus ? {
        codec_version: nucleus.runtime_version,
        codebook_digest_present: nucleus.codebook_artifact_digest ? 1 : 0,
        nucleus_receipt_timestamp: nucleus.event_ts,
      } : {}),
    };
  });

  return {
    nodeId,
    latestAt,
    fresh,
    records,
    sourceAuthentication: nucleus ? "signed_nucleus_receipt" : "authenticated_hub_heartbeat",
    codebookBound: Boolean(nucleus?.codebook_artifact_digest),
  };
}

async function persistAnalysis(runId: string, sourceLabel: string, records: Record<string, unknown>[], receipts: V2Receipt[]) {
  const summary = {
    total: receipts.length,
    verified_sq: receipts.filter(r => r.combined_verdict === "VERIFIED²").length,
    verified_a: receipts.filter(r => r.combined_verdict === "VERIFIED/A").length,
    caveated: receipts.filter(r => r.combined_verdict === "CAVEATED").length,
    contested: receipts.filter(r => r.combined_verdict === "CONTESTED").length,
    rejected: receipts.filter(r => r.combined_verdict === "REJECTED").length,
    avg_confidence: receipts.length > 0
      ? Number((receipts.reduce((sum, receipt) => sum + receipt.confidence, 0) / receipts.length).toFixed(3))
      : 0,
  };
  // A run and every receipt must commit together. An interrupted insertion
  // cannot leave a completed run with a partial, misleading receipt chain.
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO vg2_runs(run_id,source_label,record_count,summary,completed_at)
       VALUES($1,$2,$3,$4,NOW())`,
      [runId, sourceLabel, records.length, JSON.stringify(summary)],
    );
    for (let offset = 0; offset < receipts.length; offset += VG2_RECEIPT_INSERT_BATCH_SIZE) {
      const batch = receipts.slice(offset, offset + VG2_RECEIPT_INSERT_BATCH_SIZE);
      const values: unknown[] = [];
      const rows = batch.map((receipt, index) => {
        const row = [
          receipt.run_id, receipt.record_index, receipt.source_id, receipt.combined_verdict, receipt.confidence,
          JSON.stringify(receipt.gate_a), JSON.stringify(receipt.gate_b), receipt.handshake_hash,
          receipt.payload_hash, receipt.crta_tag, receipt.prev_tag,
        ];
        const firstParameter = index * row.length;
        values.push(...row);
        return `(${row.map((_, column) => `$${firstParameter + column + 1}`).join(",")})`;
      });
      await client.query(
        `INSERT INTO vg2_receipts(run_id,record_index,source_id,combined_verdict,confidence,gate_a,gate_b,handshake_hash,payload_hash,crta_tag,prev_tag)
         VALUES ${rows.join(",")}`,
        values,
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return summary;
}

// ── Routes ─────────────────────────────────────────────────────────────────────
router.get("/verigate2/mint-live/status", requireAuth, async (_req: Request, res: Response) => {
  try {
    await ensureTables();
    const live = await collectMintLiveRecords();
    res.json({
      ok: true,
      connected: live.fresh,
      nodeId: live.nodeId,
      latestAt: live.latestAt,
      observationCount: live.records.length,
      sourceAuthentication: live.sourceAuthentication,
      codebookBound: live.codebookBound,
      minimums: { zscore: 4, temporal: 5, correlation: 4, range: 6 },
    });
  } catch (error) {
    console.error("[vg2] mint live status:", error);
    res.status(503).json({ error: "Live MINT Hub evidence is unavailable." });
  }
});

router.post("/verigate2/mint-live", requireAuth, async (_req: Request, res: Response) => {
  try {
    await ensureTables();
    const live = await collectMintLiveRecords();
    if (!live.fresh || !live.nodeId || live.records.length === 0) {
      return res.status(409).json({
        error: "No fresh MINT-Pi Hub heartbeat is available. Start or reconnect the live MINT agent before running VeriGate².",
        latestAt: live.latestAt,
      });
    }
    const runId = `vg2-mint-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const receipts = analyzeRecords(live.records, live.nodeId, runId);
    const summary = await persistAnalysis(runId, live.nodeId, live.records, receipts);
    res.json({
      ok: true,
      runId,
      summary,
      receipts,
      liveEvidence: {
        nodeId: live.nodeId,
        latestAt: live.latestAt,
        observationCount: live.records.length,
        sourceAuthentication: live.sourceAuthentication,
        codebookBound: live.codebookBound,
        aiGovernorExecuted: false,
        note: "Gate B is deterministic telemetry analysis. AI Governor is not represented as executed by this run.",
      },
    });
  } catch (error) {
    console.error("[vg2] mint live run:", error);
    res.status(500).json({ error: "Live MINT analysis failed." });
  }
});

router.post("/verigate2/run", async (req: Request, res: Response) => {
  try {
    // ── API key auth & tier resolution ────────────────────────────────────────
    const authHeader = req.headers["authorization"] as string | undefined;
    const isKeyAuth  = authHeader?.startsWith("Bearer vg2s_");
    if (!isKeyAuth) return res.status(401).json({ error: "A valid VeriGate² API key is required." });
    const FREE_LIMIT = 500;
    const PAID_LIMIT = 50_000;

    const { records: raw, source_label="intake", format="json", csv } = (req.body ?? {}) as {
      records?: unknown[]; source_label?: string; format?: string; csv?: string;
    };

    // Parse first so CSV rows count toward the same per-run and daily limits as JSON.
    let records: Record<string,unknown>[];
    if (format === "csv") {
      if (typeof csv !== "string") return res.status(400).json({ error: "CSV content required" });
      if (csv.includes('"')) return res.status(400).json({ error: "Quoted CSV fields are not supported; submit JSON for complex records." });
      const lines = csv.trim().split(/\r?\n/);
      if (lines.length < 2) return res.status(400).json({ error:"CSV needs header + data rows" });
      if (lines.length - 1 > PAID_LIMIT)
        return res.status(400).json({ error: `max ${PAID_LIMIT.toLocaleString()} records per run` });
      const headers = lines[0].split(",").map(h=>h.trim());
      records = lines.slice(1).map(line => {
        const vals = line.split(",").map(v=>v.trim());
        const rec: Record<string,unknown>={};
        headers.forEach((h,i)=>{ const n=Number(vals[i]); rec[h]=isNaN(n)||vals[i]==="" ? vals[i] : n; });
        return rec;
      });
    } else {
      if (format !== "json" || !Array.isArray(raw) || raw.length === 0 || raw.some(r => !r || typeof r !== "object" || Array.isArray(r)))
        return res.status(400).json({ error: "records must be a non-empty array of objects" });
      if (raw.length > PAID_LIMIT)
        return res.status(400).json({ error: `max ${PAID_LIMIT.toLocaleString()} records per run` });
      records = raw as Record<string,unknown>[];
    }

    // Determine effective record limit before reserving the daily quota.
    let effectiveLimit = FREE_LIMIT;
    let keyContext: { tier: string; keyId: string; email: string } | null = null;
    if (isKeyAuth) {
      keyContext = await validateVg2ApiKey(authHeader, records.length);
      if (keyContext && (keyContext.tier === "standard" || keyContext.tier === "enterprise")) {
        effectiveLimit = PAID_LIMIT;
      } else if (isKeyAuth && !keyContext) {
        // Key present but invalid / daily limit exceeded
        return res.status(429).json({
          error: "Invalid or rate-limited API key. Evaluate tier allows 500 records/day.",
        });
      }
    }

    if (records.length > effectiveLimit)
      return res.status(400).json({
        error: `max ${effectiveLimit.toLocaleString()} records per run`,
        tier: keyContext?.tier ?? "evaluate",
        upgrade: effectiveLimit === FREE_LIMIT
          ? "Upgrade to Standard at /verigate-squared for 50,000 records/run" : undefined,
      });

    await ensureTables();
    const runId   = `vg2-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
    const receipts = analyzeRecords(records, source_label, runId);

    const summary = await persistAnalysis(runId, source_label, records, receipts);

    res.json({
      ok:true, runId, summary, receipts,
      verificationScope: {
        hashAndChainFieldsConsistent: verifyV2ChainIntegrity(receipts),
        checkedFields: ["payload_hash format", "crta_tag", "prev_tag", "handshake_hash", "record_index"],
        sourceAuthenticated: false,
        rawPayloadRetained: false,
        note: "This check does not bind the complete verdict or gate-layer object. Non-keyed hashes do not authenticate the source or retain inputs for independent re-derivation.",
      },
    });
  } catch(err) {
    console.error("[vg2] run:", err);
    res.status(500).json({ error:"analysis failed" });
  }
});

router.get("/verigate2/runs", requireAuth, requireAdmin, async (_req: Request, res: Response) => {
  try {
    await ensureTables();
    const {rows} = await pool.query(
      `SELECT run_id,source_label,record_count,summary,started_at FROM vg2_runs ORDER BY started_at DESC LIMIT 20`
    );
    res.json({ runs:rows });
  } catch(err) { res.status(500).json({ error:"query failed" }); }
});

router.get("/verigate2/export/:runId", requireAuth, requireAdmin, async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const {runId} = req.params;
    const run = await pool.query(`SELECT * FROM vg2_runs WHERE run_id=$1`,[runId]);
    if (run.rows.length===0) return res.status(404).json({ error:"run not found" });
    const rcpts = await pool.query(`SELECT * FROM vg2_receipts WHERE run_id=$1 ORDER BY record_index`,[runId]);
    const pkg = {
      format:"verigate-squared-audit-v1",
      run_id:runId,
      exported_at:new Date().toISOString(),
       run:run.rows[0], receipts:rcpts.rows,
       verification: {
         hashAndChainFieldsConsistent: verifyV2ChainIntegrity(rcpts.rows as V2Receipt[]),
         checkedFields: ["payload_hash format", "crta_tag", "prev_tag", "handshake_hash", "record_index"],
         sourceAuthenticated: false,
         payloadRecomputed: false,
         note: "Only hash and chain fields were checked. Verdicts, confidence and gate layers are not bound by this check; source identity and original payload are not verified.",
       },
      gate_stack:{
        gate_a:{ name:"Structural Integrity Gate", layers:7, patents:["GP-#1272","GP-#1274","GP-#1277"] },
        gate_b:{ name:"Semantic Coherence Gate",   layers:6, patents:["GP-#1273","GP-#1275","GP-#1276"] },
        binding:{ name:"Gate Handshake Consensus", method:"SHA-256(A:B:payload:epoch:idx)", patent:"GP-#1277" },
      },
    };
    res.setHeader("Content-Disposition", `attachment; filename="vg2-audit-${runId}.json"`);
    res.json(pkg);
  } catch(err) { res.status(500).json({ error:"export failed" }); }
});

export default router;
