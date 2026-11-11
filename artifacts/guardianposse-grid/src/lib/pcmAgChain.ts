/**
 * pcmAgChain.ts — FAM-AG AI Model Governance Evidence (Full Chain Arc)
 * GP-#357–#360 · PCM-CCXLIV–CCXLVII
 *
 * Four WebCrypto HMAC-SHA-256 receipts closing the AI governance forensic
 * gap: model version and training data provenance → per-inference audit →
 * responsible-AI sign-off. INF-CR bridges Nucleus CRTA chains directly,
 * unifying codec-level inference provenance with enterprise governance.
 * Terminal receipt MGT-CR binds FAM-IRM RCV-CR — making this the CHAIN
 * ROOT of the full 7-family audit stack (FAM-EG → FAM-HW → FAM-DC →
 * FAM-PHY → FAM-CC → FAM-IRM → FAM-AG).
 */

export async function initAgChainKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}
async function hmac(key: CryptoKey, msg: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
}

/**
 * PCM-CCXLIV · GP-#357 · MVR-CR — Model Version Receipt
 *
 * Binds model hash (SHA-256 of weights + architecture), training data
 * version hash, hyperparameter snapshot hash, and training infrastructure
 * fingerprint into a single HMAC tag. A model promoted to production without
 * matching the approved training run changes the model hash — MVR.1 captures
 * this permanently. Shadow model substitution (the production model is not
 * the audited model) leaves a chain divergence from the declared MVR hash.
 * Standards: EU AI Act Art. 9/10/13 · NIST AI RMF GOVERN 1.2 ·
 * ISO/IEC 42001 §8.4 · FDA SaMD guidance · SEC AI model risk.
 */
export interface MvrChainInput {
  modelId: string; modelHash: string; trainingDataVersionHash: string;
  hyperparameterSnapshotHash: string; trainingInfrastructureId: string;
  modelVersion: string; approvedForProduction: boolean;
  prevMvrTag: string; issuedAt: number;
}
export interface MvrChainReceipt { input: MvrChainInput; tag: string; shortTag: string; }

export async function mintMvrChainReceipt(key: CryptoKey, input: MvrChainInput): Promise<MvrChainReceipt> {
  const msg = [input.modelId, input.modelHash, input.trainingDataVersionHash,
    input.hyperparameterSnapshotHash, input.trainingInfrastructureId,
    input.modelVersion, input.approvedForProduction,
    input.prevMvrTag, input.issuedAt].join("|");
  const tag = await hmac(key, msg);
  return { input, tag, shortTag: tag.slice(0, 10) };
}

/**
 * PCM-CCXLV · GP-#358 · TDP-CR — Training Data Provenance Receipt
 *
 * Binds dataset fingerprint, bias assessment result and score, data
 * lineage hash, and consent/licensing attestation hash into a single
 * HMAC receipt anchored to MVR-CR. A dataset used for training not
 * included in the declared lineage hash diverges TDP.2. A bias
 * assessment report with a different score than declared changes TDP.3.
 * Standards: EU AI Act Art. 10 · NIST AI RMF MAP 2.1 ·
 * ISO/IEC 42001 §8.3 · FTC AI fairness guidance · IEEE 7003.
 */
export type AgBiasResult = "pass" | "fail" | "conditional";

export interface TdpChainInput {
  modelId: string; datasetFingerprint: string; dataLineageHash: string;
  biasAssessmentResult: AgBiasResult; biasFairnessScore: number;
  consentLicensingHash: string; datasetSizeGb: number;
  prevMvrReceiptTag: string; prevTdpTag: string; issuedAt: number;
}
export interface TdpChainReceipt { input: TdpChainInput; tag: string; shortTag: string; }

export async function mintTdpChainReceipt(key: CryptoKey, input: TdpChainInput): Promise<TdpChainReceipt> {
  const msg = [input.modelId, input.datasetFingerprint, input.dataLineageHash,
    input.biasAssessmentResult, input.biasFairnessScore.toFixed(4),
    input.consentLicensingHash, input.datasetSizeGb.toFixed(1),
    input.prevMvrReceiptTag, input.prevTdpTag, input.issuedAt].join("|");
  const tag = await hmac(key, msg);
  return { input, tag, shortTag: tag.slice(0, 10) };
}

