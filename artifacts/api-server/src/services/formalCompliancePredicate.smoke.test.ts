/**
 * Module-integrity smoke test — formalCompliancePredicate
 *
 * Confirms the module loads without import-time crashes.
 * Full behavioural tests live in the route smoke tests that call these services.
 */
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { classifyObservation, isCrosswalkControl, observationCanonicalDigest } from "./formalCompliancePredicate.js";

describe("formalCompliancePredicate — module integrity", () => {
  it("exports at least one symbol without throwing", async () => {
    const mod = await import("./formalCompliancePredicate.js");
    expect(typeof mod).toBe("object");
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});

describe("formalCompliancePredicate — immutable observation boundaries", () => {
  const content = createHash("sha256").update("only-a-digest").digest("hex");
  const base = () => {
    const row: Record<string, any> = {
      id: "123e4567-e89b-42d3-a456-426614174000", owner_actor: "owner@example.test",
      framework: "CMMC", control_id: "AC.2.006", source: "scanner", scope: "system/a",
      captured_at: "2025-01-01T00:00:00.000Z", expires_at: "2030-01-01T00:00:00.000Z",
      content_digest: content, collection_method: "api", status: "observed",
      evidence_artifact_id: "123e4567-e89b-42d3-a456-426614174002",
      review_state: "accepted", reviewer_id: "reviewer@example.test", reviewed_at: "2025-01-02T00:00:00.000Z",
      governance_run_id: "123e4567-e89b-42d3-a456-426614174001", governance_evidence_digest: content,
      human_oversight_serial: 2, human_oversight_tag: content,
    };
    row.canonical_digest = observationCanonicalDigest(row); return row;
  };
  it("reconstructs snake_case DB rows exactly across restart boundaries", () => {
    const row = JSON.parse(JSON.stringify(base()));
    expect(observationCanonicalDigest(row)).toBe(row.canonical_digest);
    expect(classifyObservation(row, "owner@example.test", "system/a", Date.parse("2026-01-01T00:00:00Z"))).toBeNull();
  });
  it("rejects forged/tampered, stale, scope, review, ownership and unknown controls", () => {
    const cases: [string, (r: any) => void][] = [
      ["unverifiable", r => { r.content_digest = "a".repeat(64); }], ["stale", r => { r.expires_at = "2020-01-01T00:00:00Z"; r.canonical_digest = observationCanonicalDigest(r); }],
      ["out_of_scope", r => { r.scope = "other"; r.canonical_digest = observationCanonicalDigest(r); }],
      ["pending_review", r => { r.review_state = "pending"; r.canonical_digest = observationCanonicalDigest(r); }],
      ["rejected", r => { r.review_state = "rejected"; r.canonical_digest = observationCanonicalDigest(r); }],
      ["wrong_control", r => { r.control_id = "NOT-A-CONTROL"; r.canonical_digest = observationCanonicalDigest(r); }],
    ];
    for (const [expected, mutate] of cases) { const row = base(); mutate(row); expect(classifyObservation(row, "owner@example.test", "system/a", Date.parse("2026-01-01T00:00:00Z"))).toBe(expected); }
    expect(classifyObservation(base(), "other@example.test", "system/a", Date.parse("2026-01-01T00:00:00Z"))).toBe("missing");
  });
  it("only recognizes published exact CMMC/NIST crosswalk controls", () => {
    expect(isCrosswalkControl("CMMC", "AC.2.006")).toBe(true);
    expect(isCrosswalkControl("NIST-800-171", "3.1.1")).toBe(true);
    expect(isCrosswalkControl("CMMC", "3.1.1")).toBe(false);
    expect(isCrosswalkControl("NIST-800-171", "forged-label")).toBe(false);
  });
});
