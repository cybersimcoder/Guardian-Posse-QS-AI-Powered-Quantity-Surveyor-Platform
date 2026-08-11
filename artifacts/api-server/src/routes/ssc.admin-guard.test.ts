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

import { describe, it, expect, beforeAll } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import { generateToken } from "../middleware/security.js";
import sscRouter, { sscTableReady } from "./ssc.js";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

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

  // Await the runtime table bootstrap before any test seeds or queries the table.
  beforeAll(async () => { await sscTableReady; });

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

  // ── GET /ssc/bundle-access-check — email-scope isolation ────────────────────
  //
  // The endpoint must always use req.verifiedEmail (from the JWT) to look up
  // status. Any email value supplied by the caller via query-string or request
  // body must be silently ignored.

  describe("GET /api/ssc/bundle-access-check — scoped to signed-in user only", () => {
    // user A has no access request; user B has an approved request seeded
    // directly in the DB before the call.
    const userAEmail = "ssc-scope-user-a@example.com";
    const userBEmail = "ssc-scope-user-b@example.com";
    const tokenA     = generateToken(userAEmail, false);

    it("returns user A's own status (none) even when query-string email claims to be user B (approved)", async () => {
      const { url, close } = await startTestServer();
      try {
        // Seed an approved row for user B so the endpoint would return
        // "approved" if it used the caller-supplied email.
        await db.execute(sql`
          INSERT INTO ssc_bundle_access_requests (email, org, profile_id, reason, status)
          VALUES (${userBEmail}, '', '', '', 'approved')
          ON CONFLICT DO NOTHING
        `);

        // Sign in as A; supply B's email in the query string.
        const res = await fetch(
          `${url}/api/ssc/bundle-access-check?email=${encodeURIComponent(userBEmail)}`,
          { headers: { Authorization: `Bearer ${tokenA}` } },
        );
        expect(res.status).toBe(200);
        const body = await res.json() as { ok: boolean; status: string };
        expect(body.ok).toBe(true);
        // Must reflect A's status (none), not B's (approved).
        expect(body.status).toBe("none");
        expect(body.status).not.toBe("approved");
      } finally {
        // Clean up seeded row so other test runs stay isolated.
        await db.execute(sql`
          DELETE FROM ssc_bundle_access_requests WHERE email = ${userBEmail}
        `);
        await close();
      }
    });

    it("returns user A's own status (none) even when an X-Override-Email header claims to be user B (approved)", async () => {
      const { url, close } = await startTestServer();
      try {
        // Seed approved row for B again (previous test deleted it).
        await db.execute(sql`
          INSERT INTO ssc_bundle_access_requests (email, org, profile_id, reason, status)
          VALUES (${userBEmail}, '', '', '', 'approved')
          ON CONFLICT DO NOTHING
        `);

        // Sign in as A; supply B's email via a custom override header that a
        // client might send hoping to elevate the lookup to a different account.
        const res = await fetch(`${url}/api/ssc/bundle-access-check`, {
          headers: {
            Authorization: `Bearer ${tokenA}`,
            "X-Override-Email": userBEmail,
          },
        });
        expect(res.status).toBe(200);
        const body = await res.json() as { ok: boolean; status: string };
        expect(body.ok).toBe(true);
        // Must still reflect A's status (none), not B's (approved).
        expect(body.status).toBe("none");
        expect(body.status).not.toBe("approved");
      } finally {
        await db.execute(sql`
          DELETE FROM ssc_bundle_access_requests WHERE email = ${userBEmail}
        `);
        await close();
      }
    });

    it("returns the correct status when A does have an approved request (control: scoping works for the positive case)", async () => {
      const { url, close } = await startTestServer();
      try {
        // Seed an approved row for user A.
        await db.execute(sql`
          INSERT INTO ssc_bundle_access_requests (email, org, profile_id, reason, status)
          VALUES (${userAEmail}, '', '', '', 'approved')
          ON CONFLICT DO NOTHING
        `);

        const res = await fetch(`${url}/api/ssc/bundle-access-check`, {
          headers: { Authorization: `Bearer ${tokenA}` },
        });
        expect(res.status).toBe(200);
        const body = await res.json() as { ok: boolean; status: string };
        expect(body.ok).toBe(true);
        expect(body.status).toBe("approved");
      } finally {
        await db.execute(sql`
          DELETE FROM ssc_bundle_access_requests WHERE email = ${userAEmail}
        `);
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