/**
 * PCM-CCXLVI · GP-#359 · INF-CR — Inference Audit Receipt
 *
 * The bridge between enterprise AI governance and Nucleus codec-level
 * inference provenance. Binds prompt hash, response hash, model version
 * tag (from MVR-CR), and the upstream Nucleus CRTA tag. A consequential
 * inference cannot be retroactively attributed to a different model version,
 * and its codec-level provenance chain (Nucleus CRTA) is cryptographically
 * tied to the enterprise governance record. Response hash mismatch diverges
 * INF.1 permanently.
 * Standards: EU AI Act Art. 12 · NIST AI RMF MANAGE 1.3 ·
 * ISO/IEC 42001 §9.1 · FDA SaMD surveillance · FINRA AI supervisory.
 */
export interface InfChainInput {
  modelId: string; inferenceId: string;
  promptHash: string; responseHash: string;
  modelVersionTag: string; nucleusCrtaTag: string;
  consequentialDecisionFlag: boolean;
  prevMvrReceiptTag: string; prevTdpReceiptTag: string;
  prevInfTag: string; issuedAt: number;
}
export interface InfChainReceipt { input: InfChainInput; tag: string; shortTag: string; }

export async function mintInfChainReceipt(key: CryptoKey, input: InfChainInput): Promise<InfChainReceipt> {
  const msg = [input.modelId, input.inferenceId,
    input.promptHash, input.responseHash, input.modelVersionTag,
    input.nucleusCrtaTag, input.consequentialDecisionFlag,
    input.prevMvrReceiptTag, input.prevTdpReceiptTag,
    input.prevInfTag, input.issuedAt].join("|");
  const tag = await hmac(key, msg);
  return { input, tag, shortTag: tag.slice(0, 10) };
}

/**
 * PCM-CCXLVII · GP-#360 · MGT-CR — Model Governance Sign-off Receipt
 *
 * The terminal receipt of FAM-AG and the CHAIN ROOT of the full
 * 7-family audit stack. Binds responsible AI officer ID, regulatory
 * review outcome, final approval status, and the upstream FAM-IRM RCV-CR
 * tag into a single HMAC receipt anchored to INF-CR. The FAM-IRM binding
 * means a model approved before a known incident was remediated carries
 * a permanent chain divergence. From this single tag: SOC 2 Type II
 * evidence (CC6/CC7/CC9/A1/PI1), NIST AI RMF submission (all four
 * functions GOVERN/MAP/MEASURE/MANAGE), and SEC climate disclosure
 * (Scope 2 via FAM-DC CAR-CR) can each be derived.
 * Standards: EU AI Act Art. 9/17 · NIST AI RMF GOVERN 6.1 ·
 * ISO/IEC 42001 §9.3 · SEC AI model risk · DORA Art. 17 · SOC 2 PI1.5.
 */
export type AgGovernanceOutcome = "approved" | "conditional" | "rejected" | "under-review";

export interface MgtChainInput {
  modelId: string; responsibleAiOfficerId: string;
  regulatoryReviewOutcome: AgGovernanceOutcome;
  regulatoryFrameworks: string[];
  riskRating: "low" | "medium" | "high" | "critical";
  approvalExpiryUtc: number;
  prevInfReceiptTag: string; prevRcvReceiptTag: string;
  prevMgtTag: string; issuedAt: number;
}
export interface MgtChainReceipt {
  input: MgtChainInput;
  chainRootContext: string;
  tag: string; shortTag: string;
}

export async function mintMgtChainReceipt(key: CryptoKey, input: MgtChainInput): Promise<MgtChainReceipt> {
  const chainRootContext = `FAM-EG→FAM-HW→FAM-DC→FAM-PHY→FAM-CC→FAM-IRM→FAM-AG::${input.modelId}`;
  const msg = [input.modelId, input.responsibleAiOfficerId,
    input.regulatoryReviewOutcome, input.regulatoryFrameworks.sort().join(","),
    input.riskRating, input.approvalExpiryUtc, chainRootContext,
    input.prevInfReceiptTag, input.prevRcvReceiptTag,
    input.prevMgtTag, input.issuedAt].join("|");
  const tag = await hmac(key, msg);
  return { input, chainRootContext, tag, shortTag: tag.slice(0, 10) };
}
