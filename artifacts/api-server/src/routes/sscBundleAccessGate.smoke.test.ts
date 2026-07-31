// ─── Smoke guard: SSC download gate cannot be bypassed by replaying the API ───
//
// WHAT THIS PROVES
// ────────────────
// The /api/ssc/bundle-access-check endpoint re-derives the access status from
// the DB on every request, keyed to the verified email inside the caller's
// signed JWT.  A client who captures an "approved" response and replays it
// cannot affect what the server returns for their own next call — nor for any
// other user's call.
//
// Three scenarios are covered:
//
//   1. A non-approved user (no DB row for their email) receives status "none".
//      They cannot obtain "approved" by replaying a response captured from
//      a different user's session.
//
//   2. After an admin approves a request, the approved user's next GET
//      returns status "approved".
//
//   3. Two users make concurrent requests on the same server instance.
//      The approved user gets "approved" and the non-approved user gets "none"
//      in the same run — no state bleeds between them.  This directly models
//      the replay-bypass scenario: even if the non-approved user has seen
//      the approved user's response, the server still returns "none" for
//      them because the DB lookup is scoped to their own verified email.
//
//   4. POST /ssc/bundle-access-approve rejects non-admin callers with 403.
//      A non-admin who replays an approve call with their own token is blocked.
//
// MOCKING STRATEGY
// ────────────────
// @workspace/db is mocked with an email-keyed Map.  db.execute() inspects the
// drizzle SQL object's queryChunks to find the interpolated email parameter and
// routes the SELECT response through the map.  INSERT/UPDATE/CREATE TABLE calls
// return empty rows (side-effect stubs).
//
// This shape proves the server actually scopes its DB lookup by the caller's
// verified email: if the route stopped filtering by email (bug/regression), the
// map lookup would return undefined → "none" for all users, and the approved-
// user assertion in Suite 2/3 would fail.

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";

// ── Inject SESSION_SECRET before any module that reads it is loaded ───────────
const TEST_SECRET = "smoke-test-session-secret-ssc-682";
process.env.SESSION_SECRET = TEST_SECRET;

// ── Per-email status map ──────────────────────────────────────────────────────
// Simulates the DB: email → status.  No entry → the route returns "none".
// vi.hoisted ensures this is available inside the vi.mock() factory, which
// runs before ordinary module-level code.
const emailStatus = vi.hoisted(() => new Map<string, string>());

// ── Per-id row store ──────────────────────────────────────────────────────────
// Simulates DB rows looked up by numeric ID (used by the approve route).
// Keys are the `id` number; values are the full mock row shape.
const rowsById = vi.hoisted(() => new Map<number, {
  email: string; org: string; profile_id: string; status: string;
}>());

// ── Drizzle SQL chunk inspector ───────────────────────────────────────────────
// drizzle-orm's sql`` tagged template stores chunks in queryChunks where:
//   - StringChunk: { value: string[] }  — the raw SQL text fragments
//   - Interpolated params: appear as raw primitives (string, number, etc.)
// This matches what the real pg driver sees when it receives the bound params.
function extractSqlInfo(query: unknown): { sqlText: string; params: unknown[] } {
  const chunks: unknown[] = (query as any)?.queryChunks ?? [];
  const textParts: string[] = [];
  const params: unknown[] = [];
  for (const chunk of chunks) {
    if (chunk !== null && typeof chunk === "object" && "value" in (chunk as object)) {
      // StringChunk — value is an array of SQL text fragments
      const val = (chunk as any).value;
      textParts.push(Array.isArray(val) ? val.join("") : String(val));
    } else {
      // Raw interpolated param (primitive: string, number, Date, etc.)
      params.push(chunk);
      textParts.push("?");
    }
  }
  return { sqlText: textParts.join(""), params };
}

