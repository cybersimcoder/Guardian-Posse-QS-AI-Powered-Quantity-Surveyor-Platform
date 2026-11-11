import { describe, expect, it } from "vitest";
import { compileCmmcDocuments, documentationSources, renderCmmcDocument, canonical, hash } from "./cmmcCollaborativeDocuments.js";
import type { CmmcDocumentationInput } from "@workspace/api-zod";

const artifactId = "109b1b7c-dab9-40e1-abed-000000000001";
const controlId = "AC.L1-3.1.1";
const now = "2026-10-21T15:00:00.000Z";
const artifact = {
  id: artifactId, originalFilename: "Owner-entered access procedure.html", sha256: "a".repeat(64),
  sizeBytes: 321, sourceType: "manual", createdAt: new Date(now), updatedAt: new Date(now),
};
const link = { artifactId, controlId, framework: "cmmc-l2", state: "accepted",
  reviewedBy: "reviewer@example.test", reviewedAt: new Date(now) };
const input: CmmcDocumentationInput = {
  organization: "Fixture organization", system: "Fixture Hub", boundary: "Fixture only; no real assets",
  classification: "Test only", evidenceArtifactIds: [artifactId],
  implementations: [{ controlId, narrative: "Operator-supplied implementation detail from a retained test procedure." }],
};
const source = (value = input, artifacts = [artifact], links = [link], owner = "operator@example.test") =>
  documentationSources(value, artifacts, links, owner);

describe("Owner-bound CMMC document compilation", () => {
  it("builds distinct SSP, POAM and a retained exact-byte evidence index without invented determinations", () => {
    const drafts = compileCmmcDocuments(input, source(), now);
    expect(drafts.map(d => d.reportType)).toEqual(["SSP", "POA&M"]);
    expect(drafts[0].snapshot.practices).toHaveLength(110);
    expect(new Set(drafts[0].snapshot.practices.map(p => p.family)).size).toBe(14);
    expect(drafts[0].snapshot.practices.every(p => p.assessmentStatus === "NOT_ASSESSED")).toBe(true);
    expect(drafts[0].snapshot.practices.find(p => p.controlId === controlId)?.evidenceArtifactIds).toEqual([artifactId]);
    expect(drafts[1].findings).toEqual([]);
    expect(drafts.every(d => d.snapshot.approvalState === "DRAFT")).toBe(true);
    expect(drafts[0].snapshot.zo.status).toBe("NOT_CONNECTED");
    const index = drafts[0].snapshot.evidenceIndexJson;
    expect(hash(index)).toBe(drafts[0].snapshot.evidenceIndexSha256);
    expect(JSON.parse(index).artifacts[0].sha256).toBe(artifact.sha256);
    expect(JSON.parse(index).verification).toContain("bytes were not re-read");
    expect(index).toBe(drafts[1].snapshot.evidenceIndexJson);
  });
  it("refuses missing or cross-owner evidence rather than creating placeholder reports", () => {
    expect(() => source(input, [])).toThrow(/outside this owner/);
    expect(() => source({ ...input, evidenceArtifactIds: [artifactId, artifactId] })).toThrow(/Duplicate/);
    expect(() => source(input, [{ ...artifact, sha256: "not-a-digest" }])).toThrow(/SHA-256/);
  });
  it("requires a real implementation narrative with a reviewed mapping at compile time", () => {
    expect(() => compileCmmcDocuments({ ...input, implementations: [] }, source(), now)).toThrow(/empty SSP templates/);
    expect(() => compileCmmcDocuments(input, source(input, [artifact], [{ ...link, state: "suggested" }]), now))
      .toThrow(/reviewed CMMC/);
    expect(() => compileCmmcDocuments(input, source(input, [artifact], [{ ...link, reviewedBy: null as any }]), now))
      .toThrow(/reviewed CMMC/);
  });
  it("projects only review metadata and binds Zo returns to the owner and exact current evidence", () => {
    const prepared = source();
    const text = canonical(prepared.packet);
    for (const privateText of [artifact.originalFilename, input.organization, input.system,
      input.boundary, "operator@example.test", link.reviewedBy, input.implementations![0].narrative])
      expect(text).not.toContain(privateText);
    const returned = { ...input, zoContribution: { packetSha256: prepared.packetSha256,
      recommendations: [{ controlId, text: "Ask the owner for evidence of access revocation." }] } };
    const documents = compileCmmcDocuments(returned, source(returned), now);
    expect(documents[0].snapshot.zo.status).toBe("OPERATOR_IMPORTED_ZO_DRAFT");
    expect(documents[0].snapshot.zo.providerIdentityVerified).toBe(false);
    expect(documents[0].snapshot.practices.find(p => p.controlId === controlId)?.zoSuggestions).toHaveLength(1);
    expect(() => source(returned, [artifact], [link], "other-owner@example.test")).toThrow(/does not match/);
    expect(() => source(returned, [{ ...artifact, sha256: "b".repeat(64) }])).toThrow(/does not match/);
    expect(() => source(returned, [artifact], [{ ...link, reviewedBy: "changed-reviewer@example.test" }]))
      .toThrow(/does not match/);
  });
  it("does not treat unassessed practices or unlinked claims as confirmed deficiencies", () => {
    const finding = { controlId, weakness: "Owner-confirmed test deficiency", correctiveAction: "Correct test configuration",
      responsibleOwner: "Test lead", targetDate: "2026-11-30", evidenceArtifactIds: [artifactId] };
    expect(() => source({ ...input, findings: [finding] })).toThrow(/attestation/);
    expect(() => source({ ...input, findings: [{ ...finding, evidenceArtifactIds: ["other"] }],
      attestFindingsReviewed: true })).toThrow(/reviewed mapping/);
    expect(() => source({ ...input, findings: [{ ...finding, targetDate: "2026-02-31" }],
      attestFindingsReviewed: true })).toThrow(/target date/);
    const confirmed = { ...input, findings: [finding], attestFindingsReviewed: true };
    const poam = compileCmmcDocuments(confirmed, source(confirmed), now)[1];
    expect(poam.findings).toHaveLength(1);
    expect(poam.findings[0].provenance).toContain("independent assessment not asserted");
  });
  it("rejects invalid control IDs and duplicate narratives without promoting model output", () => {
    expect(() => source({ ...input, implementations: [{ controlId: "UNKNOWN", narrative: "Untrusted" }] }))
      .toThrow(/Invalid implementation/);
    expect(() => source({ ...input, implementations: [input.implementations![0], input.implementations![0]] }))
      .toThrow(/Duplicate implementation/);
    const packetSha256 = source().packetSha256;
    expect(() => source({ ...input, zoContribution: { packetSha256, recommendations: [{ controlId: "UNKNOWN", text: "claim" }] } }))
      .toThrow(/Invalid Zo/);
  });
  it("renders readable escaped documents deterministically while preserving exact index bytes", () => {
    const value = { ...input, organization: "<script>alert(1)</script>" };
    const draft = compileCmmcDocuments(value, source(value), now)[0];
    const html = renderCmmcDocument(draft.snapshot);
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("110-practice implementation record");
    expect(html).toContain(input.implementations![0].narrative);
    expect(html).not.toContain("<pre>");
    expect(renderCmmcDocument(draft.snapshot)).toBe(html);
  });
});
