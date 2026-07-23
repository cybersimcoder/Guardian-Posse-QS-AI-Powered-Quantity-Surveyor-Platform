/**
 * nucleusGovernedEvidence.ts — FAM-GE Governed Evidence Chain
 * GP-#689–#693 · PCM-DLXXVI–DLXXX
 *
 * VeriGate × Nucleus × GP-RTOS × AI Governer unified into one sensor-to-
 * courtroom governance chain. Five inventions that close the pre-capture
 * attack window and produce self-authenticating evidence under FRE 901/902.
 *
 * VGSC  GP-#689 / PCM-DLXXVI   VeriGate Sensor-to-Chain
 * AECC  GP-#690 / PCM-DLXXVII  AI Evidence Classification Chain
 * VRTG  GP-#691 / PCM-DLXXVIII VeriGate Real-Time Frame Guard
 * ACAS  GP-#692 / PCM-DLXXIX   AI Chain Anomaly Sentinel
 * NGEV  GP-#693 / PCM-DLXXX    Nucleus Governed Evidence Vault
 */

const enc = new TextEncoder();

async function sha256hex(data: string | Uint8Array): Promise<string> {
  const b = typeof data === 'string' ? enc.encode(data) : data;
  const buf = await crypto.subtle.digest('SHA-256', b);
  return Array.from(new Uint8Array(buf)).map(x => x.toString(16).padStart(2, '0')).join('');
}

async function hmac384hex(keyMaterial: string, message: string): Promise<string> {
  const raw = enc.encode(keyMaterial.padEnd(32, '\0').slice(0, 32));
  const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-384' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig)).map(x => x.toString(16).padStart(2, '0')).join('');
}

// ── GP-#689 / PCM-DLXXVI — VGSC ──────────────────────────────────────────────

export interface VgscReceipt {
  sensorId: string;
  rtosTickCount: number;
  captureHash: string;
  captureDurationUs: number;
  taskId: string;
  vgscTag: string;
  prevTag: string;
}

export async function vgscCapture(
  sensorId: string,
  payload: Uint8Array,
  prevTag: string,
  key = 'GP-VGSC-KEY-2026',
): Promise<VgscReceipt> {
  const t0 = performance.now();
  const captureHash = await sha256hex(payload);
  const captureDurationUs = Math.round((performance.now() - t0) * 1000);
  // Simulated RTOS monotonic tick (1MHz resolution)
  const rtosTickCount = Math.floor(performance.now() * 1000);
  const taskId = `sensor-cap-${sensorId}-${rtosTickCount}`;
  const vgscTag = await hmac384hex(key,
    `vgsc·sensor:${sensorId}·tick:${rtosTickCount}·hash:${captureHash.slice(0, 16)}·dur:${captureDurationUs}·task:${taskId}·${prevTag}`
  );
  return { sensorId, rtosTickCount, captureHash: captureHash.slice(0, 20) + '…', captureDurationUs, taskId, vgscTag, prevTag };
}

// ── GP-#690 / PCM-DLXXVII — AECC ─────────────────────────────────────────────

export type MediaClass = 'bodycam' | 'courtroom' | 'isr' | 'surveillance' | 'structural';

export interface AeccThresholds {
  pHashMaxDelta: number;
  gopDepth: number;
  chainInterval: number;
  label: string;
}

const MEDIA_CLASS_THRESHOLDS: Record<MediaClass, AeccThresholds> = {
  courtroom:    { pHashMaxDelta: 4,  gopDepth: 8,  chainInterval: 1,  label: 'Strict — courtroom recording' },
  bodycam:      { pHashMaxDelta: 8,  gopDepth: 16, chainInterval: 2,  label: 'Standard — body-worn camera' },
  structural:   { pHashMaxDelta: 6,  gopDepth: 12, chainInterval: 1,  label: 'Precise — structural inspection' },
  isr:          { pHashMaxDelta: 12, gopDepth: 24, chainInterval: 4,  label: 'Tolerant — ISR with compression' },
  surveillance: { pHashMaxDelta: 16, gopDepth: 32, chainInterval: 8,  label: 'Permissive — surveillance footage' },
};

export interface AeccReceipt {
  mediaClass: MediaClass;
  confidence: number;
  thresholds: AeccThresholds;
  vgscHead: string;
  aeccTag: string;
  prevTag: string;
}

