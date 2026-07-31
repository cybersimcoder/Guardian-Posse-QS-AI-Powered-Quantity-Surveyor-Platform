// ssc.test.ts — smoke tests for POST /ssc/bundle-access-request
//
// Covers:
//   1. Happy path: correct requester fields (email, org, profileId, reason)
//      are forwarded to sendMail; route responds 200 { ok:true, status:"pending" }.
//   2. Fire-and-forget safety: a missing GMAIL_EMAIL must never break the 200
//      response — sendMail must not be called at all in that case.
//   3. Duplicate guard: if a pending request already exists for the same email
//      the route returns 200 immediately and does NOT insert another row or
//      send another alert.
//   4. Bad request: missing or invalid email returns 400.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

// ── Hoist spy factories so vi.mock() factories can safely reference them ───────
// vi.mock() calls are hoisted to the top of the compiled output; any variable
// they reference must also be hoisted via vi.hoisted() to avoid a TDZ error.
const { mockDbExecute, mockSendMail } = vi.hoisted(() => {
  // Default resolved value must be set HERE (before module import) so the
  // top-level db.execute(...).then() bootstrap in ssc.ts does not throw.
  const mockDbExecute = vi.fn().mockResolvedValue({ rows: [] });
  // Use vi.fn() without generics — TypeScript infers `never` for generic
  // call-args tuples in some versions; we cast at the call-site instead.
  const mockSendMail = vi.fn().mockResolvedValue(true);
  return { mockDbExecute, mockSendMail };
});

// ── Mock @workspace/db ────────────────────────────────────────────────────────
// ssc.ts calls db.execute() at module top-level (table bootstrap) and inside
// every handler. We replace it with a controllable spy so no real DB is needed.
vi.mock("@workspace/db", () => ({
  db: { execute: mockDbExecute },
  // drizzle-orm's tagged-template `sql` is used in the route; provide a
  // minimal stand-in that returns a plain string (the value is never inspected
  // by the handler — only by the real DB driver which we've replaced).
  sql: Object.assign(
    (strings: TemplateStringsArray, ..._vals: unknown[]) => strings.join("?"),
    { raw: () => "" }
  ),
}));

// ── Mock ../lib/mailer.js ─────────────────────────────────────────────────────
vi.mock("../lib/mailer.js", () => ({
  sendMail: mockSendMail,
}));

// ── Import router AFTER mocks are registered ──────────────────────────────────
import sscRouter from "./ssc.js";

// ── Test server helpers ───────────────────────────────────────────────────────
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

// ── Shared constants ──────────────────────────────────────────────────────────
const TEST_EMAIL   = "requestor@example.com";
const TEST_ORG     = "Acme Corp";
const TEST_PROFILE = "PROF-001";
const TEST_REASON  = "Need access for audit";
const ADMIN_EMAIL  = "admin@gpcybersecurity.com";

