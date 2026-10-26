import { beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import { createServer, type Server } from "node:http";
import { afterAll } from "vitest";

vi.hoisted(() => { process.env.SESSION_SECRET = "synthetic-dashboard-test-key-not-for-production"; });
import { adminDashboardAccess } from "./adminDashboardAccess.js";
import { generateToken, generatePlatformToken } from "./security.js";

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.get("/dashboard", adminDashboardAccess("synthetic-private-service-key"), (_req, res) => res.json({ allowed: true }));
  app.get("/without-key", adminDashboardAccess(null), (_req, res) => res.json({ allowed: true }));
  server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve())));

describe("Dashboard administrator read authorization", () => {
  it("accepts a signed administrator without distributing the service key", async () => {
    for (const path of ["/dashboard", "/without-key"]) {
      const response = await fetch(base + path, { headers: { Authorization: `Bearer ${generateToken("test@example.org", true)}` } });
      expect(response.status).toBe(200);
    }
  });
  it("denies signed non-administrators", async () => {
    const response = await fetch(base + "/dashboard", { headers: { Authorization: `Bearer ${generateToken("test@example.org", false)}` } });
    expect(response.status).toBe(403);
  });
  it("does not accept local platform administrator identity for the hosted dashboard", async () => {
    const token = generatePlatformToken("local-id", "test@example.org", "Owner", "admin");
    expect((await fetch(base + "/dashboard", { headers: { Authorization: `Bearer ${token}` } })).status).toBe(401);
  });
  it.each([{}, { "x-user-email": "test@example.org" }, { "x-admin-key": "incorrect" }, { Authorization: "Bearer invalid" }])(
    "refuses unauthenticated or forged claims %j", async headers => {
      expect((await fetch(base + "/dashboard", { headers: headers as Record<string, string> })).status).toBe(401);
    },
  );
  it("preserves the independently configured private service integration", async () => {
    expect((await fetch(base + "/dashboard", { headers: { "x-admin-key": "synthetic-private-service-key" } })).status).toBe(200);
  });
});
