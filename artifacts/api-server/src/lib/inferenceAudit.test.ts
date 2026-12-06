import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ query: vi.fn(), append: vi.fn(), authenticated: vi.fn() }));
vi.mock("@workspace/db", () => ({ pool: { query: state.query } }));
vi.mock("../services/auditWarningCustody.js", () => ({ retainCollectorWarning: vi.fn().mockResolvedValue(true) }));
vi.mock("./spiderclawSchema.js", () => ({ ensureSpiderclawSchema: vi.fn().mockResolvedValue(undefined) }));
vi.mock("./governance-action.js", async importOriginal => {
  const actual = await importOriginal<typeof import("./governance-action.js")>();
  return { ...actual, appendGovernanceAction: state.append,
    findAuthenticatedGovernanceActionByRequestId: state.authenticated };
});
import { logInference, verifyInferenceRecord } from "./inferenceAudit.js";
import { hashGovernanceValue } from "./governance-action.js";
import { canonicalize } from "@workspace/verigate-contract";

const opts = {
  userLabel: "synthetic-operator", model: "local-test", route: "sc-rag/query",
  prompt: "synthetic input", response: "synthetic output", durationMs: 18,
  tokenCount: 7, sourceKind: "model" as const,
};
it("records tool denials as tool governance evidence, not successful model inferences", async () => {
  await logInference({ ...opts, sourceKind: "tool", outcome: "denied" });
  expect(state.append).toHaveBeenCalledWith(expect.objectContaining({
    agent: "SpiderClaw tool", actionType: "TOOL_EXECUTION_EVIDENCE", outcome: "denied",
  }));
});
function storedRow() {
  const call = state.query.mock.calls.find(([sql]) => sql.startsWith("INSERT"));
  if (!call) throw Error("test insert missing");
  const p = call[1];
  return { id: 37, user_label: p[0], model: p[1], route: p[2], prompt_hash: p[3],
    response_hash: p[4], duration_ms: p[5], token_count: p[6], event_id: p[7],
    receipt: JSON.parse(p[8]), receipt_hash: p[9], source_kind: p[10], created_at: new Date(p[11]) };
}
beforeEach(() => {
  vi.clearAllMocks();
  state.query.mockReset().mockResolvedValue({ rows: [{ id: 37 }], rowCount: 1 });
  state.append.mockReset().mockResolvedValue({ rowId: 91 });
  state.authenticated.mockReset().mockResolvedValue(null);
});

describe("actual inference observations", () => {
  it("retains full hashes, not raw content; links observation-only governance without claiming admission", async () => {
    const result = await logInference(opts);
    expect(result).toMatchObject({ status: "RECORDED", id: 37, governance: "LINKED", receiverAdmission: "NOT_VERIFIED" });
    const row = storedRow();
    expect(row.prompt_hash).toBe(createHash("sha256").update(opts.prompt).digest("hex"));
    expect(row.response_hash).toHaveLength(64);
    expect(JSON.stringify(state.query.mock.calls)).not.toContain(opts.prompt);
    expect(JSON.stringify(state.query.mock.calls)).not.toContain(opts.response);
    expect(state.append).toHaveBeenCalledWith(expect.objectContaining({
      decision: "pending", phase: "evidence", actor: opts.userLabel,
      context: expect.objectContaining({ observationOnly: true, receiverAdmission: "NOT_VERIFIED" }),
      payloadHashes: { inferenceReceipt: row.receipt_hash },
    }));
  });

  it("returns unavailable, not false success, when storage fails", async () => {
    const silent = vi.spyOn(console, "error").mockImplementation(() => undefined);
    state.query.mockRejectedValueOnce(Error("synthetic database unavailable"));
    expect(await logInference(opts)).toMatchObject({ status: "UNAVAILABLE", governance: "NOT_ATTEMPTED" });
    expect(state.append).not.toHaveBeenCalled();
    silent.mockRestore();
  });

  it("preserves the observation when governance is unavailable", async () => {
    state.append.mockRejectedValueOnce(Error("signer unavailable"));
    expect(await logInference(opts)).toMatchObject({ status: "RECORDED", governance: "UNAVAILABLE", receiverAdmission: "NOT_VERIFIED" });
  });

  it("keeps deterministic output and failed model attempts explicitly classified", async () => {
    await logInference({ ...opts, sourceKind: "deterministic" });
    expect(storedRow().receipt.sourceKind).toBe("deterministic");
    await logInference({ ...opts, outcome: "failed" });
    expect(state.append.mock.calls.at(-1)?.[0].outcome).toBe("failed");
  });
});

