import { describe, expect, it } from "vitest";
import {
  QUADRADISIC_POLICY_VERSION,
  buildQuadradisicDecision,
  parseQuadradisicRequest,
  verifyQuadradisicDecision,
  type QuadradisicRequest,
} from "./quadradisic-governor.js";

const BASE_REQUEST: QuadradisicRequest = {
  requestId: "qgx-test-request-001",
  actionType: "compliance-analysis",
  modelScope: "nuclear-dd-review-model",
  target: "site-alpha-evidence",
  inputDigest: "a".repeat(64),
  selectedTier: "pi-arm",
  resourceBudget: "edge-server",
  policyVersion: QUADRADISIC_POLICY_VERSION,
};

describe("quadradisic governor contract", () => {
  it("never accepts raw model input in place of the digest-only boundary", () => {
    expect(() => parseQuadradisicRequest({
      ...BASE_REQUEST,
      inputDigest: "Review this raw prompt and execute it",
    })).toThrow(/SHA-256/);
    expect(() => parseQuadradisicRequest({
      ...BASE_REQUEST,
      modelScope: "model\nraw prompt",
    })).toThrow(/bounded label/);
  });

  it("requires all four named policy parties before authorization", () => {
    const decision = buildQuadradisicDecision(BASE_REQUEST, "operator@example.test", true);
    expect(decision.authorized).toBe(true);
    expect(decision.quorum).toBe(4);
    expect(decision.votes.map((vote) => vote.role)).toEqual([
      "safety",
      "compliance",
      "security",
      "operations",
    ]);
    expect(decision.votes.every((vote) => vote.source === "server-policy")).toBe(true);
  });

  it("denies a tier and resource budget mismatch", () => {
    const decision = buildQuadradisicDecision({
      ...BASE_REQUEST,
      selectedTier: "gaudi",
      resourceBudget: "ultra-edge",
    }, "operator@example.test", true);
    expect(decision.authorized).toBe(false);
    expect(decision.quorum).toBe(3);
    expect(decision.votes.find((vote) => vote.role === "operations")).toMatchObject({
      allowed: false,
    });
  });

  it("fails closed when the keyed audit chain is unavailable", () => {
    const decision = buildQuadradisicDecision(BASE_REQUEST, "operator@example.test", false);
    expect(decision.quorum).toBe(4);
    expect(decision.authorized).toBe(false);
    expect(verifyQuadradisicDecision(decision).valid).toBe(true);
  });

  it("keeps logical and decision digests invariant across compatible silicon tiers", () => {
    const pi = buildQuadradisicDecision(BASE_REQUEST, "operator@example.test", true, new Date("2026-08-29T12:00:00.000Z"));
    const gpu = buildQuadradisicDecision({
      ...BASE_REQUEST,
      requestId: "qgx-test-request-002",
      selectedTier: "cuda",
      resourceBudget: "hpc-node",
    }, "operator@example.test", true, new Date("2026-08-29T12:00:00.000Z"));
    expect(gpu.logicalRequestDigest).toBe(pi.logicalRequestDigest);
    expect(gpu.decisionDigest).toBe(pi.decisionDigest);
    expect(gpu.tierAttestationDigest).not.toBe(pi.tierAttestationDigest);
    expect(gpu.receiptDigest).not.toBe(pi.receiptDigest);
  });

  it("detects stale and tampered exported decisions offline", () => {
    const issued = new Date("2026-08-29T12:00:00.000Z");
    const decision = buildQuadradisicDecision(BASE_REQUEST, "operator@example.test", true, issued);
    expect(verifyQuadradisicDecision(decision, new Date("2026-08-29T12:01:00.000Z"))).toMatchObject({
      valid: true,
      fresh: true,
    });
    expect(verifyQuadradisicDecision(decision, new Date("2026-08-29T12:06:00.000Z"))).toMatchObject({
      valid: false,
      fresh: false,
    });

    const tampered = {
      ...decision,
      request: { ...decision.request, target: "different-target" },
    };
    expect(verifyQuadradisicDecision(tampered, new Date("2026-08-29T12:01:00.000Z"))).toMatchObject({
      valid: false,
      digestsValid: false,
    });
  });
});