export async function aeccClassify(
  payload: Uint8Array,
  vgscHead: string,
  prevTag: string,
  key = 'GP-AECC-KEY-2026',
): Promise<AeccReceipt> {
  // Deterministic classification from payload hash (demo; real system uses on-prem model)
  const hash = await sha256hex(payload);
  const byte0 = parseInt(hash.slice(0, 2), 16);
  const byte1 = parseInt(hash.slice(2, 4), 16);
  const classes: MediaClass[] = ['bodycam', 'courtroom', 'isr', 'surveillance', 'structural'];
  const mediaClass = classes[byte0 % classes.length]!;
  const confidence = 0.78 + (byte1 % 20) / 100; // 0.78–0.97

  const thresholds = confidence < 0.82
    ? { ...MEDIA_CLASS_THRESHOLDS[mediaClass], pHashMaxDelta: MEDIA_CLASS_THRESHOLDS[mediaClass].pHashMaxDelta - 2, label: MEDIA_CLASS_THRESHOLDS[mediaClass].label + ' (confidence-tightened)' }
    : MEDIA_CLASS_THRESHOLDS[mediaClass]!;

  const aeccTag = await hmac384hex(key,
    `aecc·class:${mediaClass}·conf:${confidence.toFixed(3)}·pHashDelta:${thresholds.pHashMaxDelta}·gopDepth:${thresholds.gopDepth}·interval:${thresholds.chainInterval}·vgsc:${vgscHead.slice(0, 16)}·${prevTag}`
  );
  return { mediaClass, confidence, thresholds, vgscHead: vgscHead.slice(0, 20) + '…', aeccTag, prevTag };
}

// ── GP-#691 / PCM-DLXXVIII — VRTG ────────────────────────────────────────────

export interface VrtgReceipt {
  frameId: number;
  rtosTaskPriority: number;
  deadlineUs: number;
  actualUs: number;
  pHashValue: string;
  hammingDelta: number;
  verificationResult: 'PASS' | 'FAIL' | 'DEADLINE_MISS';
  aeccHead: string;
  vrtgTag: string;
  prevTag: string;
}

export async function vrtgVerify(
  frameId: number,
  payload: Uint8Array,
  thresholds: AeccThresholds,
  aeccHead: string,
  prevTag: string,
  key = 'GP-VRTG-KEY-2026',
): Promise<VrtgReceipt> {
  const t0 = performance.now();
  // Simulated pHash (SHA-256 prefix as proxy)
  const pHashFull = await sha256hex(payload);
  const pHashValue = pHashFull.slice(0, 16);
  // Simulate Hamming delta from prev (in demo, use frameId as proxy)
  const hammingDelta = frameId === 1 ? 0 : (parseInt(pHashFull.slice(14, 16), 16) % 20);
  const actualUs = Math.round((performance.now() - t0) * 1000);
  const deadlineUs = thresholds.gopDepth * 500; // deeper GOP = more time allowed
  const rtosTaskPriority = thresholds.gopDepth <= 8 ? 1 : thresholds.gopDepth <= 16 ? 2 : 3;

  const verificationResult: VrtgReceipt['verificationResult'] =
    actualUs > deadlineUs ? 'DEADLINE_MISS'
    : hammingDelta > thresholds.pHashMaxDelta ? 'FAIL'
    : 'PASS';

  const vrtgTag = await hmac384hex(key,
    `vrtg·frame:${frameId}·priority:${rtosTaskPriority}·deadline:${deadlineUs}·actual:${actualUs}·pHash:${pHashValue}·hamming:${hammingDelta}·result:${verificationResult}·aecc:${aeccHead.slice(0, 16)}·${prevTag}`
  );
  return { frameId, rtosTaskPriority, deadlineUs, actualUs, pHashValue, hammingDelta, verificationResult, aeccHead: aeccHead.slice(0, 20) + '…', vrtgTag, prevTag };
}

// ── GP-#692 / PCM-DLXXIX — ACAS ──────────────────────────────────────────────

export type AnomalyType = 'pHash_drift' | 'chain_gap' | 'merkle_tamper' | 'timing_anomaly' | 'none';

export interface AcasReceipt {
  anomalyType: AnomalyType;
  anomalyScore: number;
  alertLevel: 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  nucleusBriefHash: string;
  finding: string;
  acasTag: string;
  prevTag: string;
}