describe("retained inference verification", () => {
  it("verifies an authenticated fine-grained operation binding without rewriting historical records", async () => {
    await logInference({ ...opts, route: "sc-jacob/cloud/cmmc", authorizationRequestId: "fixture:authorization" });
    const row = storedRow();
    const observed = { envelope: { agent: "SpiderClaw inference", actor: row.user_label, target: row.route,
      phase: "evidence", actionType: "INFERENCE_EVIDENCE", context: { inferenceId: row.id },
      payloadHashes: { inferenceReceipt: row.receipt_hash }, receiptIds: [row.event_id] } };
    const grant = { envelope: { agent: "SpiderClaw inference", actor: row.user_label, target: "sc-jacob/cloud-consult",
      phase: "authorization", decision: "allowed", payloadHashes: { inputHash: row.prompt_hash },
      context: { policy: "spiderclaw.bounded-inference.v1", executionRoute: row.route } } };
    state.authenticated.mockImplementation(async id => id === row.event_id ? observed : grant);
    expect((await verifyInferenceRecord(row)).governance).toBe("AUTHENTICATED");
    grant.envelope.context.executionRoute = "sc-jacob/cloud/jacob";
    expect((await verifyInferenceRecord(row)).governance).toBe("UNVERIFIED");
  });
  it("binds detailed execution metadata and exact UTC strings into the retained receipt", async () => {
    const execution = {
      schema: "gp.inference.execution.v1" as const, runId: "00000000-0000-4000-8000-000000000001",
      attempt: 1, workflow: "cmmc", provider: "replit-openai" as const,
      requestedModel: opts.model, resolvedModel: opts.model, providerResponseId: null, providerRequestId: null,
      startedAt: "2026-12-06T12:00:00.000Z", completedAt: "2026-12-06T12:00:00.018Z",
      durationMs: opts.durationMs, providerInvoked: true, finishReason: "stop",
      inputBytes: Buffer.byteLength(opts.prompt), outputBytes: Buffer.byteLength(opts.response),
      inputHash: createHash("sha256").update(opts.prompt).digest("hex"),
      outputHash: createHash("sha256").update(opts.response).digest("hex"),
      inputTokens: 3, outputTokens: 4, totalTokens: opts.tokenCount, reasoningTokens: null, cachedTokens: null,
      parametersJson: '{"max_completion_tokens":8192,"store":false}', contextHash: null,
      approvedNonCui: true, errorCategory: null, httpStatus: 200,
    };
    expect(await logInference({ ...opts, execution })).toMatchObject({ status: "RECORDED" });
    const row = storedRow();
    row.receipt = JSON.parse(JSON.stringify(row.receipt));
    expect(row.receipt.execution.startedAt).toBe(execution.startedAt);
    expect((await verifyInferenceRecord(row)).bindingValid).toBe(true);
    row.receipt.execution.totalTokens = 999;
    expect((await verifyInferenceRecord(row)).bindingValid).toBe(false);
    state.query.mockClear();
    expect(await logInference({ ...opts, execution: { ...execution, inputHash: "wrong" } }))
      .toMatchObject({ status: "UNAVAILABLE" });
    expect(state.query).not.toHaveBeenCalled();
  });
  it("never upgrades an unsigned matching checksum into authenticated governance", async () => {
    await logInference(opts);
    expect(await verifyInferenceRecord(storedRow())).toMatchObject({
      bindingValid: true, governance: "UNVERIFIED", receiverAdmission: "NOT_VERIFIED",
    });
  });

  it("checks authenticated governance against the exact actor, event and receipt hash", async () => {
    await logInference(opts);
    const row = storedRow();
    const envelope = { agent: "SpiderClaw inference", actor: row.user_label, target: row.route,
      phase: "evidence", actionType: "INFERENCE_EVIDENCE", context: { inferenceId: row.id },
      payloadHashes: { inferenceReceipt: row.receipt_hash }, receiptIds: [row.event_id] };
    state.authenticated.mockResolvedValue({ envelope });
    expect((await verifyInferenceRecord(row)).governance).toBe("AUTHENTICATED");
    state.authenticated.mockResolvedValue({ envelope: { ...envelope, actor: "other-operator" } });
    expect((await verifyInferenceRecord(row)).governance).toBe("UNVERIFIED");
  });

  it.each(["model", "route", "source_kind", "prompt_hash", "response_hash", "duration_ms", "token_count", "created_at"])(
    "detects changes to retained %s", async field => {
      await logInference(opts);
      const row = storedRow();
      const changed = { ...row, [field]: typeof row[field as keyof typeof row] === "number" ? 999 : "changed" };
      expect((await verifyInferenceRecord(changed)).bindingValid).toBe(false);
    });

  it("does not authenticate a database attacker who recomputes an unkeyed checksum", async () => {
    await logInference(opts);
    const row = storedRow(), signedHash = row.receipt_hash;
    row.receipt.recordedAt = new Date(0).toISOString();
    row.created_at = new Date(0);
    row.receipt_hash = hashGovernanceValue(canonicalize(row.receipt));
    state.authenticated.mockResolvedValue({ envelope: {
      agent: "SpiderClaw inference", actor: row.user_label, target: row.route,
      payloadHashes: { inferenceReceipt: signedHash }, receiptIds: [row.event_id],
    } });
    expect(await verifyInferenceRecord(row)).toMatchObject({ bindingValid: true, governance: "UNVERIFIED" });
  });

  it("survives JSONB property-order changes without rewriting receipt bytes", async () => {
    await logInference(opts);
    const row = storedRow(), digest = row.receipt_hash;
    row.receipt = Object.fromEntries(Object.entries(row.receipt).reverse());
    expect((await verifyInferenceRecord(row)).bindingValid).toBe(true);
    expect(row.receipt_hash).toBe(digest);
  });

  it("requires the authenticated authorization to bind the same actor, operation and input", async () => {
    await logInference({ ...opts, authorizationRequestId: "fixture:authorization" });
    const row = storedRow();
    const observed = { envelope: { agent: "SpiderClaw inference", actor: row.user_label, target: row.route,
      phase: "evidence", actionType: "INFERENCE_EVIDENCE", context: { inferenceId: row.id },
      payloadHashes: { inferenceReceipt: row.receipt_hash }, receiptIds: [row.event_id] } };
    const grant = { envelope: { agent: "SpiderClaw inference", actor: row.user_label, target: row.route,
      phase: "authorization", decision: "allowed", payloadHashes: { inputHash: row.prompt_hash },
      context: { policy: "spiderclaw.bounded-inference.v1" } } };
    state.authenticated.mockImplementation(async id => id === "fixture:authorization" ? grant : observed);
    expect((await verifyInferenceRecord(row)).governance).toBe("AUTHENTICATED");
    grant.envelope.actor = "another-operator";
    expect((await verifyInferenceRecord(row)).governance).toBe("UNVERIFIED");
  });

  it("preserves legacy observations without inventing new proofs for them", async () => {
    expect(await verifyInferenceRecord({ id: 1, receipt: null })).toMatchObject({
      bindingValid: false, governance: "UNVERIFIED", receiverAdmission: "NOT_VERIFIED",
    });
    expect(state.authenticated).not.toHaveBeenCalled();
  });
});