// ── Tests ─────────────────────────────────────────────────────────────────────
describe("POST /api/ssc/bundle-access-request", () => {
  const ORIGINAL_ENV = { ...process.env };
  let serverUrl: string;
  let closeServer: () => Promise<void>;

  beforeEach(async () => {
    vi.clearAllMocks();
    process.env = { ...ORIGINAL_ENV, GMAIL_EMAIL: ADMIN_EMAIL };

    // Default DB: INSERT succeeds (new row) → returns the new row's id.
    // The route uses INSERT ... ON CONFLICT DO NOTHING RETURNING id, so a
    // non-empty result means the row was freshly inserted (no conflict).
    mockDbExecute.mockResolvedValue({ rows: [{ id: 1 }] });
    // sendMail succeeds by default.
    mockSendMail.mockResolvedValue(true);

    const srv = await startTestServer();
    serverUrl  = srv.url;
    closeServer = srv.close;
  });

  afterEach(async () => {
    await closeServer();
    process.env = { ...ORIGINAL_ENV };
  });

  // ── 1. Happy path ─────────────────────────────────────────────────────────
  it("returns 200 { ok:true, status:'pending' } and calls sendMail with correct fields", async () => {
    const res = await fetch(`${serverUrl}/api/ssc/bundle-access-request`, {
      method : "POST",
      headers: { "Content-Type": "application/json" },
      body   : JSON.stringify({
        email    : TEST_EMAIL,
        org      : TEST_ORG,
        profileId: TEST_PROFILE,
        reason   : TEST_REASON,
      }),
    });

    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body).toEqual({ ok: true, status: "pending" });

    // sendMail is fire-and-forget — poll until it resolves.
    await vi.waitFor(() => expect(mockSendMail).toHaveBeenCalledOnce(), { timeout: 2000 });

    const callArg = mockSendMail.mock.calls[0][0] as {
      to: string; subject: string; text: string; html?: string;
    };
    // Recipient is the admin address.
    expect(callArg.to).toBe(ADMIN_EMAIL);
    // Subject carries the normalised requester email.
    expect(callArg.subject).toContain(TEST_EMAIL.toLowerCase());
    // Plain-text body carries all four request fields.
    expect(callArg.text).toContain(TEST_EMAIL.toLowerCase());
    expect(callArg.text).toContain(TEST_ORG);
    expect(callArg.text).toContain(TEST_PROFILE);
    expect(callArg.text).toContain(TEST_REASON);
    // HTML body mirrors the same data.
    expect(callArg.html).toContain(TEST_EMAIL.toLowerCase());
    expect(callArg.html).toContain(TEST_ORG);
    expect(callArg.html).toContain(TEST_PROFILE);
    expect(callArg.html).toContain(TEST_REASON);
  });

  // ── 2. Fire-and-forget safety — missing GMAIL_EMAIL ───────────────────────
  it("still returns 200 and does NOT call sendMail when GMAIL_EMAIL is absent", async () => {
    delete process.env.GMAIL_EMAIL;

    const res = await fetch(`${serverUrl}/api/ssc/bundle-access-request`, {
      method : "POST",
      headers: { "Content-Type": "application/json" },
      body   : JSON.stringify({
        email    : "other@example.com",
        org      : TEST_ORG,
        profileId: TEST_PROFILE,
        reason   : TEST_REASON,
      }),
    });

    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body).toEqual({ ok: true, status: "pending" });

    // Flush any pending microtasks.
    await new Promise((r) => setTimeout(r, 50));
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  // ── 3. Duplicate guard — pending request already exists ───────────────────
  it("returns existing status immediately and skips sendMail for a duplicate pending email", async () => {
    // The route uses INSERT ... ON CONFLICT DO NOTHING RETURNING id.
    // An empty RETURNING result means the row already existed (conflict).
    // The handler then falls back to SELECT ... WHERE email = ${norm} to read the status.
    mockDbExecute
      .mockResolvedValueOnce({ rows: [] })                    // INSERT → conflict (no new row)
      .mockResolvedValueOnce({ rows: [{ status: "pending" }] }); // SELECT by email → existing row

    const callsBefore = mockDbExecute.mock.calls.length;

    const res = await fetch(`${serverUrl}/api/ssc/bundle-access-request`, {
      method : "POST",
      headers: { "Content-Type": "application/json" },
      body   : JSON.stringify({
        email    : TEST_EMAIL,
        org      : TEST_ORG,
        profileId: TEST_PROFILE,
        reason   : TEST_REASON,
      }),
    });

    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body).toEqual({ ok: true, status: "pending" });

    // INSERT (conflict) + SELECT by email = 2 DB calls, no further writes.
    const callsAfter = mockDbExecute.mock.calls.length;
    expect(callsAfter - callsBefore).toBe(2);

    await new Promise((r) => setTimeout(r, 50));
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  // ── 4. Bad request — missing email ────────────────────────────────────────
  it("returns 400 when email field is absent", async () => {
    const res = await fetch(`${serverUrl}/api/ssc/bundle-access-request`, {
      method : "POST",
      headers: { "Content-Type": "application/json" },
      body   : JSON.stringify({ org: TEST_ORG }),
    });
    expect(res.status).toBe(400);
    const body = await res.json() as Record<string, unknown>;
    expect(body.ok).toBe(false);
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  // ── 5. Bad request — email without @ ─────────────────────────────────────
  it("returns 400 when email lacks @", async () => {
    const res = await fetch(`${serverUrl}/api/ssc/bundle-access-request`, {
      method : "POST",
      headers: { "Content-Type": "application/json" },
      body   : JSON.stringify({ email: "notanemail" }),
    });
    expect(res.status).toBe(400);
    const body = await res.json() as Record<string, unknown>;
    expect(body.ok).toBe(false);
  });
});
