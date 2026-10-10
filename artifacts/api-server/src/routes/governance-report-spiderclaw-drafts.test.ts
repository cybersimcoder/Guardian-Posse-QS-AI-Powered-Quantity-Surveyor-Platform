import { describe, expect, it } from "vitest";
import { buildSpiderClawDraft, buildSpiderClawPoamDraft, governanceReportWorkspaceIntegrity } from "./governance-report-workspaces.js";

const input = {
  organization: "Fixture organization", system: "Fixture system", boundary: "Fixture boundary",
  classification: "Fixture only", kind: "cmmc-l2" as const,
};
const capturedAt = "2026-10-09T12:00:00.000Z";

describe("Hub SpiderClaw retained report drafts", () => {
  it("keeps the full CMMC L2 baseline unassessed when no approved evidence is linked", () => {
    const draft = buildSpiderClawDraft(input, [], capturedAt);
    expect(draft.reportType).toBe("SSP");
    expect(draft.documentInput.spiderClawGaps).toHaveLength(110);
    expect(new Set(draft.documentInput.spiderClawGaps.map(g => g.id)).size).toBe(110);
    expect(draft.documentInput.spiderClawGaps.every(g => g.status === "NOT_ASSESSED")).toBe(true);
    expect(draft.documentInput.spiderClawGaps[0].policyDraft).toContain("PROPOSED POLICY LANGUAGE");
    expect(draft.documentInput.details.controlImplementations).toHaveLength(110);
    expect(draft.documentInput.spiderClawSource.status).toBe("NOT_CONNECTED");
    expect(draft.documentInput.approvalState).toBe("DRAFT");
    expect(draft.snapshot.explicitHumanAttestation).toBe(false);
    const html = governanceReportWorkspaceIntegrity.renderHtml(draft.snapshot);
    expect(governanceReportWorkspaceIntegrity.sha256(html)).toMatch(/^[a-f0-9]{64}$/);
    expect(html).toContain("NOT_ASSESSED");
    const poam = buildSpiderClawPoamDraft(draft);
    expect(poam.reportType).toBe("POA&M");
    expect(poam.snapshot.findings).toHaveLength(0);
    expect(poam.documentInput.details.weaknessSource).toContain("not automatically POA&M weaknesses");
  });

  it("cites received metadata without promoting receipts to implementation proof", () => {
    const draft = buildSpiderClawDraft({ ...input, kind: "governance-audit" }, [{
      source_id: "fixture-pi", event_id: "8b825993-2477-476e-8149-d224def646e0",
      event_hash: "a".repeat(64), receipt_id: "fd05896d-078b-4dc8-ab83-29e0d3d5696a",
      received_at: new Date(capturedAt),
    }], capturedAt);
    expect(draft.reportType).toBe("SAR");
    expect(draft.evidenceReferences).toHaveLength(1);
    expect(draft.evidenceReferences[0].evidenceStatus).toContain("no control implementation verified");
    expect(draft.snapshot.details.limitations[0]).toContain("not an independently verified control result");
    expect(draft.documentInput.spiderClawGaps).toHaveLength(0);
  });
});
