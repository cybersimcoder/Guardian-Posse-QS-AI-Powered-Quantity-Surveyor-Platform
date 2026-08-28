/**
 * Module-integrity smoke test — guardian-qs GovernanceFlowModal
 * Component may use Clerk hooks, fetch, or canvas — module-integrity only.
 */
import { describe, it, expect, vi } from "vitest";
import {
  evidenceDownloadFilename,
  fetchGovernanceEvidence,
  governanceEvidenceUrl,
  verifyGovernanceEvidence,
} from "../GovernanceFlowModal";

const STEPS = [
  ["input", "INPUT-CR", "local.input.hash"],
  ["pcm", "NFSC-CR", "local.codec.deflate"],
  ["vg-a", "VGA-CR", "local.verigate.structural"],
  ["vg-b", "VGB-CR", "local.verigate.semantic"],
  ["governer", "GGAV-CR", "local.govrnd.decision"],
  ["spiderclaw", "SC2VG-CR", "local.agent.action-review"],
  ["pi-mesh", "PCTHB-CR", "local.govrnd.dispatch-feedback"],
  ["evidence", "EVCC-CR", "local.evidence.projection"],
  ["compliance", "OICDB-CR", "local.compliance.posture"],
  ["legal", "SLNB-CR", "local.legal.references"],
  ["seal", "CRTA-CR", "local.audit.terminal-verification"],
] as const;

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
}

