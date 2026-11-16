import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const artifactRoot = fileURLToPath(new URL("../../", import.meta.url));

function verify(fixture: string) {
  return spawnSync(
    process.execPath,
    ["./scripts/verify-guardian-governor-offline.mjs", `./fixtures/${fixture}`],
    { cwd: artifactRoot, encoding: "utf8" },
  );
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value)!;
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value as Record<string, unknown>).sort().map((key) =>
    `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`,
  ).join(",")}}`;
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function executedExport() {
  const projectId = 417;
  const proposalId = "executed-fixture";
  const payload = { z: null, a: [1, true] };
  const payloadHash = hash(canonical(payload));
  const result = { adapter: "echo.record", recorded: { retained: true } };
  const receipt: Record<string, any> = {
    id: 901,
    projectId,
    sequence: 1,
    eventType: "execution",
    outcome: "executed",
    proposalId,
    agentId: "agent-fixture",
    toolId: "echo.record",
    action: "record",
    payloadHash,
    policyVersion: 1,
    policyDigest: "fixture-policy",
    actor: "owner@example.test",
    detail: { result },
    predecessorHash: "0".repeat(64),
  };
  const preimage = {
    projectId: receipt.projectId,
    sequence: receipt.sequence,
    eventType: receipt.eventType,
    outcome: receipt.outcome,
    proposalId: receipt.proposalId,
    agentId: receipt.agentId,
    toolId: receipt.toolId,
    action: receipt.action,
    payloadHash: receipt.payloadHash,
    policyVersion: receipt.policyVersion,
    policyDigest: receipt.policyDigest,
    actor: receipt.actor,
    detail: receipt.detail,
    predecessorHash: receipt.predecessorHash,
  };
  receipt.receiptHash = hash(canonical(preimage));
  const proposal = {
    id: 1,
    projectId,
    proposalId,
    agentId: "agent-fixture",
    toolId: "echo.record",
    action: "record",
    payload,
    payloadHash,
    policyVersion: 1,
    policyDigest: "fixture-policy",
    state: "executed",
    resultJson: result,
    executionReceiptId: receipt.id,
    executionReceiptHash: receipt.receiptHash,
  };
  return {
    exportFormat: "guardian-governor-v1",
    projectId,
    agents: [],
    tools: [],
    policies: [],
    proposals: [proposal],
    approvals: [],
    receipts: [receipt],
    chainHead: receipt.receiptHash,
  };
}

function verifyDocument(document: unknown) {
  const directory = mkdtempSync(join(tmpdir(), "guardian-governor-cli-test-"));
  const file = join(directory, "evidence.json");
  try {
    writeFileSync(file, JSON.stringify(document));
    return spawnSync(process.execPath, [resolveVerifier, file], { encoding: "utf8" });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function rehashFirstReceipt(document: ReturnType<typeof executedExport>) {
  const receipt = document.receipts[0] as Record<string, any>;
  const preimage = {
    projectId: receipt.projectId,
    sequence: receipt.sequence,
    eventType: receipt.eventType,
    outcome: receipt.outcome,
    proposalId: receipt.proposalId ?? null,
    agentId: receipt.agentId ?? null,
    toolId: receipt.toolId ?? null,
    action: receipt.action ?? null,
    payloadHash: receipt.payloadHash ?? null,
    policyVersion: receipt.policyVersion ?? null,
    policyDigest: receipt.policyDigest ?? null,
    actor: receipt.actor,
    detail: receipt.detail,
    predecessorHash: receipt.predecessorHash,
  };
  receipt.receiptHash = hash(canonical(preimage));
  document.chainHead = receipt.receiptHash;
  document.proposals[0].executionReceiptHash = receipt.receiptHash;
}

const resolveVerifier = fileURLToPath(new URL("../../scripts/verify-guardian-governor-offline.mjs", import.meta.url));

describe("Guardian Governor offline verifier CLI", () => {
  function terminalExport(state: "failed" | "unknown") {
    const document = executedExport();
    document.proposals[0].state = state;
    document.receipts[0].outcome = state;
    document.receipts[0].eventType = state === "unknown" ? "execution.recovery" : "execution";
    document.receipts[0].detail = state === "unknown"
      ? { reasonCode: "stale_execution_unresolved", automaticRetry: false,
        leaseId: "synthetic-lease", executingAt: "2026-10-04T00:00:00.000Z" }
      : { reasonCode: "adapter_failed" };
    Object.assign(document.proposals[0], { leaseId: "synthetic-lease", executingAt: "2026-10-04T00:00:00.000Z" });
    rehashFirstReceipt(document);
    return document;
  }

  it.each(["failed", "unknown"] as const)("requires exact terminal linkage for %s proposals", state => {
    const document = terminalExport(state);
    expect(verifyDocument(document).status).toBe(0);
    document.proposals[0].executionReceiptId = 9999;
    expect(verifyDocument(document).status).toBe(1);
  });

  it.each(["failed", "unknown"] as const)("rejects a %s proposal without any terminal evidence", state => {
    const document = terminalExport(state);
    document.receipts = [];
    document.chainHead = "0".repeat(64);
    expect(verifyDocument(document).status).toBe(1);
  });

  it("rejects unknown recovery with changed lease, execution timestamp or retry claims", () => {
    for (const patch of [{ leaseId: "other" }, { executingAt: "2026-10-05T00:00:00.000Z" }, { automaticRetry: true }]) {
      const document = terminalExport("unknown");
      Object.assign(document.receipts[0].detail, patch);
      rehashFirstReceipt(document);
      expect(verifyDocument(document).status).toBe(1);
    }
  });

  it.each(["failed", "unknown"] as const)("rejects a mismatched %s outcome or recovery event even after rehashing", state => {
    const document = terminalExport(state);
    document.receipts[0].outcome = "executed";
    rehashFirstReceipt(document);
    expect(verifyDocument(document).status).toBe(1);
    document.receipts[0].outcome = state;
    document.receipts[0].eventType = "approval.create";
    rehashFirstReceipt(document);
    expect(verifyDocument(document).status).toBe(1);
  });

  it("accepts the fixed valid receipt chain", () => {
    expect(verify("guardian-governor-valid-v1.json").status).toBe(0);
  });

  it("rejects a tampered receipt chain", () => {
    expect(verify("guardian-governor-tampered-v1.json").status).toBe(1);
  });

  it("accepts an executed proposal whose retained JSON result matches its hashed execution receipt", () => {
    expect(verifyDocument(executedExport()).status).toBe(0);
  });

  it("rejects a changed retained result even when the receipt chain itself is unchanged", () => {
    const document = executedExport();
    document.proposals[0].resultJson = { adapter: "echo.record", recorded: { retained: false } };
    expect(verifyDocument(document).status).toBe(1);
  });

  it("rejects removal of the retained result property from an executed proposal", () => {
    const document = executedExport();
    delete (document.proposals[0] as Record<string, any>).resultJson;
    expect(verifyDocument(document).status).toBe(1);
  });

  it("rejects removal of the result from an execution receipt even with a recomputed chain", () => {
    const document = executedExport();
    delete (document.receipts[0].detail as Record<string, any>).result;
    rehashFirstReceipt(document);
    expect(verifyDocument(document).status).toBe(1);
  });

  it("rejects an execution receipt with a different action despite a valid recomputed chain", () => {
    const document = executedExport();
    document.receipts[0].action = "different-action";
    rehashFirstReceipt(document);
    expect(verifyDocument(document).status).toBe(1);
  });

  it("rejects a reference to a receipt ID from a different project's ledger", () => {
    const document = executedExport();
    document.proposals[0].executionReceiptId = 2207;
    document.proposals[0].executionReceiptHash = "f".repeat(64);
    expect(verifyDocument(document).status).toBe(1);
  });
});