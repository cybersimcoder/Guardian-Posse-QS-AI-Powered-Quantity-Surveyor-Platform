import { createHash } from "node:crypto";

export const SHA256_HEX = /^[a-f0-9]{64}$/;

export type UsageEvidence = {
  evidenceId: string;
  submittedBy: string;
  toolId: string;
  runHash: string;
  inputHash: string;
  outputHash: string | null;
  contextHash: string | null;
  occurredAt: string | null;
  evidenceHash: string;
};

function canonical(value: Record<string, unknown>): string {
  return JSON.stringify(
    Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))),
  );
}

export function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** Hashes only: this deliberately has no fields for prompts, outputs, or tool payloads. */
export function evidenceHash(input: Omit<UsageEvidence, "evidenceId" | "evidenceHash">): string {
  return sha256(canonical({
    submittedBy: input.submittedBy,
    toolId: input.toolId,
    runHash: input.runHash,
    inputHash: input.inputHash,
    outputHash: input.outputHash,
    contextHash: input.contextHash,
    occurredAt: input.occurredAt,
  }));
}

export function candidateIdFor(evidenceHashValue: string): string {
  return `gtc_${evidenceHashValue.slice(0, 32)}`;
}

export function datasetManifest(candidateId: string, evidence: UsageEvidence, version = 1) {
  const manifest = {
    schema: "governed-training.dataset-manifest.v1",
    version,
    candidateId,
    status: "approved-for-training",
    custody: "hash-only",
    evidence: {
      evidenceHash: evidence.evidenceHash,
      runHash: evidence.runHash,
      inputHash: evidence.inputHash,
      outputHash: evidence.outputHash,
      contextHash: evidence.contextHash,
      toolId: evidence.toolId,
    },
    statement: "This manifest approves a candidate for a later training step. It does not train, modify, or certify any model.",
  };
  return { manifest, manifestSha256: sha256(canonical(manifest)) };
}

export function approvalReceipt(input: {
  receiptId: string;
  candidateId: string;
  manifestId: string;
  manifestSha256: string;
  approvedBy: string;
  approvedAt: string;
}) {
  const receipt = {
    schema: "governed-training.approval-receipt.v1",
    ...input,
    status: "approved-for-training",
    statement: "Approval is not training and has not altered a model. Training Configuration Receipt certification is a separate later step.",
  };
  return { receipt, receiptSha256: sha256(canonical(receipt)) };
}