import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import { createHash } from "node:crypto";

vi.mock("@workspace/admin-emails", async importOriginal => ({
  ...await importOriginal<typeof import("@workspace/admin-emails")>(),
  SUPER_ADMINS: ["super@example.test", "second-super@example.test"],
  isSuperAdminEmail: (email: string) => ["super@example.test", "second-super@example.test"].includes(email),
  isAdminEmail: (email: string) => ["super@example.test", "second-super@example.test"].includes(email),
}));
vi.mock("../middleware/security.js", async () => {
  const { default: jwt } = await import("jsonwebtoken");
  function verifyToken(token: string) {
    try { return jwt.verify(token, "governance-integration-test-only") as { email: string; isAdmin: boolean }; }
    catch { return null; }
  }
  return {
    verifyToken,
    requireAuth: (req: any, res: any, next: any) => {
      const claims = verifyToken(req.headers.authorization?.slice(7) ?? "");
      if (!claims?.email) return res.status(401).json({ error: "auth_required" });
      req.verifiedEmail = claims.email;
      next();
    },
  };
});

import { pool } from "@workspace/db";
import { ACTIVE_FRAMEWORKS, buildPrintableComplianceReport, type PrintableReportInput } from "@workspace/governance-documents";
import { governanceReportWorkspacesRouter } from "./governance-report-workspaces.js";
import { requireAuth } from "../middleware/security.js";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";

const enabled = process.env.EPHEMERAL_DATABASE_TESTS === "1";
(enabled ? describe : describe.skip)("retained professional documents against disposable PostgreSQL", () => {
  let server: http.Server;
  let base: string;
  const owner = "document-owner@example.test";
  const superAdmin = "super@example.test";
  const secondSuper = "second-super@example.test";
  const input: PrintableReportInput & Record<string, unknown> = {
    documentLayout: "governance-printable-v1", reportType: "SSP",
    organization: "Test organization", system: "Test system", boundary: "Test boundary",
    owner: "Test owner", preparer: "Test preparer", classification: "Unclassified",
    reportingPeriod: "2026-11", frameworks: [ACTIVE_FRAMEWORKS[0]], findings: [],
    approvalState: "DRAFT", approvalName: superAdmin, generatedAt: "2026-11-03T12:00:00.000Z",
  };
  async function request(method: string, path: string, email = owner, body?: unknown) {
    const response = await fetch(`${base}${path}`, {
      method, headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${jwt.sign({ email, isAdmin: false }, "governance-integration-test-only")}`,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return { status: response.status, body: response.headers.get("content-type")?.includes("application/json") ? JSON.parse(text) : text };
  }
  async function workspace() {
    const result = await request("POST", "/governance-report-workspaces", owner, {
      title: "Disposable governance test", reportType: "SSP", documentInput: {},
      findings: [], evidenceReferences: [],
    });
    expect(result.status).toBe(201);
    return result.body.id as string;
  }
  const review = (email: string) => ({
    status: "APPROVED", rationale: "Human review of the frozen test revision",
    explicitHumanAttestation: true, approvalDate: "2026-11-03", approverEmail: email,
  });
  beforeAll(async () => {
    await assertGovernorTestDatabase(pool);
    const app = express();
    app.use(express.json());
    app.use("/api", requireAuth, governanceReportWorkspacesRouter);
    server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  });
  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await pool.end();
  });

  it("saves, reloads, approves as the actual super admin, and exports identical professional bytes", async () => {
    const id = await workspace();
    const frozen = await request("POST", `/governance-report-workspaces/${id}/revisions`, owner, { inputSnapshot: input });
    expect(frozen.status).toBe(201);
    expect(frozen.body.inputSnapshot.documentLayout).toBe("governance-printable-v1");
    const path = `/governance-report-workspaces/${id}/reviews`;
    expect((await request("POST", path, owner, review(owner))).status).toBe(403);
    expect((await request("POST", path, secondSuper, review(superAdmin))).status).toBe(403);
    expect((await request("POST", path, secondSuper, review(secondSuper))).status).toBe(409);
    const approved = await request("POST", path, superAdmin, review(superAdmin));
    expect(approved.status).toBe(201);
    expect(approved.body.actor).toBe(superAdmin);
    const exported = await request("GET", `/governance-report-workspaces/${id}/export`);
    expect(exported.status).toBe(200);
    expect(exported.body).toBe(buildPrintableComplianceReport(frozen.body.inputSnapshot));
    expect(createHash("sha256").update(exported.body).digest("hex")).toBe(frozen.body.htmlSha256);
    const retained = await request("GET", `/governance-report-workspaces/${id}`);
    expect(retained.status).toBe(200);
    expect(retained.body.approvalState).toBe("APPROVED");
    expect(retained.body.latestRevision.htmlSha256).toBe(frozen.body.htmlSha256);
  });
  it("keeps historical revisions intact and resets approval when a new revision is frozen", async () => {
    const id = await workspace();
    const old = await request("POST", `/governance-report-workspaces/${id}/revisions`, owner, {
      inputSnapshot: { reportType: "SSP", historical: "Retained original" },
    });
    expect(old.status).toBe(201);
    expect((await request("POST", `/governance-report-workspaces/${id}/reviews`, superAdmin, review(superAdmin))).status).toBe(201);
    const next = await request("POST", `/governance-report-workspaces/${id}/revisions`, owner, {
      inputSnapshot: { ...input, approvalState: "APPROVED", explicitHumanAttestation: true, approvalDate: "2026-11-03" },
    });
    expect(next.status).toBe(201);
    expect(next.body.inputSnapshot.approvalState).toBe("DRAFT");
    const retained = await request("GET", `/governance-report-workspaces/${id}`);
    expect(retained.body.approvalState).toBe("DRAFT");
    const historical = retained.body.revisions.find((row: { number: number }) => row.number === old.body.number);
    expect(historical.inputSnapshot).toEqual(old.body.inputSnapshot);
    expect(historical.htmlSha256).toBe(old.body.htmlSha256);
  });
});