async function digest(value: unknown): Promise<string> {
  const result = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(value)));
  return Array.from(new Uint8Array(result), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function validEvidence() {
  const runId = "123e4567-e89b-42d3-a456-426614174000";
  const request = { subject: "review subject", operation: "review", input: { classification: "restricted" } };
  const receipts: Record<string, unknown>[] = [];
  let predecessor = await digest(`governance-proof:${runId}:genesis`);
  for (let index = 0; index < 10; index += 1) {
    const [stepId, receiptId, capability] = STEPS[index]!;
    const inputPayload = index === 0 ? request : { runId, predecessorHash: predecessor };
    const result = index === 7 ? { projection: "bound" } : { step: index };
    const outputPayload = { runId, receiptId, status: "passed", result, failureReason: null };
    const outputHash = await digest(outputPayload);
    receipts.push({
      step_index: index, step_id: stepId, receipt_id: receiptId, capability,
      status: "passed", input_hash: await digest(inputPayload), input_payload: inputPayload,
      output_hash: outputHash, output_payload: outputPayload, predecessor_hash: predecessor,
      audit_log_id: index + 1, result, failure_reason: null, replay: null,
    });
    predecessor = outputHash;
  }
  const candidateHash = await digest({
    runId,
    subject: request.subject,
    steps: receipts.map(receipt => [receipt.receipt_id, receipt.output_hash, receipt.status]),
  });
  const [stepId, receiptId, capability] = STEPS[10]!;
  const inputPayload = { runId, predecessorHash: predecessor };
  const result = { candidateHash, stream: `governance-proof:${runId}` };
  const outputPayload = { runId, receiptId, status: "passed", result, failureReason: null };
  receipts.push({
    step_index: 10, step_id: stepId, receipt_id: receiptId, capability,
    status: "passed", input_hash: await digest(inputPayload), input_payload: inputPayload,
    output_hash: await digest(outputPayload), output_payload: outputPayload, predecessor_hash: predecessor,
    audit_log_id: 11, result, failure_reason: null, replay: null,
  });
  const evidence: Record<string, unknown> = {
    contract: "GP-GOVERNANCE-EVIDENCE/v1", runId, status: "completed", request, receipts,
    evidenceProjection: receipts[7]!.result,
    relay: { state: "available", replayedAt: null, replayAuditId: null, lastReplayError: null },
    terminal: { candidateHash, verified: true, failureReason: null },
    timestamps: { startedAt: "2026-01-01T00:00:00.000Z", finishedAt: "2026-01-01T00:01:00.000Z" },
    trustBoundaries: {
      structuralOnly: true, provenanceAuthenticated: false, auditHmacVerifiedOffline: false,
      hardwareRooted: false, legalConclusion: false, complianceCertification: false,
    },
    verification: { status: "PASS", summary: "Server-provided status is not authoritative.", boundaries: [], failures: [] },
  };
  evidence.exportDigest = await digest(evidence);
  return evidence;
}

async function resignEvidence(evidence: Record<string, unknown>) {
  const unsigned = { ...evidence };
  delete unsigned.exportDigest;
  evidence.exportDigest = await digest(unsigned);
  return evidence;
}

describe("guardian-qs GovernanceFlowModal — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../GovernanceFlowModal");
    const component = Reflect.get(mod, "default");
    expect(component === undefined || typeof component === "function" || typeof component === "object").toBe(true);
  });

  it("builds the run-scoped export URL and download filename", () => {
    expect(governanceEvidenceUrl("run/42")).toMatch(/\/api\/gpcr\/governance-runs\/run%2F42\/export$/);
    expect(evidenceDownloadFilename("run-42")).toBe("governance-evidence-run-42.json");
  });

  it("requests evidence with credentials and API headers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ verification: { passed: true } }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await fetchGovernanceEvidence("run-42");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/gpcr\/governance-runs\/run-42\/export$/),
      expect.objectContaining({ credentials: "include", headers: expect.objectContaining({ "Content-Type": "application/json" }) }),
    );
  });

  it("reports browser-recomputed PASS with explicit trust boundaries", async () => {
    const evidence = await validEvidence();
    const report = await verifyGovernanceEvidence(evidence, String(evidence.runId));
    expect(report.passed).toBe(true);
    expect(report.boundaries).toContain("structural consistency only");
    expect(report.boundaries).toContain("audit HMAC not verified offline");
  });

  it("does not let a server-provided PASS conceal a tampered export", async () => {
    const evidence = await validEvidence();
    evidence.request = { subject: "tampered", operation: "review", input: {} };
    const report = await verifyGovernanceEvidence(evidence, String(evidence.runId));
    expect((evidence.verification as { status: string }).status).toBe("PASS");
    expect(report.passed).toBe(false);
    expect(report.failures).toContain("The request does not bind to INPUT-CR.");
    expect(report.failures).toContain("Export digest does not match the canonical export.");
  });

  it("rejects an invalid UUID despite a fresh export digest and embedded PASS", async () => {
    const evidence = await validEvidence();
    evidence.runId = "not-a-uuid";
    await resignEvidence(evidence);
    const report = await verifyGovernanceEvidence(evidence, "not-a-uuid");
    expect(report.passed).toBe(false);
    expect(report.failures).toContain("Run identifier is not a valid UUID v1-v5.");
  });

  it("rejects a bogus receipt status despite a fresh export digest and embedded PASS", async () => {
    const evidence = await validEvidence();
    (evidence.receipts as Record<string, unknown>[])[2]!.status = "approved";
    await resignEvidence(evidence);
    const report = await verifyGovernanceEvidence(evidence, String(evidence.runId));
    expect(report.passed).toBe(false);
    expect(report.failures).toContain("Receipt 3 has an invalid status.");
  });

  it("rejects omitted and zero audit IDs despite fresh export digests", async () => {
    const omitted = await validEvidence();
    delete (omitted.receipts as Record<string, unknown>[])[4]!.audit_log_id;
    await resignEvidence(omitted);
    expect((await verifyGovernanceEvidence(omitted, String(omitted.runId))).failures)
      .toContain("Receipt 5 audit ID is invalid.");

    const zero = await validEvidence();
    (zero.receipts as Record<string, unknown>[])[10]!.audit_log_id = 0;
    await resignEvidence(zero);
    expect((await verifyGovernanceEvidence(zero, String(zero.runId))).failures)
      .toContain("Receipt 11 audit ID is invalid.");
  });

  it("rejects malformed receipt hash syntax despite a fresh export digest", async () => {
    const evidence = await validEvidence();
    (evidence.receipts as Record<string, unknown>[])[1]!.input_hash = "ABC123";
    await resignEvidence(evidence);
    const report = await verifyGovernanceEvidence(evidence, String(evidence.runId));
    expect(report.passed).toBe(false);
    expect(report.failures).toContain("Receipt 2 input hash syntax is invalid.");
  });

  it("rejects forged terminal fields despite a fresh export digest and embedded PASS", async () => {
    const evidence = await validEvidence();
    evidence.terminal = { candidateHash: "0".repeat(64), verified: "true", failureReason: 42 };
    await resignEvidence(evidence);
    const report = await verifyGovernanceEvidence(evidence, String(evidence.runId));
    expect(report.passed).toBe(false);
    expect(report.failures).toContain("Terminal verified flag must be boolean.");
    expect(report.failures).toContain("Terminal failure reason is invalid.");
    expect(report.failures).toContain("Terminal candidate or seal binding does not match the receipt chain.");
  });

  it("surfaces a failed export response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Run access denied" }), { status: 403 }),
    ));
    await expect(fetchGovernanceEvidence("run-42")).rejects.toThrow("Run access denied");
  });
});
