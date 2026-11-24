/**
 * arc — POST /arc/enroll authorization boundary (real requireAuth + requireAdmin)
 *
 * Proves that the enrollment endpoint is correctly guarded:
 *   D1 — ordinary authenticated user (isAdmin:false) receives 403 Forbidden
 *   D2 — admin-authenticated user (isAdmin:true) passes the auth gate
 *   D3 — unauthenticated request receives 401
 *
 * This file deliberately does NOT mock ../middleware/security.js — it exercises
 * the real requireAdmin implementation so the proof reflects shipped code, not a
 * test double.  This complements arc.arcSigningSecretBoundary.test.ts (which
 * proves requireAuth behavior for the ARC signing key boundary).
 *
 * @workspace/db IS mocked because:
 *   - D1 and D3 are rejected before the DB is reached (auth gate fires first)
 *   - D2 passes auth and reaches the DB write; the mock returns a neutral
 *     RETURNING result so the handler produces 200 without a real DB.
 */

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { pool } from "@workspace/db";

// ── @workspace/db mock ────────────────────────────────────────────────────────
// All pool.query calls are neutral — the auth tests exercise the auth gate,
// not DB behavior.  D2 triggers an INSERT RETURNING: returning { rows: [] }
// means returnedSecret === null, which does NOT trigger the 409 branch.
vi.mock("@workspace/db", () => ({
  pool: {
    query: vi.fn(async (sql: string, values?: unknown[]) => ({
      rows: sql.includes("RETURNING arc_hmac_secret") ? [{ arc_hmac_secret: values?.[1] }] : [],
    })),
    connect: vi.fn(async () => ({ query: vi.fn(async () => ({ rows: [] })), release: vi.fn() })),
  },
  db: { execute: vi.fn(async () => ({ rows: [] })) },
}));

// Import the REAL security middleware — no vi.mock() for security.js.
// generateToken() uses the same JWT_SECRET that requireAuth/requireAdmin use
// for verification, so tokens it produces are accepted or rejected by the
// real middleware based on their isAdmin claim.
import { requireAuth, requireAdmin, generateToken } from "../middleware/security.js";

let server:  http.Server;
let baseUrl: string;

beforeAll(async () => {
  const express   = (await import("express")).default;
  const arcRouter = (await import("./arc.js")).default;

  const app = express();
  app.use(express.json());
  app.use("/api", arcRouter);

  await new Promise<void>((resolve, reject) => {
    const s = http.createServer(app);
    s.listen(0, "127.0.0.1", () => {
      server  = s;
      baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
      resolve();
    });
    s.on("error", reject);
  });
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close(e => (e ? reject(e) : resolve())),
  );
});

// Silence the unused-import lint warning — requireAuth / requireAdmin are
// referenced here only to confirm they are exported (type-level proof).
void requireAuth; void requireAdmin;

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("POST /arc/enroll — authorization boundary (real requireAuth + requireAdmin)", () => {
  it("never returns a new credential when the atomic workspace binding refuses an existing node", async () => {
    const query = vi.mocked(pool.query);
    query.mockResolvedValueOnce({ rows: [] } as never);
    const response = await fetch(`${baseUrl}/api/arc/enroll`, {
      method: "POST", headers: { Authorization: `Bearer ${generateToken("hub-admin@kojie.works", true)}`, "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId: "retained-other-workspace-node", forceReenroll: true }),
    });
    expect(response.status).toBe(409);
    expect(await response.json()).not.toHaveProperty("nodeArcSecret");
    const insert = query.mock.calls.findLast(([sql]) => String(sql).includes("RETURNING arc_hmac_secret"));
    expect(String(insert?.[0])).toContain("WHERE wup_node_states.wl_id IS NOT DISTINCT FROM EXCLUDED.wl_id");
  });

  it("does not let a local admin claim cloud workspace membership for enrollment or rotation", async () => {
    const adminToken = generateToken("hub-admin@kojie.works", true);
    for (const forceReenroll of [false, true]) {
      const response = await fetch(`${baseUrl}/api/arc/enroll`, {
        method: "POST", headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId: "retained-pi-1", wlId: "foreign-workspace", forceReenroll }),
      });
      expect(response.status).toBe(401);
    }
  });


  it("D3 — unauthenticated request (no Bearer token) is rejected with 401", async () => {
    const res = await fetch(`${baseUrl}/api/arc/enroll`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ nodeId: "d3-test-node" }),
    });
    expect(res.status, "No Bearer token must return 401 from requireAuth").toBe(401);
  });

  it("D1 — ordinary authenticated user (isAdmin:false) is rejected with 403 from requireAdmin", async () => {
    // An ordinary user has a valid JWT but isAdmin:false.
    // requireAuth passes (valid signature); requireAdmin rejects (not admin).
    const ordinaryToken = generateToken("ordinary-user@example.com", false);

    const res = await fetch(`${baseUrl}/api/arc/enroll`, {
      method:  "POST",
      headers: { Authorization: `Bearer ${ordinaryToken}`, "Content-Type": "application/json" },
      body:    JSON.stringify({ nodeId: "d1-test-node" }),
    });
    expect(res.status, [
      "Ordinary authenticated user (isAdmin:false) must receive 403.",
      "requireAdmin must block non-admins from enrolling Pi nodes or rotating credentials.",
    ].join(" ")).toBe(403);
  });

  it("D2 — admin-authenticated user (isAdmin:true) passes the auth gate", async () => {
    // An admin user has isAdmin:true in their JWT.
    // requireAuth passes; requireAdmin passes; DB write mock returns neutral rows.
    const adminToken = generateToken("hub-admin@kojie.works", true);

    const res = await fetch(`${baseUrl}/api/arc/enroll`, {
      method:  "POST",
      headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
      body:    JSON.stringify({ nodeId: "d2-test-node" }),
    });
    // DB mock returns { rows: [] } so returnedSecret === null → no 409 branch;
    // handler returns 200 with a generated nodeArcSecret.
    expect(res.status, [
      "Admin-authenticated user (isAdmin:true) must pass the requireAdmin gate.",
      "Status must not be 401 or 403.",
    ].join(" ")).toBe(200);

    const body = await res.json() as { ok: boolean; nodeArcSecret?: string };
    expect(body.ok, "Response must be ok:true for admin enroll").toBe(true);
    expect(body.nodeArcSecret, "Admin enrollment must return a nodeArcSecret").toBeDefined();
    expect(typeof body.nodeArcSecret, "nodeArcSecret must be a string").toBe("string");
    expect((body.nodeArcSecret ?? "").length, "nodeArcSecret must be 64-char hex").toBe(64);
  });

  it("D1b — forceReenroll by ordinary user is also rejected (403) — credential theft prevented", async () => {
    // An attacker who gains an ordinary account must not be able to rotate
    // an enrolled Pi's credential, receive the new secret, and forge certs.
    const ordinaryToken = generateToken("attacker@example.com", false);

    const res = await fetch(`${baseUrl}/api/arc/enroll`, {
      method:  "POST",
      headers: { Authorization: `Bearer ${ordinaryToken}`, "Content-Type": "application/json" },
      body:    JSON.stringify({ nodeId: "victim-pi-node", forceReenroll: true }),
    });
    expect(res.status, [
      "forceReenroll by a non-admin must also return 403.",
      "The requireAdmin gate fires before the forceReenroll flag is read.",
    ].join(" ")).toBe(403);
  });
});
