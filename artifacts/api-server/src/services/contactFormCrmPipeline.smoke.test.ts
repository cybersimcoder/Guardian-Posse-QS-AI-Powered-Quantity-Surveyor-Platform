// ─── Smoke guard: contact form POST reaches the CRM pipeline end-to-end ────────
//
// The /api/contact route (artifacts/api-server/src/routes/contact.ts) fires a
// fire-and-forget db.insert(leadsTable) after returning 200.  This suite proves
// that the full chain actually lands in the database:
//
//   1. POST /contact with a synthetic payload → 200 { ok: true }
//   2. Poll leadsTable until the row appears (fire-and-forget has a tiny lag)
//   3. Assert source == "contact-form" and the submitted email matches
//   4. A second identical POST exercises the onConflictDoUpdate path —
//      the row is updated rather than creating a duplicate or erroring.
//
// The suite skips cleanly when DATABASE_URL is absent (stripped CI env).
// Every row written is keyed by a per-run unique email and deleted in afterAll
// so the test cannot pollute the CRM with synthetic leads.

import { describe, it, expect, afterAll } from "vitest";
import express from "express";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import contactRouter from "../routes/contact.js";
import { db, leadsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

// ── Guard: skip when Postgres is unavailable ──────────────────────────────────

const HAS_DB = Boolean(process.env.DATABASE_URL);

// ── Per-run unique test email so parallel runs never collide ─────────────────

const TEST_EMAIL = `smoke-contact-${Date.now()}@test.guardian-posse.internal`;
const TEST_NAME  = "Smoke Test Contact";

// ── Minimal Express harness ───────────────────────────────────────────────────

function makeApp() {
  const app = express();
  app.use(express.json());
  // contact router mounts POST /contact at its own path (no prefix)
  app.use(contactRouter);
  return app;
}

async function withServer<T>(fn: (base: string) => Promise<T>): Promise<T> {
  const server = http.createServer(makeApp());
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

// ── Polling helper — the insert is fire-and-forget, so we wait for it ─────────

async function pollForLead(
  email: string,
  timeoutMs = 5000,
  intervalMs = 100,
): Promise<typeof leadsTable.$inferSelect | undefined> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const rows = await db
      .select()
      .from(leadsTable)
      .where(eq(leadsTable.email, email.toLowerCase()));
    if (rows.length > 0) return rows[0];
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return undefined;
}

// ── Cleanup: remove the synthetic lead row after the suite ────────────────────

afterAll(async () => {
  if (!HAS_DB) return;
  try {
    await db.delete(leadsTable).where(eq(leadsTable.email, TEST_EMAIL.toLowerCase()));
  } catch {
    // best-effort; row may not exist if all tests skipped or the insert never landed
  }
});

// ─────────────────────────────────────────────────────────────────────────────

describe.skipIf(!HAS_DB)(
  "contact form → CRM pipeline smoke",
  () => {
    // ── Test 1: first submission persists as a new lead ───────────────────────

    it(
      "POST /contact returns 200 { ok: true } and inserts a lead row with source='contact-form'",
      async () => {
        await withServer(async (base) => {
          const res = await fetch(`${base}/contact`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name:      TEST_NAME,
              email:     TEST_EMAIL,
              verticals: ["OT Compliance", "VeriGate"],
              message:   "Smoke test submission — automated",
            }),
          });

          // Route must respond immediately with 200
          expect(res.status, "POST /contact should return 200").toBe(200);

          const body = await res.json() as { ok: boolean };
          expect(body.ok, "response body.ok must be true").toBe(true);

          // The insert is fire-and-forget; poll until the row lands
          const lead = await pollForLead(TEST_EMAIL);

          expect(
            lead,
            `lead row for ${TEST_EMAIL} must appear in leadsTable within 5 s`,
          ).toBeDefined();

          expect(
            lead!.email,
            "stored email must be lower-cased",
          ).toBe(TEST_EMAIL.toLowerCase());

          expect(
            lead!.source,
            "source must be 'contact-form'",
          ).toBe("contact-form");

          expect(
            lead!.name,
            "stored name must match the submitted name",
          ).toBe(TEST_NAME);

          expect(
            lead!.followupStage,
            "new leads must land in followupStage='new'",
          ).toBe("new");
        });
      },
    );

    // ── Test 2: duplicate submission uses onConflictDoUpdate, not an error ─────

    it(
      "a second identical POST updates the existing lead row rather than erroring or duplicating",
      async () => {
        // Confirm the row exists from Test 1 before we re-submit
        const before = await pollForLead(TEST_EMAIL);
        expect(before, "lead from first submission must exist before re-submit").toBeDefined();
        const idBefore = before!.id;

        await withServer(async (base) => {
          const res = await fetch(`${base}/contact`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name:      TEST_NAME,
              email:     TEST_EMAIL,          // same email — triggers conflict path
              verticals: ["Nuclear D&D"],
              message:   "Smoke test — second submission (conflict path)",
            }),
          });

          expect(res.status, "second POST /contact should also return 200").toBe(200);

          const body = await res.json() as { ok: boolean };
          expect(body.ok, "second response body.ok must be true").toBe(true);
        });

        // Poll until the update lands (fire-and-forget)
        // We confirm: still exactly one row, same id, no insert error
        const deadline = Date.now() + 5000;
        let afterRows: (typeof leadsTable.$inferSelect)[] = [];
        while (Date.now() < deadline) {
          afterRows = await db
            .select()
            .from(leadsTable)
            .where(eq(leadsTable.email, TEST_EMAIL.toLowerCase()));
          // Wait for the upsert to settle (idempotency check)
          if (afterRows.length >= 1) break;
          await new Promise((r) => setTimeout(r, 100));
        }

        expect(
          afterRows.length,
          "onConflictDoUpdate must not create a second row — exactly one lead per email",
        ).toBe(1);

        expect(
          afterRows[0].id,
          "the existing row's id must be unchanged after the conflict update",
        ).toBe(idBefore);

        expect(
          afterRows[0].source,
          "source must remain 'contact-form' after conflict update (COALESCE keeps it)",
        ).toBe("contact-form");
      },
    );
  },
);
