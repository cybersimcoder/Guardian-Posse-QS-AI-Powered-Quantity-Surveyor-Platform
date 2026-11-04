import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { governanceReportWorkspaceIntegrity } from "./governance-report-workspaces.js";
import { ACTIVE_FRAMEWORKS, buildPrintableComplianceReport, type PrintableReportInput } from "@workspace/governance-documents";

/*
 * These are deliberately database-free contract tests.  The route's database
 * calls are integration-tested with the application's ephemeral database; this
 * suite pins the security and immutable-byte invariants without ever touching a
 * shared database.
 */
const routeSource = fs.readFileSync(
  path.join(process.cwd(), "src/routes/governance-report-workspaces.ts"),
  "utf8",
);

describe("governance report workspace contract", () => {
  it.each(["SSP", "SAP", "SAR", "POA&M", "cATO Package", "Insurance Package"] as const)(
    "retains the existing professional %s format with exact reproducible bytes",
    reportType => {
      const input: PrintableReportInput = {
        reportType, organization: "Test organization", system: "Test system", boundary: "Declared test boundary",
        owner: "Owner", preparer: "Preparer", classification: "Unclassified",
        reportingPeriod: "2026-11", frameworks: [ACTIVE_FRAMEWORKS[0]], findings: [],
        approvalState: "DRAFT", generatedAt: "2026-11-03T12:00:00.000Z",
        approvalName: "designated@example.test",
      };
      const snapshot = { ...input, documentLayout: "governance-printable-v1",
        templateSet: "GP retained reports", projectId: 42, projectName: "Authorized test project",
        approverEmail: "designated@example.test" };
      const html = governanceReportWorkspaceIntegrity.renderHtml(snapshot);
      expect(html).toBe(buildPrintableComplianceReport(input));
      expect(html).toContain("<h2>Document Control</h2>");
      expect(html).toContain("<h2>Human Approval and Signatures</h2>");
      expect(html).not.toContain("<pre>");
      expect(governanceReportWorkspaceIntegrity.sha256(html)).toBe(
        governanceReportWorkspaceIntegrity.sha256(governanceReportWorkspaceIntegrity.renderHtml(snapshot)));
    },
  );
  it("rejects incomplete professional input instead of persisting a blank report", () => {
    expect(() => governanceReportWorkspaceIntegrity.renderHtml({
      documentLayout: "governance-printable-v1", reportType: "SSP",
    })).toThrow(/required document fields/);
  });
  it("creates from verified identity and always starts DRAFT", () => {
    expect(routeSource).toContain("ownerEmail: owner(req)");
    expect(routeSource).toContain('approvalState: "DRAFT"');
    expect(routeSource).not.toContain("ownerEmail: v.ownerEmail");
  });

  it("owner-scopes lookups and hides another owner's workspace as 404", () => {
    expect(routeSource).toContain("eq(governanceReportWorkspacesTable.ownerEmail, owner(req))");
    expect(routeSource).toContain('res.status(404).json({ error: "not_found" })');
  });

  it("returns the complete detail projection in newest-first order", () => {
    expect(routeSource).toContain("async function responseWorkspaceDetail");
    expect(routeSource).toContain("desc(governanceReportRevisionsTable.revisionNumber)");
    expect(routeSource).toContain("desc(governanceReportReviewsTable.createdAt)");
    expect(routeSource).toContain("desc(governanceReportPostureImportsTable.capturedAt)");
    expect(routeSource).toContain("currentExportSha256: base.latestRevision?.htmlSha256 ?? null");
    expect(routeSource).toContain("res.json(await responseWorkspaceDetail(row))");
  });

  it("does not permit PATCH to select an approval state", () => {
    expect(routeSource).toContain("UpdateGovernanceReportWorkspaceBody.safeParse");
    expect(routeSource).not.toContain("approvalState: body.data.approvalState");
  });

  it("renders deterministic exact bytes and hashes those exact bytes", () => {
    const input = { reportType: "SSP", system: "A", nested: { z: 1, a: "x" } };
    const reordered = { nested: { a: "x", z: 1 }, system: "A", reportType: "SSP" };
    const html = governanceReportWorkspaceIntegrity.renderHtml(input);
    expect(html).toBe(governanceReportWorkspaceIntegrity.renderHtml(reordered));
    expect(governanceReportWorkspaceIntegrity.sha256(html)).toMatch(/^[a-f0-9]{64}$/);
    expect(routeSource).toContain("const revisionNumber = workspace.latestRevision + 1");
    expect(routeSource).toContain("htmlSha256: sha256(html)");
    expect(routeSource).toContain("for update");
  });

  it("fails closed if regenerated export bytes do not match saved hash", () => {
    expect(routeSource).toContain('if (sha256(html) !== revision.htmlSha256)');
    expect(routeSource).toContain('error: "revision_hash_mismatch"');
  });

  it("gates APPROVED on the signed-in super admin, attestation, date, and a saved revision", () => {
    expect(routeSource).toContain('v.status === "APPROVED" && (!canApproveAs(req, v.approverEmail) || !v.explicitHumanAttestation || !v.approvalDate)');
    expect(routeSource).toContain('v.status === "APPROVED" && workspace.latestRevision < 1');
    expect(routeSource).toContain('decision: v.status');
    expect(routeSource).toContain("status: result.decision");
    expect(routeSource).toContain('error: "saved_approver_mismatch"');
  });

  it("only records unsupported posture as NOT_CONNECTED and rejects supplied bad hashes", () => {
    expect(routeSource).toContain('!SUPPORTED_POSTURE_FRAMEWORKS.has(v.framework) && v.freshnessState !== "NOT_CONNECTED"');
    expect(routeSource).toContain('error: "unsupported_framework_requires_not_connected"');
    expect(routeSource).toContain('req.body?.payloadSha256');
    expect(routeSource).toContain('error: "payload_sha256_mismatch"');
    expect(routeSource).toContain("source: v.source");
  });
});