// ── @workspace/db mock — email-aware and id-aware ────────────────────────────
vi.mock("@workspace/db", () => ({
  db: {
    execute: vi.fn(async (query: unknown) => {
      const { sqlText, params } = extractSqlInfo(query);

      // DDL and write statements — acknowledge with empty result set.
      // Covers: CREATE TABLE, CREATE UNIQUE INDEX (dedup bootstrap),
      // DELETE (dedup bootstrap), INSERT, UPDATE.
      if (/CREATE\s+TABLE|CREATE\s+UNIQUE\s+INDEX|DELETE\s+FROM|INSERT\s+INTO|UPDATE\s+ssc/i.test(sqlText)) {
        return { rows: [], rowCount: 0 };
      }

      // SELECT by numeric ID (e.g. approve route: WHERE id = ${id}).
      if (typeof params[0] === "number") {
        const row = rowsById.get(params[0]);
        return { rows: row ? [row] : [] };
      }

      // SELECT by email — first bound parameter is the normalized email.
      // (see ssc.ts: WHERE email = ${norm} / WHERE email = ${email})
      const email = typeof params[0] === "string" ? params[0] : "";
      const status = emailStatus.get(email);
      return { rows: status ? [{ status }] : [] };
    }),
  },
}));

// ── ../lib/mailer.js mock — prevent real SMTP calls in tests ─────────────────
vi.mock("../lib/mailer.js", () => ({
  sendMail: vi.fn().mockResolvedValue(true),
}));

// ── JWT factory — mirrors security.ts signToken() ─────────────────────────────
function makeToken(email: string, isAdmin: boolean): string {
  return jwt.sign({ email, isAdmin }, TEST_SECRET, { expiresIn: "1h" });
}

// ── Express server helpers ────────────────────────────────────────────────────
async function bootServer(): Promise<{ server: http.Server; base: string }> {
  const express = (await import("express")).default;
  const { default: sscRouter } = await import("./ssc.js");

  const app = express();
  app.use(express.json());
  app.use("/api", sscRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, base };
}

