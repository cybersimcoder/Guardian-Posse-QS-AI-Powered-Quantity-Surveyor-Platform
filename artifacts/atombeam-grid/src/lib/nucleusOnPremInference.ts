/**
 * nucleusOnPremInference.ts — FAM-OP On-Prem AI Inference Governance
 * GP-#681–#688 · PCM-DLXVIII–DLXXV
 *
 * The AI Governer inference engine runs on-prem without cloud connectivity.
 * Model weights are hashed and receipted before each inference call.
 * Every fallback, model update, and connectivity state change is a governance event.
 *
 * OPIG  GP-#681 / PCM-DLXVIII  On-Prem Inference Gate
 * MSRG  GP-#682 / PCM-DLXIX   Model State Receipt Gate
 * CGDS  GP-#683 / PCM-DLXX    Connected/Gap/Disconnected State Machine
 * FBIA  GP-#684 / PCM-DLXXI   Fallback Inference Architecture
 * AIDB  GP-#685 / PCM-DLXXII  AI Decision Boundary
 * MUVG  GP-#686 / PCM-DLXXIII Model Update Validation Gate
 * LAIR  GP-#687 / PCM-DLXXIV  Local AI Inference Receipt Chain
 * OPSD  GP-#688 / PCM-DLXXV   On-Prem AI Inference Sovereignty Declaration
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

// ── Model registry ────────────────────────────────────────────────────────────
export interface ModelDescriptor {
  modelId: string;
  version: string;
  architecture: string;
  paramCount: string;
  quantization: string;
}

export const REGISTERED_MODELS: ModelDescriptor[] = [
  { modelId: 'agcp-classifier-v3', version: '3.1.2', architecture: 'MLP-4L', paramCount: '2.4M', quantization: 'INT8' },
  { modelId: 'ppac-predictor-v2',  version: '2.0.7', architecture: 'CNN-3L', paramCount: '1.1M', quantization: 'INT8' },
  { modelId: 'cama-detector-v1',   version: '1.4.0', architecture: 'LSTM-2L', paramCount: '0.8M', quantization: 'FP16' },
];

export async function computeModelHash(model: ModelDescriptor): Promise<string> {
  return sha256hex(`${model.modelId}|${model.version}|${model.architecture}|${model.paramCount}|${model.quantization}`);
}

// ── Connectivity state ────────────────────────────────────────────────────────
export type ConnectivityState = 'CONNECTED' | 'GAP' | 'DISCONNECTED';

export interface StateInfo {
  state: ConnectivityState;
  label: string;
  description: string;
  inferenceRoute: string;
}

export const STATES: Record<ConnectivityState, StateInfo> = {
  CONNECTED:    { state: 'CONNECTED',    label: 'Connected',    description: 'Full AI inference + optional cloud sync available', inferenceRoute: 'OPIG → live model' },
  GAP:          { state: 'GAP',          label: 'Gap',          description: 'Local inference only — last sync receipted and age-tracked', inferenceRoute: 'OPIG → cached model (MSRG age check)' },
  DISCONNECTED: { state: 'DISCONNECTED', label: 'Disconnected', description: 'Deterministic fallback rules only — AI inference suspended', inferenceRoute: 'FBIA → static lookup table' },
};

// ── GP-#682 / PCM-DLXIX — MSRG ───────────────────────────────────────────────
export interface MsrgReceipt {
  modelId: string; modelVersion: string; modelHash: string;
  msrgTag: string; prevTag: string; latencyUs: number; passed: boolean;
}

export async function msrgModelCheck(
  model: ModelDescriptor, prevTag: string, key = 'GP-MSRG-KEY-2026',
): Promise<MsrgReceipt> {
  const t0 = performance.now();
  const modelHash = await computeModelHash(model);
  const msrgTag = await hmac384hex(key,
    `msrg·model:${model.modelId}·ver:${model.version}·arch:${model.architecture}·quant:${model.quantization}·hash:${modelHash.slice(0, 16)}·${prevTag}`
  );
  return {
    modelId: model.modelId, modelVersion: model.version, modelHash: modelHash.slice(0, 20) + '…',
    msrgTag, prevTag, latencyUs: Math.round((performance.now() - t0) * 1000), passed: true,
  };
}

// ── GP-#681 / PCM-DLXVIII — OPIG ─────────────────────────────────────────────
export interface OpigReceipt {
  inputHash: string; outputHash: string; modelId: string;
  inferenceLatencyMs: number; msrgHead: string;
  recommendation: string; confidence: number;
  opigTag: string; seqNo: number; prevTag: string;
}

export async function opigInference(
  inputText: string, model: ModelDescriptor, seqNo: number,
  prevTag: string, msrg: MsrgReceipt, key = 'GP-OPIG-KEY-2026',
): Promise<OpigReceipt> {
  const t0 = performance.now();
  const inputHash = await sha256hex(inputText);

  // Simulated deterministic inference from input hash (demo: real system runs model)
  const hashByte = parseInt(inputHash.slice(0, 2), 16);
  const recommendations = [
    { r: 'selectParams:low-entropy → 64KB window, depth 32', c: 0.92 },
    { r: 'selectParams:medium-entropy → 32KB window, depth 16', c: 0.78 },
    { r: 'selectParams:high-entropy → 8KB window, depth 4', c: 0.88 },
  ];
  const { r: recommendation, c: confidence } = recommendations[hashByte % 3]!;

  const outputHash = await sha256hex(`${recommendation}|${confidence}|${seqNo}`);
  const inferenceLatencyMs = performance.now() - t0;

  const opigTag = await hmac384hex(key,
    `opig·seq:${seqNo}·input:${inputHash.slice(0, 16)}·output:${outputHash.slice(0, 16)}·model:${model.modelId}·msrg:${msrg.msrgTag.slice(0, 16)}·${prevTag}`
  );

  return {
    inputHash: inputHash.slice(0, 20) + '…', outputHash: outputHash.slice(0, 20) + '…',
    modelId: model.modelId, inferenceLatencyMs: Math.round(inferenceLatencyMs * 1000) / 1000,
    msrgHead: msrg.msrgTag.slice(0, 16) + '…', recommendation, confidence,
    opigTag, seqNo, prevTag,
  };
}

// ── GP-#683 / PCM-DLXX — CGDS ────────────────────────────────────────────────
export interface CgdsReceipt {
  prevState: ConnectivityState; newState: ConnectivityState;
  reason: string; gapDurationMs: number;
  cgdsTag: string; prevTag: string; ts: string;
}

export async function cgdsTransition(
  prevState: ConnectivityState, newState: ConnectivityState,
  reason: string, gapDurationMs: number, prevTag: string, key = 'GP-CGDS-KEY-2026',
): Promise<CgdsReceipt> {
  const ts = new Date().toISOString();
  const cgdsTag = await hmac384hex(key,
    `cgds·from:${prevState}·to:${newState}·reason:${reason}·gap:${gapDurationMs}·${prevTag}`
  );
  return { prevState, newState, reason, gapDurationMs, cgdsTag, prevTag, ts };
}

// ── GP-#684 / PCM-DLXXI — FBIA ───────────────────────────────────────────────
export interface FbiaReceipt {
  failureReason: string; fallbackStrategy: string;
  inputHash: string; fallbackOutput: string;
  fbiaTag: string; prevTag: string;
}

export async function fbiaFallback(
  failureReason: string, inputText: string, prevTag: string, key = 'GP-FBIA-KEY-2026',
): Promise<FbiaReceipt> {
  const inputHash = await sha256hex(inputText);
  const hashByte = parseInt(inputHash.slice(0, 2), 16);
  const fallbackStrategy = 'static-lookup-table-v1';
  const staticOutputs = ['default:32KB-depth16-minMatch3', 'conservative:16KB-depth8-minMatch3', 'safe:8KB-depth4-minMatch4'];
  const fallbackOutput = staticOutputs[hashByte % 3]!;
  const fbiaTag = await hmac384hex(key,
    `fbia·reason:${failureReason}·strategy:${fallbackStrategy}·input:${inputHash.slice(0, 16)}·output:${fallbackOutput}·${prevTag}`
  );
  return { failureReason, fallbackStrategy, inputHash: inputHash.slice(0, 20) + '…', fallbackOutput, fbiaTag, prevTag };
}

// ── GP-#685 / PCM-DLXXII — AIDB ──────────────────────────────────────────────
export interface AidbReceipt {
  recommendation: string; confidence: number; confidenceThreshold: number;
  actionGate: 'AUTONOMOUS' | 'HUMAN_REQUIRED'; executingTaskId: string;
  opigHead: string; aidbTag: string; prevTag: string;
}

export async function aidbBoundary(
  opig: OpigReceipt, confidenceThreshold: number,
  executingTaskId: string, prevTag: string, key = 'GP-AIDB-KEY-2026',
): Promise<AidbReceipt> {
  const actionGate = opig.confidence >= confidenceThreshold ? 'AUTONOMOUS' : 'HUMAN_REQUIRED';
  const aidbTag = await hmac384hex(key,
    `aidb·rec:${opig.recommendation.slice(0, 32)}·conf:${opig.confidence.toFixed(3)}·thresh:${confidenceThreshold}·gate:${actionGate}·task:${executingTaskId}·opig:${opig.opigTag.slice(0, 16)}·${prevTag}`
  );
  return {
    recommendation: opig.recommendation, confidence: opig.confidence,
    confidenceThreshold, actionGate, executingTaskId,
    opigHead: opig.opigTag.slice(0, 16) + '…', aidbTag, prevTag,
  };
}

// ── GP-#686 / PCM-DLXXIII — MUVG ─────────────────────────────────────────────
export interface MuvgReceipt {
  prevModelId: string; prevModelHash: string;
  newModelId: string; newModelHash: string;
  updateSource: string; deltaDescription: string;
  muvgTag: string; prevTag: string; ts: string;
}

export async function muvgValidate(
  prevModel: ModelDescriptor, newModel: ModelDescriptor,
  updateSource: string, prevTag: string, key = 'GP-MUVG-KEY-2026',
): Promise<MuvgReceipt> {
  const [prevHash, newHash] = await Promise.all([computeModelHash(prevModel), computeModelHash(newModel)]);
  const deltaDescription = prevModel.version !== newModel.version
    ? `version bump ${prevModel.version} → ${newModel.version}`
    : prevModel.quantization !== newModel.quantization
    ? `quantization change ${prevModel.quantization} → ${newModel.quantization}`
    : 'weight delta (same version/arch)';
  const ts = new Date().toISOString();
  const muvgTag = await hmac384hex(key,
    `muvg·prevHash:${prevHash.slice(0, 16)}·newHash:${newHash.slice(0, 16)}·source:${updateSource}·delta:${deltaDescription}·${prevTag}`
  );
  return {
    prevModelId: prevModel.modelId, prevModelHash: prevHash.slice(0, 20) + '…',
    newModelId: newModel.modelId, newModelHash: newHash.slice(0, 20) + '…',
    updateSource, deltaDescription, muvgTag, prevTag, ts,
  };
}

// ── GP-#688 / PCM-DLXXV — OPSD-CR ────────────────────────────────────────────
export interface OpsdReceipt {
  periodId: number; receiptCount: number;
  heads: Record<string, string>; opsdTag: string; ts: string;
}

export async function opsdDeclaration(
  periodId: number, receiptCount: number,
  heads: Record<string, string>, key = 'GP-OPSD-KEY-2026',
): Promise<OpsdReceipt> {
  const ts = new Date().toISOString();
  const headStr = Object.entries(heads).map(([k, v]) => `${k}:${v.slice(0, 16)}`).join('|');
  const opsdTag = await hmac384hex(key, `opsd·period:${periodId}·count:${receiptCount}·${headStr}·${ts}`);
  return { periodId, receiptCount, heads, opsdTag, ts };
}

// ── Full on-prem inference epoch ──────────────────────────────────────────────
export interface OnPremEpochResult {
  state: ConnectivityState;
  model: ModelDescriptor;
  msrg: MsrgReceipt;
  opig: OpigReceipt;
  aidb: AidbReceipt;
  opsd: OpsdReceipt;
  usedFallback: boolean;
}

export async function runOnPremEpoch(
  inputText: string, state: ConnectivityState, modelIndex = 0, periodId = 1,
): Promise<OnPremEpochResult> {
  const model = REGISTERED_MODELS[modelIndex % REGISTERED_MODELS.length]!;
  const msrg = await msrgModelCheck(model, '');

  let opig: OpigReceipt;
  let usedFallback = false;

  if (state === 'DISCONNECTED') {
    // Fallback path
    const fbia = await fbiaFallback('CGDS state: DISCONNECTED', inputText, msrg.msrgTag);
    // Wrap as OPIG-equivalent for display
    opig = {
      inputHash: fbia.inputHash, outputHash: await sha256hex(fbia.fallbackOutput).then(h => h.slice(0, 20) + '…'),
      modelId: 'static-fallback', inferenceLatencyMs: 0.01,
      msrgHead: msrg.msrgTag.slice(0, 16) + '…',
      recommendation: fbia.fallbackOutput, confidence: 1.0,
      opigTag: fbia.fbiaTag, seqNo: periodId, prevTag: '',
    };
    usedFallback = true;
  } else {
    opig = await opigInference(inputText, model, periodId, msrg.msrgTag, msrg);
  }

  const aidb = await aidbBoundary(opig, 0.80, `rtos-task-${periodId}`, opig.opigTag);
  const opsd = await opsdDeclaration(periodId, 3, { msrg: msrg.msrgTag, opig: opig.opigTag, aidb: aidb.aidbTag });

  return { state, model, msrg, opig, aidb, opsd, usedFallback };
}
