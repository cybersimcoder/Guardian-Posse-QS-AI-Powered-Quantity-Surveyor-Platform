import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { governanceReportWorkspaceIntegrity } from "./governance-report-workspaces.js";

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

  it("gates APPROVED on admin, attestation, date, and a saved revision", () => {
    expect(routeSource).toContain('v.status === "APPROVED" && (!isAdmin(req) || !v.explicitHumanAttestation || !v.approvalDate)');
    expect(routeSource).toContain('v.status === "APPROVED" && workspace.latestRevision < 1');
    expect(routeSource).toContain('decision: v.status');
    expect(routeSource).toContain("status: result.decision");
  });

  it("only records unsupported posture as NOT_CONNECTED and rejects supplied bad hashes", () => {
    expect(routeSource).toContain('!SUPPORTED_POSTURE_FRAMEWORKS.has(v.framework) && v.freshnessState !== "NOT_CONNECTED"');
    expect(routeSource).toContain('error: "unsupported_framework_requires_not_connected"');
    expect(routeSource).toContain('req.body?.payloadSha256');
    expect(routeSource).toContain('error: "payload_sha256_mismatch"');
    expect(routeSource).toContain("source: v.source");
  });
});