import crypto from "node:crypto";

const SHA = /^[a-f0-9]{64}$/;
const OLLAMA_DIGEST = /^sha256:[a-f0-9]{64}$/;

export type ApprovedModel = {
  schema: "lsoa-approved-model-v2";
  approvalId: string;
  preparationId: string;
  modelId: "llama3.1-8b" | "deepseek-r1-7b";
  modelName: string;
  ollamaDigest: string;
  adapterOutputSha256: string;
  trainingCorpusSha256: string;
  corpusMetadataSha256: string;
  evaluationMetadataSha256: string;
  postTrainingEvaluationSha256: string;
  preparationReceiptSha256: string;
  evaluation: { passed: true; reviewedBy: string; reviewedAt: string };
  rollbackTested: true;
  approvedAt: string;
  expiresAt: string;
  signature: string;
};

// Match the JSON canonicalization used by the governed preparation receipt.
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function verifyModelApproval(input: unknown, publicKey: string, now = new Date()): ApprovedModel {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Model approval is not an object");
  const record = input as Record<string, unknown>;
  const fields = [
    "schema", "approvalId", "preparationId", "modelId", "modelName", "ollamaDigest",
    "adapterOutputSha256", "trainingCorpusSha256", "corpusMetadataSha256",
    "evaluationMetadataSha256", "postTrainingEvaluationSha256", "preparationReceiptSha256", "evaluation",
    "approvedAt", "expiresAt", "rollbackTested", "signature",
  ];
  if (Object.keys(record).sort().join("|") !== fields.sort().join("|")) {
    throw new Error("Model approval has missing or unexpected fields");
  }
  if (record.schema !== "lsoa-approved-model-v2"
    || !["llama3.1-8b", "deepseek-r1-7b"].includes(String(record.modelId))
    || typeof record.approvalId !== "string" || !/^app_[a-zA-Z0-9_-]{8,80}$/.test(record.approvalId)
    || typeof record.preparationId !== "string" || !/^smp_[a-zA-Z0-9_-]{8,80}$/.test(record.preparationId)
    || typeof record.modelName !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,127}$/.test(record.modelName)
    || !OLLAMA_DIGEST.test(String(record.ollamaDigest))
    || !["adapterOutputSha256", "trainingCorpusSha256", "corpusMetadataSha256",
      "evaluationMetadataSha256", "postTrainingEvaluationSha256", "preparationReceiptSha256"].every(key => SHA.test(String(record[key])))
  ) throw new Error("Model approval is incomplete or has an invalid model identity");
  const evaluation = record.evaluation as Record<string, unknown> | null;
  if (!evaluation || Object.keys(evaluation).sort().join("|") !== "passed|reviewedAt|reviewedBy"
    || evaluation.passed !== true || typeof evaluation.reviewedBy !== "string"
    || !evaluation.reviewedBy.trim() || !validDate(evaluation.reviewedAt)
    || record.rollbackTested !== true) {
    throw new Error("Model approval requires a recorded passing human evaluation");
  }
  if (!validDate(record.approvedAt) || !validDate(record.expiresAt)
    || Date.parse(String(record.approvedAt)) > now.getTime()
    || Date.parse(String(record.expiresAt)) <= now.getTime()
    || Date.parse(String(evaluation.reviewedAt)) > Date.parse(String(record.approvedAt))) {
    throw new Error("Model approval is expired or has invalid review dates");
  }
  if (typeof record.signature !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(record.signature)) {
    throw new Error("Model approval has no valid signature");
  }
  const { signature, ...payload } = record;
  let valid = false;
  try {
    const key = crypto.createPublicKey(publicKey);
    if (key.asymmetricKeyType !== "ed25519") throw new Error("Expected Ed25519");
    valid = crypto.verify(null, Buffer.from(canonicalJson(payload)), key, Buffer.from(signature, "base64"));
  } catch {
    // Malformed keys and signatures fail closed.
  }
  if (!valid) throw new Error("Model approval signature is not trusted");
  return input as ApprovedModel;
}