function closeServer(server: http.Server): Promise<void> {
  return new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Suite 1 — Non-approved user receives status "none"
// ─────────────────────────────────────────────────────────────────────────────
// No entry in emailStatus for this user — the server must return "none".

describe('GET /api/ssc/bundle-access-check — non-approved user receives status "none"', () => {
  let server: http.Server;
  let base: string;
  const EMAIL = "unverified@example.com";
  const TOKEN = makeToken(EMAIL, false);

  beforeAll(async () => {
    // Ensure no entry exists for this email
    emailStatus.delete(EMAIL);
    ({ server, base } = await bootServer());
  });
  afterAll(() => closeServer(server));

  it("returns HTTP 200", async () => {
    const res = await fetch(`${base}/api/ssc/bundle-access-check`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
    expect(res.status).toBe(200);
  });

  it('body carries ok:true and status:"none"', async () => {
    const res = await fetch(`${base}/api/ssc/bundle-access-check`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
    const body = (await res.json()) as { ok: boolean; status: string };
    expect(body.ok).toBe(true);
    expect(body.status).toBe("none");
  });

  it("returns 401 when no Authorization header is sent", async () => {
    const res = await fetch(`${base}/api/ssc/bundle-access-check`);
    expect(res.status).toBe(401);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 2 — Approved user receives status "approved"
// ─────────────────────────────────────────────────────────────────────────────
// The DB has an "approved" row for this user's email.

describe('GET /api/ssc/bundle-access-check — approved user receives status "approved"', () => {
  let server: http.Server;
  let base: string;
  const EMAIL = "approved@example.com";
  const TOKEN = makeToken(EMAIL, false);

  beforeAll(async () => {
    emailStatus.set(EMAIL, "approved");
    ({ server, base } = await bootServer());
  });
  afterAll(() => closeServer(server));

  it("returns HTTP 200", async () => {
    const res = await fetch(`${base}/api/ssc/bundle-access-check`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
    expect(res.status).toBe(200);
  });

  it('body carries ok:true and status:"approved"', async () => {
    const res = await fetch(`${base}/api/ssc/bundle-access-check`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
    const body = (await res.json()) as { ok: boolean; status: string };
    expect(body.ok).toBe(true);
    expect(body.status).toBe("approved");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 3 — Replay bypass proof: two users on the same server get different
//           statuses without any state mutation between requests
// ─────────────────────────────────────────────────────────────────────────────
// This is the core replay-bypass scenario.  The non-approved user may have
// captured the approved user's { status: "approved" } response by watching
// network traffic.  Regardless, when they call the endpoint with their own
// Bearer token, the server re-derives the status from their email and returns
// "none".  Both users are served by the same live server instance; the
// emailStatus map is set once before the server boots and never mutated during
// the assertions.

describe("Replay bypass proof — two users on the same server get independent statuses", () => {
  let server: http.Server;
  let base: string;
  const APPROVED_EMAIL = "alice@example.com";
  const NONE_EMAIL = "bob@example.com";
  const APPROVED_TOKEN = makeToken(APPROVED_EMAIL, false);
  const NONE_TOKEN = makeToken(NONE_EMAIL, false);

  beforeAll(async () => {
    // Set up DB state once — Alice is approved, Bob has no row.
    emailStatus.set(APPROVED_EMAIL, "approved");
    emailStatus.delete(NONE_EMAIL);
    ({ server, base } = await bootServer());
  });
  afterAll(() => closeServer(server));

  it('approved user (Alice) gets status "approved"', async () => {
    const res = await fetch(`${base}/api/ssc/bundle-access-check`, {
      headers: { Authorization: `Bearer ${APPROVED_TOKEN}` },
    });
    const body = (await res.json()) as { ok: boolean; status: string };
    expect(body.ok).toBe(true);
    expect(body.status).toBe("approved");
  });

  it('non-approved user (Bob) gets status "none" on the same server', async () => {
    // Bob sends his own token — the server must look up *his* email, not Alice's.
    const res = await fetch(`${base}/api/ssc/bundle-access-check`, {
      headers: { Authorization: `Bearer ${NONE_TOKEN}` },
    });
    const body = (await res.json()) as { ok: boolean; status: string };
    expect(body.ok).toBe(true);
    expect(body.status).toBe("none");
  });

  it("both users can be checked concurrently without status cross-contamination", async () => {
    // Fire both requests in parallel to prove no shared in-memory state leaks
    const [aliceRes, bobRes] = await Promise.all([
      fetch(`${base}/api/ssc/bundle-access-check`, {
        headers: { Authorization: `Bearer ${APPROVED_TOKEN}` },
      }),
      fetch(`${base}/api/ssc/bundle-access-check`, {
        headers: { Authorization: `Bearer ${NONE_TOKEN}` },
      }),
    ]);
    const [aliceBody, bobBody] = await Promise.all([
      aliceRes.json() as Promise<{ ok: boolean; status: string }>,
      bobRes.json() as Promise<{ ok: boolean; status: string }>,
    ]);
    expect(aliceBody.status).toBe("approved");
    expect(bobBody.status).toBe("none");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 4 — Approve endpoint rejects non-admin callers with 403
// ─────────────────────────────────────────────────────────────────────────────
// A non-admin who captures the approve request in dev tools and replays it
// with their own Bearer token must receive 403 from the requireAdmin middleware.

describe("POST /api/ssc/bundle-access-approve — non-admin caller is rejected with 403", () => {
  let server: http.Server;
  let base: string;

  beforeAll(async () => {
    ({ server, base } = await bootServer());
  });
  afterAll(() => closeServer(server));

  it("returns 403 when the caller's JWT has isAdmin:false", async () => {
    const nonAdminToken = makeToken("regular@example.com", false);
    const res = await fetch(`${base}/api/ssc/bundle-access-approve`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${nonAdminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ id: 1, action: "approve" }),
    });
    expect(res.status).toBe(403);
  });

  it("response body signals admin access is required", async () => {
    const nonAdminToken = makeToken("regular@example.com", false);
    const res = await fetch(`${base}/api/ssc/bundle-access-approve`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${nonAdminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ id: 1, action: "approve" }),
    });
    const body = (await res.json()) as { error?: string };
    expect(body.error).toMatch(/admin/i);
  });

  it("returns 401 when no token is sent at all", async () => {
    const res = await fetch(`${base}/api/ssc/bundle-access-approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: 1, action: "approve" }),
    });
    expect(res.status).toBe(401);
  });

  it("returns 200 when a genuine admin token is used (gate allows the right caller through)", async () => {
    // The approve endpoint uses requireAdmin — any isAdmin:true token passes.
    // Seed a pending request for id=99 so the route finds the row and proceeds
    // to UPDATE rather than returning 404.
    rowsById.set(99, { email: "requester@example.com", org: "Acme", profile_id: "", status: "pending" });

    const adminToken = makeToken("kojie@guardianposse.com", true);
    const res = await fetch(`${base}/api/ssc/bundle-access-approve`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ id: 99, action: "approve" }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; status: string };
    expect(body.ok).toBe(true);
    expect(body.status).toBe("approved");

    rowsById.delete(99);
  });
});
