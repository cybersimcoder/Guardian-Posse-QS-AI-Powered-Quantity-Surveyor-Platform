import express, { type NextFunction, type Request, type Response } from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  query: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
}));

vi.mock("@workspace/db", () => ({
  pool: {
    query: (...args: unknown[]) => harness.query(...args),
  },
}));

vi.mock("../middleware/security.js", () => ({
  requireAdmin: (req: Request, res: Response, next: NextFunction) => {
    if (req.headers["x-test-admin"] === "true") next();
    else res.status(403).json({ error: "Admin access required." });
  },
}));

const fullPartner = {
  id: 1,
  slug: "brown-federal-services",
  name: "Brown Federal Services",
  abbrev: "BF",
  tagline: "Federal Intelligence",
  description: "Public description",
  website: "https://brown.example",
  primary_color: "#1A6FD6",
  secondary_color: "#C0CEDD",
  bg_color: "#050D1A",
  logo_svg: "<svg><script>alert(1)</script></svg>",
  licensed_modules: ["Evidence"],
  compliance_frameworks: ["CMMC L2"],
  status: "active",
  artifact_path: null,
  created_at: new Date(),
  updated_at: new Date(),
  pi_nodes: ["cloud-private"],
  desktop_nodes: ["desktop-private"],
  contact_name: "Private Contact",
  contact_email: "private@example.test",
  crm_company_id: 42,
  notes: "Internal only",
};

let publicServer: Server;
let protectedServer: Server;
let publicBaseUrl = "";
let protectedBaseUrl = "";

beforeAll(async () => {
  const { wlrPublicRouter, wlrProtectedRouter } = await import("./white-label-registry.js");

  const publicApp = express();
  publicApp.use(express.json());
  publicApp.use(wlrPublicRouter);
  await new Promise<void>((resolve) => {
    publicServer = publicApp.listen(0, "127.0.0.1", resolve);
  });
  publicBaseUrl = `http://127.0.0.1:${(publicServer.address() as AddressInfo).port}`;

  const protectedApp = express();
  protectedApp.use(express.json());
  protectedApp.use(wlrProtectedRouter);
  await new Promise<void>((resolve) => {
    protectedServer = protectedApp.listen(0, "127.0.0.1", resolve);
  });
  protectedBaseUrl = `http://127.0.0.1:${(protectedServer.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await Promise.all([
    new Promise<void>((resolve, reject) => publicServer.close((error) => error ? reject(error) : resolve())),
    new Promise<void>((resolve, reject) => protectedServer.close((error) => error ? reject(error) : resolve())),
  ]);
});

beforeEach(() => {
  harness.query.mockReset();
  harness.query.mockImplementation(async (sqlValue: unknown) => {
    const sql = String(sqlValue);
    if (sql.includes("INSERT INTO white_label_partners") && sql.includes("RETURNING *")) {
      return { rows: [fullPartner], rowCount: 1 };
    }
    if (sql.includes("SELECT *") && sql.includes("FROM white_label_partners")) {
      return { rows: [fullPartner], rowCount: 1 };
    }
    if (sql.includes("FROM white_label_partners")) {
      const {
        logo_svg: _logoSvg,
        pi_nodes: _piNodes,
        desktop_nodes: _desktopNodes,
        contact_name: _contactName,
        contact_email: _contactEmail,
        crm_company_id: _crmCompanyId,
        notes: _notes,
        ...publicPartner
      } = fullPartner;
      return { rows: [publicPartner], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });
});

describe("white-label registry access boundaries", () => {
  it("keeps node assignments, contacts, and internal notes out of public responses", async () => {
    const response = await fetch(`${publicBaseUrl}/white-label-registry`);
    expect(response.status).toBe(200);
    const body = await response.json() as { partners: Array<Record<string, unknown>> };
    expect(body.partners[0]).not.toHaveProperty("pi_nodes");
    expect(body.partners[0]).not.toHaveProperty("desktop_nodes");
    expect(body.partners[0]).not.toHaveProperty("contact_email");
    expect(body.partners[0]).not.toHaveProperty("notes");
    expect(body.partners[0]).not.toHaveProperty("logo_svg");

    const singleResponse = await fetch(`${publicBaseUrl}/white-label-registry/brown-federal-services`);
    expect(singleResponse.status).toBe(200);
    const singleBody = await singleResponse.json() as { partner: Record<string, unknown> };
    expect(singleBody.partner).not.toHaveProperty("logo_svg");

    const publicQueries = harness.query.mock.calls.filter(([sql]) =>
      String(sql).includes("FROM white_label_partners") && !String(sql).includes("SELECT *")
    );
    expect(publicQueries).toHaveLength(2);
    for (const [sql] of publicQueries) {
      expect(String(sql)).not.toContain("pi_nodes");
      expect(String(sql)).not.toContain("desktop_nodes");
      expect(String(sql)).not.toContain("contact_email");
      expect(String(sql)).not.toContain("notes");
      expect(String(sql)).not.toContain("logo_svg");
    }
  });

  it("rejects registry mutations without administrator authorization", async () => {
    const response = await fetch(`${protectedBaseUrl}/white-label-registry`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: "new-partner", name: "New Partner" }),
    });
    expect(response.status).toBe(403);
    expect(harness.query.mock.calls.some(([sql]) =>
      String(sql).includes("INSERT INTO white_label_partners") && String(sql).includes("RETURNING *")
    )).toBe(false);
  });

  it("allows an administrator to retrieve the full registry but refuses legacy creation", async () => {
    const listResponse = await fetch(`${protectedBaseUrl}/white-label-registry-admin`, {
      headers: { "x-test-admin": "true" },
    });
    expect(listResponse.status).toBe(200);
    const listBody = await listResponse.json() as { partners: Array<Record<string, unknown>> };
    expect(listBody.partners[0]).toEqual(expect.objectContaining({
      pi_nodes: ["cloud-private"],
      desktop_nodes: ["desktop-private"],
      contact_email: "private@example.test",
    }));

    const createResponse = await fetch(`${protectedBaseUrl}/white-label-registry`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-test-admin": "true",
      },
      body: JSON.stringify({
        slug: "new-partner",
        name: "New Partner",
        superUserEmail: "owner@example.test",
      }),
    });
    expect(createResponse.status).toBe(410);
    expect(await createResponse.json()).toEqual({
      error: "Legacy registry creation is disabled",
      redirect: "/api/white-label-customers",
    });
    expect(harness.query.mock.calls.some(([sql, values]) =>
      (String(sql).includes("INSERT INTO white_label_partners")
        && (values as unknown[] | undefined)?.[0] === "new-partner")
        || String(sql).includes("INSERT INTO white_label_workspace_members")
    )).toBe(false);
  });

  it("audits emergency registry overrides in the tenant audit table", async () => {
    harness.query.mockImplementation(async (sqlValue: unknown) => {
      const sql = String(sqlValue);
      if (sql.includes("UPDATE white_label_partners SET")) {
        return { rows: [{ ...fullPartner, tagline: "Emergency update" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    const response = await fetch(`${protectedBaseUrl}/white-label-registry/brown-federal-services`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-test-admin": "true",
      },
      body: JSON.stringify({ tagline: "Emergency update" }),
    });
    expect(response.status).toBe(200);
    expect(harness.query.mock.calls.some(([sql, values]) =>
      String(sql).includes("INSERT INTO white_label_customer_audit")
        && String(sql).includes("'branding_updated'")
        && JSON.stringify(values).includes("tagline")
    )).toBe(true);
  });
});