export function verifyPostTrainingEvaluation(approval: ApprovedModel, bytes: Buffer): void {
  const sha = crypto.createHash("sha256").update(bytes).digest("hex");
  if (sha !== approval.postTrainingEvaluationSha256) throw new Error("Post-training evaluation file changed");
  let evaluation: Record<string, unknown>;
  try {
    evaluation = JSON.parse(bytes.toString("utf8")) as Record<string, unknown>;
  } catch {
    throw new Error("Post-training evaluation is not valid JSON");
  }
  const cases = evaluation.cases;
  if (evaluation.schema !== "lsoa-post-training-evaluation-v1"
    || evaluation.preparationId !== approval.preparationId
    || evaluation.adapterOutputSha256 !== approval.adapterOutputSha256
    || evaluation.modelName !== approval.modelName
    || evaluation.ollamaDigest !== approval.ollamaDigest
    || evaluation.passed !== true || evaluation.reviewedBy !== approval.evaluation.reviewedBy
    || !validDate(evaluation.reviewedAt)
    || Date.parse(String(evaluation.reviewedAt)) > Date.parse(approval.approvedAt)
    || !Array.isArray(cases) || cases.length < 2
    || !cases.every(item => item && typeof item === "object" && typeof item.id === "string"
      && item.id.length > 0 && ["supported", "unsupported"].includes(item.category)
      && item.passed === true)
    || new Set(cases.map(item => item.id)).size !== cases.length
    || !cases.some(item => item.category === "supported")
    || !cases.some(item => item.category === "unsupported")) {
    throw new Error("Post-training evaluation is not a passing reviewed result for the approved adapter and Ollama model");
  }
}

export function verifyPreparationEvidence(
  approval: ApprovedModel,
  receiptBytes: Buffer,
  evaluationBytes: Buffer,
  targetPublicKey: string,
): void {
  const sha = (bytes: Buffer | string) => crypto.createHash("sha256").update(bytes).digest("hex");
  if (sha(receiptBytes) !== approval.preparationReceiptSha256
    || sha(evaluationBytes) !== approval.evaluationMetadataSha256) {
    throw new Error("Approved preparation or evaluation file changed");
  }
  let receipt: Record<string, any>;
  let evaluation: Record<string, any>;
  try {
    receipt = JSON.parse(receiptBytes.toString("utf8"));
    evaluation = JSON.parse(evaluationBytes.toString("utf8"));
  } catch {
    throw new Error("Preparation or evaluation is not valid JSON");
  }
  if (receipt.schema !== "gp.sovereign-model-preparation.receipt.v1"
    || receipt.preparationId !== approval.preparationId
    || receipt.modelId !== approval.modelId
    || receipt.trainingMode !== "lora" || receipt.state !== "TRAINED"
    || receipt.integrity?.status !== "verified"
    || receipt.trainingCorpusSha256 !== approval.trainingCorpusSha256
    || receipt.corpusMetadataSha256 !== approval.corpusMetadataSha256
    || receipt.evaluationMetadataSha256 !== approval.evaluationMetadataSha256
    || receipt.adapterOutputSha256 !== approval.adapterOutputSha256
    || receipt.gates?.evaluation !== "passed" || receipt.gates?.corpusApproval !== "passed"
    || evaluation.passed !== true
    || !receipt.receiptSignature || receipt.receiptSignature.algorithm !== "Ed25519") {
    throw new Error("Preparation does not prove the approved trained model and evaluation");
  }
  const publicKey = crypto.createPublicKey(targetPublicKey);
  if (publicKey.asymmetricKeyType !== "ed25519") throw new Error("Preparation target key must be Ed25519");
  const fingerprint = `sha256:${sha(publicKey.export({ type: "spki", format: "der" }))}`;
  if (receipt.receiptSignature.keyFingerprint !== fingerprint) throw new Error("Preparation target key mismatch");
  const unsigned = { ...receipt, receiptSignature: null };
  const digestPreimage = { ...unsigned, receiptDigest: null };
  if (receipt.receiptDigest !== `sha256:${sha(canonicalJson(digestPreimage))}`) {
    throw new Error("Preparation receipt digest mismatch");
  }
  const signature = receipt.receiptSignature.signature;
  if (typeof signature !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(signature)
    || !crypto.verify(null, Buffer.from(canonicalJson(unsigned)), publicKey, Buffer.from(signature, "base64"))) {
    throw new Error("Preparation receipt signature is not trusted");
  }
}

function validDate(value: unknown): boolean {
  return typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)
    && Number.isFinite(Date.parse(value));
}