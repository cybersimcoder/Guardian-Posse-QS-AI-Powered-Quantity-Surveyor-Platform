import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { canonicalize } from "@workspace/verigate-contract";
import { governorTestPreflight, assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";

// Normal qualification uses a deterministic provider fixture. One explicitly
// selected live run can exercise the same path with approved synthetic text.
vi.mock("@workspace/integrations-openai-ai-server", async importOriginal => {
  if (process.env.GOVERNED_CLOUD_LIVE_QUALIFICATION === "1") return importOriginal();
  return { openai: { chat: { completions: { create: () => ({
    withResponse: async () => ({
      data: { id: "chatcmpl-disposable-fixture", model: "gpt-5-mini", created: 1700000000,
        choices: [{ message: { content: "Synthetic cloud governance qualification ready." }, finish_reason: "stop" }],
        usage: { prompt_tokens: 20, completion_tokens: 10, total_tokens: 30 } },
      response: { status: 200 }, request_id: "req-disposable-fixture",
    }),
  }) } } } };
});
let pool: (typeof import("@workspace/db"))["pool"];
beforeAll(async () => {
  // Check private socket, process and actual data directory BEFORE importing
  // any application database module. Never run this on a customer database.
  await governorTestPreflight();
  ({ pool } = await import("@workspace/db"));
  await assertGovernorTestDatabase(pool);
});
afterAll(async () => { await pool?.end(); });

describe("disposable PostgreSQL cloud inference receipts", () => {
  it("round-trips actual execution metadata through keyed governance and rejects tampering", async () => {
    const { runGovernedHostedInference } = await import("./governedHostedInference.js");
    const { verifyInferenceRecord } = await import("../lib/inferenceAudit.js");
    const { hashGovernanceValue } = await import("../lib/governance-action.js");
    const actor = `legacy:synthetic-cloud-qualification:${randomUUID()}`;
    const result = await runGovernedHostedInference({
      actor, policyRoute: "sc-jacob/cloud-consult", executionRoute: "sc-jacob/cloud/jacob", workflow: "jacob",
      request: { model: "gpt-5-mini", max_completion_tokens: 8192, stream: false, store: false,
        messages: [{ role: "user", content: "Approved non-CUI synthetic qualification. No customer data. Reply exactly: Synthetic cloud governance qualification ready." }] },
      decode: text => text,
    });
    expect(result.text).toContain("Synthetic cloud governance qualification ready");
    expect(result.evidence).toMatchObject({ status: "RECORDED", governance: "LINKED" });
    const { rows: [row] } = await pool.query("SELECT * FROM sc_inference_audit WHERE id=$1 AND user_label=$2",
      [result.evidence.id, actor]);
    expect(row).toBeDefined();
    expect(row.receipt.execution).toEqual(result.trace);
    expect(typeof row.receipt.execution.startedAt).toBe("string");
    expect(row.receipt.authorizationRequestId).toMatch(/:authorization$/);
    expect(JSON.stringify(row.receipt)).not.toContain("No customer data");
    expect(await verifyInferenceRecord(row)).toMatchObject({ bindingValid: true, governance: "AUTHENTICATED" });
    const tampered = { ...row, receipt: structuredClone(row.receipt) };
    tampered.receipt.execution.parametersJson = '{"request":{"store":true}}';
    expect((await verifyInferenceRecord(tampered)).bindingValid).toBe(false);
    // An attacker can recompute an unkeyed checksum, but cannot rebind the
    // independently authenticated governance receipt to their new bytes.
    tampered.receipt_hash = hashGovernanceValue(canonicalize(tampered.receipt));
    expect(await verifyInferenceRecord(tampered)).toMatchObject({ bindingValid: true, governance: "UNVERIFIED" });
    console.info(JSON.stringify({ qualification: "cloud-inference-jsonb-keyed-readback",
      liveProvider: process.env.GOVERNED_CLOUD_LIVE_QUALIFICATION === "1",
      model: result.model, retained: true, keyedReadback: true, tamperingRejected: true }));
  }, 120_000);
});
