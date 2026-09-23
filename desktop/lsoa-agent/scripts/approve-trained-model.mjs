#!/usr/bin/env node
// Operator-side signing tool. This does not train, evaluate, import, or publish a model.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { canonicalJson, verifyModelApproval, verifyPostTrainingEvaluation, verifyPreparationEvidence } = require("../dist/model-approval.js");
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");

function options(argv) {
  const result = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i]?.startsWith("--") || !argv[i + 1] || argv[i + 1].startsWith("--")) {
      throw new Error("Every option needs a value; see LSOA_GOVERNANCE_CORPUS.md");
    }
    const key = argv[i].slice(2);
    if (result[key]) throw new Error(`Duplicate option: ${key}`);
    result[key] = argv[i + 1];
  }
  const keys = [
    "receipt", "evaluation", "posttraining-evaluation", "target-public-key", "operator-private-key",
    "model-name", "ollama-digest", "reviewed-by", "rollback-report",
    "expires-at", "output",
  ];
  if (Object.keys(result).sort().join("|") !== keys.sort().join("|")) {
    throw new Error(`Required options: ${keys.map(key => `--${key}`).join(" ")}`);
  }
  return result;
}

try {
  const args = options(process.argv.slice(2));
  const receiptBytes = fs.readFileSync(args.receipt);
  const evaluationBytes = fs.readFileSync(args.evaluation);
  const postTrainingBytes = fs.readFileSync(args["posttraining-evaluation"]);
  const receipt = JSON.parse(receiptBytes.toString("utf8"));
  const rollbackReport = JSON.parse(fs.readFileSync(args["rollback-report"], "utf8"));
  if (rollbackReport.tested !== true || rollbackReport.passed !== true
    || rollbackReport.preparationId !== receipt.preparationId) {
    throw new Error("A passing rollback report bound to this preparation is required");
  }
  const now = new Date().toISOString();
  const payload = {
    schema: "lsoa-approved-model-v2",
    approvalId: `app_${crypto.randomUUID().replaceAll("-", "")}`,
    preparationId: receipt.preparationId,
    modelId: receipt.modelId,
    modelName: args["model-name"],
    ollamaDigest: args["ollama-digest"],
    adapterOutputSha256: receipt.adapterOutputSha256,
    trainingCorpusSha256: receipt.trainingCorpusSha256,
    corpusMetadataSha256: receipt.corpusMetadataSha256,
    evaluationMetadataSha256: sha(evaluationBytes),
    postTrainingEvaluationSha256: sha(postTrainingBytes),
    preparationReceiptSha256: sha(receiptBytes),
    evaluation: { passed: true, reviewedBy: args["reviewed-by"], reviewedAt: now },
    rollbackTested: true,
    approvedAt: now,
    expiresAt: args["expires-at"],
  };
  const operatorKey = crypto.createPrivateKey(fs.readFileSync(args["operator-private-key"], "utf8"));
  if (operatorKey.asymmetricKeyType !== "ed25519") throw new Error("Operator key must be Ed25519");
  // Verify target-signed execution and the exact evaluation file before signing the handoff.
  verifyPreparationEvidence(
    payload, receiptBytes, evaluationBytes, fs.readFileSync(args["target-public-key"], "utf8"),
  );
  verifyPostTrainingEvaluation(payload, postTrainingBytes);
  const manifest = {
    ...payload,
    signature: crypto.sign(null, Buffer.from(canonicalJson(payload)), operatorKey).toString("base64"),
  };
  verifyModelApproval(manifest, crypto.createPublicKey(operatorKey).export({ type: "spki", format: "pem" }));
  const output = path.resolve(args.output);
  // Never overwrite a previously signed decision.
  fs.writeFileSync(output, JSON.stringify(manifest, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  process.stdout.write(`Signed approval written to ${output}; activation still requires explicit local configuration.\n`);
} catch (error) {
  process.stderr.write(`Approval refused: ${error instanceof Error ? error.message : "unknown error"}\n`);
  process.exitCode = 1;
}