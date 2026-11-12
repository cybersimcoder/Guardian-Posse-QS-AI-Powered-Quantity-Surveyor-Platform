import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

const memory = vi.hoisted(() => ({
  fail: false,
  filter: undefined as undefined | { column: string; value: string },
  projects: [
    { id: 1, name: "Owner project", ownerEmail: "owner@example.test" },
    { id: 2, name: "Other project", ownerEmail: "other@example.test" },
  ],
}));
vi.mock("drizzle-orm", () => ({
  asc: (column: string) => column,
  eq: (column: string, value: string) => ({ column, value }),
}));
vi.mock("@workspace/db", () => ({
  projectsTable: { id: "id", name: "name", ownerEmail: "ownerEmail" },
  db: { select: () => ({
    from: () => ({
      where: (filter: typeof memory.filter) => {
        memory.filter = filter;
        return { orderBy: async () => {
          if (memory.fail) throw new Error("unavailable");
          return memory.projects.filter(row => !filter || row.ownerEmail === filter.value)
            .map(({ id, name }) => ({ id, name }));
        } };
      },
    }),
  }) },
}));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    const email = req.headers["x-test-email"];
    if (!email) return res.status(401).json({ error: "auth_required" });
    req.verifiedEmail = email;
    next();
  },
  isAdmin: (email: string) => email === "admin@example.test",
  verifyToken: () => null,
}));
import { governanceContextRouter } from "./governance-context.js";
import { governanceApprovers } from "../lib/governance-approvers.js";

const app = express();
app.use("/api", governanceContextRouter);
const server = http.createServer(app);
let base = "";
beforeEach(async () => {
  memory.fail = false;
  memory.filter = undefined;
  if (!server.listening) await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/governance-context`;
});
afterAll(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));

describe("governance discovery", () => {
  it("requires authentication and never trusts query-string identity", async () => {
    expect((await fetch(`${base}?email=admin@example.test`)).status).toBe(401);
  });
  it("shows only the caller's authorized projects with name and ID", async () => {
    const response = await fetch(base, { headers: { "x-test-email": "owner@example.test" } });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body.projects).toEqual([{ id: 1, name: "Owner project" }]);
    expect(body.approvers).toEqual(governanceApprovers());
    expect(body.canApprove).toBe(false);
    expect(memory.filter).toEqual({ column: "ownerEmail", value: "owner@example.test" });
  });
  it("keeps the existing admin project-list authority", async () => {
    const response = await fetch(base, { headers: { "x-test-email": "admin@example.test" } });
    expect((await response.json()).projects).toHaveLength(2);
    expect(memory.filter).toBeUndefined();
  });
  it("reports unavailable data, not an empty project list", async () => {
    memory.fail = true;
    const response = await fetch(base, { headers: { "x-test-email": "owner@example.test" } });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "governance_context_unavailable" });
  });
});
