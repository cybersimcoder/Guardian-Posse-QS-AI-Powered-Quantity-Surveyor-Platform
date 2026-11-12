import { describe, expect, it, vi } from "vitest";
import { createPublicKey, verify } from "node:crypto";
import { buildRadiologicalDemo, canonicalRadiological, radiologicalHash, radiologicalQa,
  radiologicalStatistics, radiologicalTrust, retrieveSurveyFixture, radiologicalReviewFormat, RADIOLOGICAL_DOMAIN } from "./radiologicalDemo";

export const mockRadiologicalReview = async () => ({
  provider: "test-only stub", model: "not-an-executed-provider", responseId: "test-response",
  createdAt: "2026-11-08T00:00:00.000Z", summary: "Reference data need review.",
  findings: [
    { sourceRecordIds: ["survey-row-2"], observation: "Reported negative values are retained.", reviewAction: "Check assay context." },
    { sourceRecordIds: ["survey-row-3"], observation: "Location names repeat.", reviewAction: "Confirm sampling independence." },
  ],
});
describe("radiological reference workflow", () => {
  it("constrains provider citations to an explicit source-ID enum", () => {
    const format = radiologicalReviewFormat(["survey-row-2", "survey-row-3"]);
    expect(format.type).toBe("json_schema");
    expect(format.json_schema.strict).toBe(true);
    expect(format.json_schema.schema.properties.findings.items.properties.sourceRecordIds.items.enum)
      .toEqual(["survey-row-2", "survey-row-3"]);
  });
  it("independently checks both reference bases and synthetic QA", () => {
    const values = radiologicalStatistics();
    expect(values.map(v => v.referenceRankSum)).toEqual([462, 394]);
    expect(values.every(v => v.referenceAgreement && v.rankSumCheck === 528)).toBe(true);
    expect(radiologicalQa()).toMatchObject({ rows: 8, validRows: 2, flaggedRows: 6 });
  });
  it("does not invoke retrieval for denied and expired requests", () => {
    const read = vi.fn(() => "fixture");
    expect(retrieveSurveyFixture("other-project", 200, read, 100)).toMatchObject({ decision: "denied", fixtureReads: 0 });
    expect(retrieveSurveyFixture("survey-reference", 99, read, 100)).toMatchObject({ decision: "expired", fixtureReads: 0 });
    expect(read).not.toHaveBeenCalled();
    expect(retrieveSurveyFixture("survey-reference", 200, read, 100)).toMatchObject({ decision: "allowed", fixtureReads: 1 });
    expect(read).toHaveBeenCalledTimes(1);
  });
  it("signs source, actual review record and pending-review state together", async () => {
    const run = await buildRadiologicalDemo(mockRadiologicalReview);
    const p = JSON.parse(run.payloadJson);
    expect(canonicalRadiological(p)).toBe(run.payloadJson);
    expect(p.review).toEqual({ status: "PENDING_HUMAN_REVIEW", releaseAuthorized: false });
    expect(p.sourceHash).toBe(radiologicalHash(canonicalRadiological(p.source)));
    expect(run.keyFingerprint).toBe(radiologicalTrust.keyFingerprint);
    const key = createPublicKey({ key: Buffer.from(run.publicKeySpkiBase64, "base64"), format: "der", type: "spki" });
    expect(verify(null, Buffer.from(RADIOLOGICAL_DOMAIN + run.payloadJson), key, Buffer.from(run.signatureBase64, "base64"))).toBe(true);
    expect(verify(null, Buffer.from(RADIOLOGICAL_DOMAIN + run.payloadJson + " "), key, Buffer.from(run.signatureBase64, "base64"))).toBe(false);
  });
  it("fails rather than manufacturing review evidence when AI fails or cites invented rows", async () => {
    await expect(buildRadiologicalDemo(async () => { throw Error("provider unavailable"); })).rejects.toThrow();
    await expect(buildRadiologicalDemo(async () => ({ ...await mockRadiologicalReview(),
      findings: [{ sourceRecordIds: ["invented-row"], observation: "Not supported", reviewAction: "No" },
        { sourceRecordIds: ["survey-row-2"], observation: "Reference", reviewAction: "Review" }] }))).rejects.toThrow("evidence_incomplete");
  });
});