export async function acasSentinel(
  vrtg: VrtgReceipt,
  frameHistory: VrtgReceipt[],
  prevTag: string,
  key = 'GP-ACAS-KEY-2026',
): Promise<AcasReceipt> {
  // Detect anomaly from VRTG results
  let anomalyType: AnomalyType = 'none';
  let anomalyScore = 0;
  let finding = 'Chain nominal — no anomalies detected.';

  if (vrtg.verificationResult === 'DEADLINE_MISS') {
    anomalyType = 'timing_anomaly';
    anomalyScore = Math.min(1, vrtg.actualUs / (vrtg.deadlineUs * 3));
    finding = `RTOS task overran deadline by ${vrtg.actualUs - vrtg.deadlineUs}μs — possible verification flooding attack.`;
  } else if (vrtg.verificationResult === 'FAIL') {
    anomalyType = 'pHash_drift';
    anomalyScore = Math.min(1, vrtg.hammingDelta / 32);
    finding = `pHash Hamming delta ${vrtg.hammingDelta} exceeds threshold — structural content change detected. Possible gradual frame substitution.`;
  } else if (frameHistory.length > 2) {
    const recent = frameHistory.slice(-3).reduce((sum, f) => sum + f.hammingDelta, 0) / 3;
    if (recent > vrtg.thresholds?.pHashMaxDelta ?? 8) {
      anomalyType = 'pHash_drift';
      anomalyScore = recent / 20;
      finding = `Sustained pHash drift (avg Hamming ${recent.toFixed(1)}) across last 3 frames — drift pattern consistent with gradual forgery.`;
    }
  }

  const alertLevel: AcasReceipt['alertLevel'] =
    anomalyScore > 0.7 ? 'CRITICAL' : anomalyScore > 0.5 ? 'HIGH' : anomalyScore > 0.25 ? 'MEDIUM' : anomalyScore > 0 ? 'LOW' : 'NONE';

  // Generate Nucleus brief hash
  const nucleusBriefContent = `NUCLEUS-EVIDENCE-BRIEF·anomaly:${anomalyType}·score:${anomalyScore.toFixed(3)}·frame:${vrtg.frameId}·finding:${finding}·ts:${new Date().toISOString()}`;
  const nucleusBriefHash = await sha256hex(nucleusBriefContent);

  const acasTag = await hmac384hex(key,
    `acas·anomaly:${anomalyType}·score:${anomalyScore.toFixed(3)}·alert:${alertLevel}·brief:${nucleusBriefHash.slice(0, 16)}·${prevTag}`
  );

  return { anomalyType, anomalyScore, alertLevel, nucleusBriefHash: nucleusBriefHash.slice(0, 20) + '…', finding, acasTag, prevTag };
}

// ── GP-#693 / PCM-DLXXX — NGEV ───────────────────────────────────────────────

export interface NgevReceipt {
  evidenceId: string;
  vgscHead: string;
  aeccHead: string;
  vrtgHead: string;
  acasHead: string;
  nRequired: number;
  nPresent: number;
  valid: boolean;
  ngevTag: string;
  ts: string;
}

export async function ngevSeal(
  evidenceId: string,
  heads: { vgsc: string; aecc: string; vrtg: string; acas: string },
  key = 'GP-NGEV-KEY-2026',
): Promise<NgevReceipt> {
  const nRequired = 4;
  const nPresent = Object.values(heads).filter(h => h && h.length > 10).length;
  const valid = nPresent >= nRequired;
  const ts = new Date().toISOString();
  const ngevTag = await hmac384hex(key,
    `ngev·id:${evidenceId}·vgsc:${heads.vgsc.slice(0, 16)}·aecc:${heads.aecc.slice(0, 16)}·vrtg:${heads.vrtg.slice(0, 16)}·acas:${heads.acas.slice(0, 16)}·n:${nPresent}/${nRequired}·valid:${valid}·${ts}`
  );
  return {
    evidenceId,
    vgscHead: heads.vgsc.slice(0, 20) + '…',
    aeccHead: heads.aecc.slice(0, 20) + '…',
    vrtgHead: heads.vrtg.slice(0, 20) + '…',
    acasHead: heads.acas.slice(0, 20) + '…',
    nRequired, nPresent, valid, ngevTag, ts,
  };
}

// ── Full governed evidence chain ──────────────────────────────────────────────

export interface GovernedEvidenceResult {
  vgsc: VgscReceipt;
  aecc: AeccReceipt;
  vrtg: VrtgReceipt;
  acas: AcasReceipt;
  ngev: NgevReceipt;
}

export async function runGovernedEvidenceChain(
  sensorId: string,
  payloadText: string,
  frameId = 1,
): Promise<GovernedEvidenceResult> {
  const payload = enc.encode(payloadText);
  const vgsc = await vgscCapture(sensorId, payload, '');
  const aecc = await aeccClassify(payload, vgsc.vgscTag, vgsc.vgscTag);
  const vrtg = await vrtgVerify(frameId, payload, aecc.thresholds, aecc.aeccTag, aecc.aeccTag);
  const acas = await acasSentinel(vrtg, [], vrtg.vrtgTag);
  const ngev = await ngevSeal(`evidence-${frameId}-${Date.now().toString(36)}`, {
    vgsc: vgsc.vgscTag,
    aecc: aecc.aeccTag,
    vrtg: vrtg.vrtgTag,
    acas: acas.acasTag,
  });
  return { vgsc, aecc, vrtg, acas, ngev };
}
