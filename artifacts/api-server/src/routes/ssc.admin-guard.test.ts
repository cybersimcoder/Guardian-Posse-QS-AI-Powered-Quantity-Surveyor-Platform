// ─── SSC admin endpoint auth-gate tests ──────────────────────────────────────
//
// Confirms that a signed-in non-admin who guesses the admin URLs receives a
// 403 (not a 200), proving the requireAdmin middleware is wired correctly on:
//   POST /api/ssc/bundle-access-approve
//   GET  /api/ssc/bundle-access-requests
//
// The suite also verifies the 401 path (no token at all) so we know both
// layers of the chain — requireAuth then requireAdmin — are present.
//
// A valid admin is confirmed to reach the handler (they get 400 for a bad
// body rather than 403), which proves the gate itself is not rejecting
// everyone.
//
// Requires DATABASE_URL because the ssc router bootstraps its table at import
// time. If DATABASE_URL is absent the suite skips gracefully rather than
// failing.

import { describe, it, expect } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import { generateToken } from "../middleware/security.js";
import sscRouter from "./ssc.js";

const hasDb = !!process.env.DATABASE_URL;
const describeIfDb = hasDb ? describe : describe.skip;

// ── Shared tokens ─────────────────────────────────────────────────────────────
const adminToken    = generateToken("ssc-test-admin@example.com",    true);
const nonAdminToken = generateToken("ssc-test-nonadmin@example.com", false);

// ── Minimal test server ───────────────────────────────────────────────────────
function startTestServer(): Promise<{ url: string; close: () => Promise<void> }> {
  const app = express();
  app.use(express.json());
  app.use("/api", sscRouter);
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((res) => server.close(() => res())),
      });
    });
  });
}

// ─────────────────────────────────────────────────────────────────────────────

describeIfDb("SSC admin endpoints — auth gating", () => {

  // ── POST /ssc/bundle-access-approve ─────────────────────────────────────────

  describe("POST /api/ssc/bundle-access-approve", () => {
    it("returns 401 when no Authorization header is present", async () => {
      const { url, close } = await startTestServer();
      try {
        const res = await fetch(`${url}/api/ssc/bundle-access-approve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: 1, action: "approve" }),
        });
        expect(res.status).toBe(401);
      } finally {
        await close();
      }
    });

    it("returns 403 for a valid non-admin token", async () => {
      const { url, close } = await startTestServer();
      try {
        const res = await fetch(`${url}/api/ssc/bundle-access-approve`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${nonAdminToken}`,
          },
          body: JSON.stringify({ id: 1, action: "approve" }),
        });
        expect(res.status).toBe(403);
        const body = await res.json() as { error: string };
        expect(body.error).toMatch(/admin/i);
      } finally {
        await close();
      }
    });

    it("returns 401 for a garbage bearer token, not 403 or 500", async () => {
      const { url, close } = await startTestServer();
      try {
        const res = await fetch(`${url}/api/ssc/bundle-access-approve`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer this-is-not-a-real-token",
          },
          body: JSON.stringify({ id: 1, action: "approve" }),
        });
        expect(res.status).toBe(401);
      } finally {
        await close();
      }
    });

    it("returns 401 for an isAdmin:true token signed with the wrong secret (replay attack)", async () => {
      const { url, close } = await startTestServer();
      try {
        // Craft a JWT that claims isAdmin:true but is signed with a different
        // secret — simulating a token forged or stolen from another system.
        const forgotToken = jwt.sign(
          { email: "attacker@example.com", isAdmin: true },
          "this-is-not-the-real-session-secret",
          { expiresIn: "1h" },
        );
        const res = await fetch(`${url}/api/ssc/bundle-access-approve`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${forgotToken}`,
          },
          body: JSON.stringify({ id: 1, action: "approve" }),
        });
        // The server must reject the token at the signature-verification step,
        // not grant admin access because the payload says isAdmin:true.
        expect(res.status).toBe(401);
        expect(res.status).not.toBe(200);
        expect(res.status).not.toBe(403);
      } finally {
        await close();
      }
    });

    it("lets a valid admin reach the handler (400 for bad body, not 403)", async () => {
      const { url, close } = await startTestServer();
      try {
        // Sending an empty body so the handler returns 400 — the point is it
        // does NOT return 403, proving the admin passed the auth gate.
        const res = await fetch(`${url}/api/ssc/bundle-access-approve`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({}),
        });
        expect(res.status).toBe(400);
        expect(res.status).not.toBe(403);
      } finally {
        await close();
      }
    });
  });

  // ── GET /ssc/bundle-access-requests ─────────────────────────────────────────

  describe("GET /api/ssc/bundle-access-requests", () => {
    it("returns 401 when no Authorization header is present", async () => {
      const { url, close } = await startTestServer();
      try {
        const res = await fetch(`${url}/api/ssc/bundle-access-requests`);
        expect(res.status).toBe(401);
      } finally {
        await close();
      }
    });

    it("returns 403 for a valid non-admin token", async () => {
      const { url, close } = await startTestServer();
      try {
        const res = await fetch(`${url}/api/ssc/bundle-access-requests`, {
          headers: { Authorization: `Bearer ${nonAdminToken}` },
        });
        expect(res.status).toBe(403);
        const body = await res.json() as { error: string; signedInAs?: string };
        expect(body.error).toMatch(/admin/i);
        // The middleware should echo back the email for audit transparency.
        expect(body.signedInAs).toBe("ssc-test-nonadmin@example.com");
      } finally {
        await close();
      }
    });

    it("returns 401 for a garbage bearer token, not 403 or 500", async () => {
      const { url, close } = await startTestServer();
      try {
        const res = await fetch(`${url}/api/ssc/bundle-access-requests`, {
          headers: { Authorization: "Bearer not-a-real-token" },
        });
        expect(res.status).toBe(401);
      } finally {
        await close();
      }
    });

    it("lets a valid admin reach the handler (200 with a requests array, not 403)", async () => {
      const { url, close } = await startTestServer();
      try {
        const res = await fetch(`${url}/api/ssc/bundle-access-requests`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        // The handler returns 200 + { ok: true, requests: [...] } for a real
        // admin.  We only assert the gate is open — not the exact list content.
        expect(res.status).toBe(200);
        expect(res.status).not.toBe(403);
        const body = await res.json() as { ok: boolean; requests: unknown[] };
        expect(body.ok).toBe(true);
        expect(Array.isArray(body.requests)).toBe(true);
      } finally {
        await close();
      }
    });
  });
});
