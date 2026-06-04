import { describe, it, expect } from "vitest";
import {
  digestReceipt,
  type UnsignedReceipt,
  type UplinkMessage,
} from "@workspace/verigate-contract";
import { verifyPayload, makeTrack, type ScenarioKind } from "@workspace/verigate-edge";
import { deepCheck } from "./verigateCore.js";

/** Build a well-formed uplink (receipt + payload) for a synthetic scenario. */
function uplink(kind: ScenarioKind): UplinkMessage {
  const payload = makeTrack(kind);
  const receipt = verifyPayload(payload).receipt;
  return { receipt, reason: "flagged", payload };
}

describe("verigate-core — CRTA codeword-auditor agent", () => {
  it("includes a codeword-auditor in the consensus", () => {
    const result = deepCheck(uplink("clean"));
    const agent = result.agents.find((a) => a.agentId === "codeword-auditor");
    expect(agent).toBeDefined();
  });

  it("passes the codeword-auditor and re-derives verified for a clean track", () => {
    const result = deepCheck(uplink("clean"));
    const agent = result.agents.find((a) => a.agentId === "codeword-auditor");
    expect(agent?.passed).toBe(true);
    expect(result.reconciledVerdict).toBe("verified");
    expect(result.stable).toBe(true);
  });

  it("rejects a forged codeword and fails the codeword-auditor", () => {
    const result = deepCheck(uplink("forged"));
    const agent = result.agents.find((a) => a.agentId === "codeword-auditor");
    expect(agent?.passed).toBe(false);
    expect(result.reconciledVerdict).toBe("rejected");
    expect(result.calibratedConfidence).toBeLessThanOrEqual(20);
    expect(result.stable).toBe(true);
  });

  it("a forged receipt cannot launder a forged codeword (truth is re-derived)", () => {
    const payload = makeTrack("forged");
    const real = verifyPayload(payload).receipt;
    // Attacker flips the receipt to "verified" with all checks faked, then
    // re-digests so the non-keyed digest is internally consistent.
    const body: UnsignedReceipt = {
      ...real,
      verdict: "verified",
      confidence: 99,
      checksRun: [{ checkId: "codeword.roundtrip", passed: true, severity: "info" }],
    };
    const forgedReceipt = { ...body, digest: digestReceipt(body) };
    const result = deepCheck({ receipt: forgedReceipt, reason: "sampled", payload });
    // The core re-derives from the payload and rejects regardless of the receipt.
    expect(result.reconciledVerdict).toBe("rejected");
  });
});
