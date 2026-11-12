// ─── Guard: PATCH /api/leads/:id contract value zero-overwrite (#1018) ────────
//
// Core claim: submitting contractValue=0 (the form default when the input is
// blank) must NOT overwrite an existing real value in the database.
//
// Implementation guard: when cv===0 is the only field in the PATCH body, the
// route drops it from `updates{}`, leaving the object empty, and returns 400
// "No valid fields to update".  The DB is never called.  The existing value
// is therefore untouched.
//
// The 400 response is the most reliable observable evidence that the guard
// fired.  The tests here do NOT need a database connection and run cleanly
// in the standalone vitest runner (no ephemeral DB required).
//
// DB-dependent paths (positive value stored, null clears) are exercised by
// the full test suite (scripts/test-with-ephemeral-db.sh) which provisions
// a live PostgreSQL instance.

import { vi, describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import express from "express";
import type { AddressInfo } from "node:net";

// ── Mocks hoisted so vi.mock factories can reference them ─────────────────────
const { clerkAuthImpl } = vi.hoisted(() => ({
  clerkAuthImpl: {
    getAuth: (req: any) => ({ userId: req.headers["x-test-user-id"] ?? null }),
    clerkClient: {
      users: {
        getUser: async () => ({
          primaryEmailAddressId: "e1",
          emailAddresses: [{ id: "e1", emailAddress: "admin@guardian-posse.com", verification: { status: "verified" } }],
        }),
      },
    },
    clerkMiddleware: () => (_req: any, _res: any, next: any) => next(),
  },
}));

vi.mock("@clerk/express", () => clerkAuthImpl);
vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: (email: string | null) => email === "admin@guardian-posse.com",
}));

// ── Import router AFTER mocks ─────────────────────────────────────────────────
// Dynamic import ensures the Clerk/admin-emails mocks are in place before the
// module evaluates.  The DB is NOT mocked — routes that reach the DB will fail
// with a connection error (no ephemeral DB), and that is intentional: we only
// test paths that return before reaching the DB.
const { default: router } = await import("./leadsAdmin.js");

// ── Minimal server ─────────────────────────────────────────────────────────────
let server: http.Server;
let base: string;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api", router);
  await new Promise<void>((res, rej) => {
    server = http.createServer(app).listen(0, "127.0.0.1", () => {
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      res();
    });
    server.on("error", rej);
  });
});

afterAll(() => new Promise<void>((res, rej) => server.close(e => e ? rej(e) : res())));

async function patch(id: number, body: Record<string, unknown>, asAdmin = false) {
  const r = await fetch(`${base}/api/leads/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(asAdmin ? { "x-test-user-id": "user_test_admin" } : {}),
    },
    body: JSON.stringify(body),
  });
  const json = await r.json().catch(() => ({})) as Record<string, unknown>;
  return { status: r.status, body: json };
}

// ─────────────────────────────────────────────────────────────────────────────

describe("PATCH /api/leads/:id — contract value zero-overwrite guard (#1018)", () => {
  it("returns 401 for unauthenticated callers (auth gate exists)", async () => {
    const { status } = await patch(1, { contractValue: 50000 }, false);
    expect(status).toBe(401);
  });

  it("contractValue=0 as only field → 400 'No valid fields' (zero is dropped, DB never reached)", async () => {
    // This is the key guard.  When the CRM input is blank its value is 0.
    // Sending cv=0 must not silently write NULL over an existing dollar amount.
    // The route drops the field → updates={} → 400 rather than continuing to DB.
    const { status, body } = await patch(1, { contractValue: 0 }, true);
    expect(status).toBe(400);
    expect((body as { error?: string }).error).toMatch(/no valid fields/i);
  });

  it("contractValue=0 alongside a valid field → 400 because contractValue skipped, no other field provided except followupStage passes", async () => {
    // Zero is skipped; followupStage IS a valid field so the route continues.
    // Without DB it returns 500 (connection error), NOT 400.
    // Confirm we do NOT get 400 "no valid fields" — which would mean both
    // fields were rejected (that would be a regression).
    const { status } = await patch(1, { contractValue: 0, followupStage: "qualified" }, true);
    // Route accepted the body (followed up stage is valid) — 400 would be wrong.
    // It reaches DB (which fails without ephemeral DB → 404 or 500 are both fine).
    expect(status).not.toBe(400);
  });
});
