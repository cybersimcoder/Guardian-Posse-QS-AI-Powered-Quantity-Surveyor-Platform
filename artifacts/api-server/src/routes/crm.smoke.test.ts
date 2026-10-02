// ── Smoke guard: /api/crm routes ─────────────────────────────────────────────
//
// Every CRM endpoint requires the verified session JWT while keeping the
// existing shared-workspace read semantics for authenticated users.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { pool } from "@workspace/db";
import { crmRouter } from "./crm.js";
import { generateToken } from "../middleware/security.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/crm", crmRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => {
    server = s;
    baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
    resolve();
  });
  s.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((resolve, reject) =>
    server?.close(e => (e ? reject(e) : resolve())),
  );
});

function verifiedFixtureToken(): string {
  return generateToken("crm-smoke-fixture@example.test", false);
}

function requireEphemeralDatabase(): void {
  if (process.env.EPHEMERAL_DATABASE_TESTS !== "1") {
    throw new Error("CRM write smoke tests require scripts/test-with-ephemeral-db.sh");
  }
}

async function getMeetingFromFreshApp(
  id: number,
  token: string,
): Promise<{ status: number; body: any }> {
  const app = express();
  app.use(express.json());
  app.use("/crm", crmRouter);
  const freshServer = http.createServer(app);
  await new Promise<void>((resolve, reject) => {
    freshServer.once("error", reject);
    freshServer.listen(0, "127.0.0.1", resolve);
  });
  const url = `http://127.0.0.1:${(freshServer.address() as AddressInfo).port}/crm/meetings/${id}`;
  try {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    return { status: response.status, body: await response.json() };
  } finally {
    await new Promise<void>((resolve, reject) =>
      freshServer.close(error => error ? reject(error) : resolve()),
    );
  }
}

async function get(
  path: string,
  headers: Record<string, string> = { Authorization: `Bearer ${verifiedFixtureToken()}` },
): Promise<{ status: number }> {
  await serverReady;
  return { status: (await fetch(`${baseUrl}${path}`, { headers })).status };
}

async function getJson(
  path: string,
  headers: Record<string, string> = { Authorization: `Bearer ${verifiedFixtureToken()}` },
): Promise<{ status: number; body: any }> {
  await serverReady;
  const response = await fetch(`${baseUrl}${path}`, { headers });
  return { status: response.status, body: await response.json() };
}

describe("CRM routes — verified shared-workspace access", () => {
  it("rejects anonymous and caller-claimed identity before reaching CRM handlers", async () => {
    expect((await get("/crm/contacts", {})).status).toBe(401);
    expect((await get("/crm/contacts", { "X-User-Email": "spoofed@example.test" })).status).toBe(401);
  });

  it("GET /crm/contacts → 200 for a valid signed-in fixture", async () => {
    expect((await get("/crm/contacts")).status).toBe(200);
  });

  it("GET /crm/pipeline → 200", async () => {
    expect((await get("/crm/pipeline")).status).toBe(200);
  });

  it("GET /crm/dashboard → 200", async () => {
    expect((await get("/crm/dashboard")).status).toBe(200);
  });

  it("GET /crm/meetings reloads persisted meeting records", async () => {
    const response = await getJson("/crm/meetings");
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
  });

  it.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")(
    "persists and reloads a meeting with its authenticated audit entry",
    async () => {
    requireEphemeralDatabase();
    await serverReady;
    const token = verifiedFixtureToken();
    const headers = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
    const createdResponse = await fetch(`${baseUrl}/crm/meetings`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: "CRM persistence smoke fixture",
        heldAt: "2025-03-04T12:00:00.000Z",
        notes: "Temporary authenticated persistence fixture",
      }),
    });
    expect(createdResponse.status).toBe(201);
    const created = await createdResponse.json();

    try {
      const reloaded = await fetch(`${baseUrl}/crm/meetings/${created.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(reloaded.status).toBe(200);
      const persistedMeeting = await reloaded.json();
      expect(persistedMeeting.title).toBe("CRM persistence smoke fixture");
      expect(persistedMeeting.notes).toBe("Temporary authenticated persistence fixture");

      const patched = await fetch(`${baseUrl}/crm/meetings/${created.id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          notes: null,
          heldAt: "2025-07-08T09:15:00.000Z",
        }),
      });
      expect(patched.status).toBe(200);
      const patchedMeeting = await patched.json();
      expect(patchedMeeting.notes).toBeNull();
      expect(new Date(patchedMeeting.heldAt).toISOString()).toBe("2025-07-08T09:15:00.000Z");

      const afterFreshAppStart = await getMeetingFromFreshApp(created.id, token);
      expect(afterFreshAppStart.status).toBe(200);
      const freshMeeting = afterFreshAppStart.body;
      expect(freshMeeting.notes).toBeNull();
      expect(new Date(freshMeeting.heldAt).toISOString()).toBe("2025-07-08T09:15:00.000Z");

      const audit = await getJson("/crm/audit-trail");
      expect(audit.status).toBe(200);
      expect(audit.body).toEqual(expect.arrayContaining([
        expect.objectContaining({
          action: "meeting.created",
          entityId: created.id,
          actorLabel: "crm-smoke-fixture@example.test",
          sha256Hash: expect.stringMatching(/^sha256:v2:/),
        }),
      ]));
    } finally {
      const deleted = await fetch(`${baseUrl}/crm/meetings/${created.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(deleted.status).toBe(200);
    }
    },
  );

  it.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")(
    "serializes concurrent meeting writes into one audit chain",
    async () => {
    requireEphemeralDatabase();
    await serverReady;
    const token = verifiedFixtureToken();
    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const createdIds: number[] = [];
    try {
      const responses = await Promise.all(
        Array.from({ length: 3 }, (_, index) => fetch(`${baseUrl}/crm/meetings`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            title: `CRM concurrent audit fixture ${suffix}-${index}`,
            heldAt: "2025-03-04T12:00:00.000Z",
          }),
        })),
      );
      expect(responses.map(response => response.status)).toEqual([201, 201, 201]);
      const createdRows = await Promise.all(responses.map(response => response.json()));
      createdIds.push(...createdRows.map(row => row.id));

      const audit = await getJson("/crm/audit-trail?limit=100");
      const writes = audit.body
        .filter((entry: any) => createdIds.includes(entry.entityId) && entry.action === "meeting.created")
        .sort((a: any, b: any) => a.chainPosition - b.chainPosition);
      expect(writes).toHaveLength(3);
      expect(new Set(writes.map((entry: any) => entry.chainPosition)).size).toBe(3);
      for (let index = 1; index < writes.length; index += 1) {
        expect(writes[index].chainPosition).toBe(writes[index - 1].chainPosition + 1);
        expect(writes[index].prevHash).toBe(writes[index - 1].sha256Hash);
      }
    } finally {
      await Promise.all(createdIds.map(id => fetch(`${baseUrl}/crm/meetings/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      })));
    }
    },
  );

  it.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")(
    "rolls back a meeting if its durable audit insert fails",
    async () => {
    requireEphemeralDatabase();
    await serverReady;
    const title = "CRM audit rollback fixture";
    await pool.query(`
      CREATE OR REPLACE FUNCTION crm_test_reject_meeting_audit() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.action = 'meeting.created' AND NEW.payload ->> 'title' = '${title}' THEN
          RAISE EXCEPTION 'intentional disposable CRM audit failure';
        END IF;
        RETURN NEW;
      END;
      $$;
      CREATE TRIGGER crm_test_reject_meeting_audit
      BEFORE INSERT ON crm_audit_log
      FOR EACH ROW EXECUTE FUNCTION crm_test_reject_meeting_audit();
    `);
    try {
      const response = await fetch(`${baseUrl}/crm/meetings`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${verifiedFixtureToken()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title, heldAt: "2025-03-04T12:00:00.000Z" }),
      });
      expect(response.status).toBe(500);

      const meetings = await pool.query("SELECT COUNT(*)::int AS count FROM crm_meetings WHERE title = $1", [title]);
      const audits = await pool.query(
        "SELECT COUNT(*)::int AS count FROM crm_audit_log WHERE action = $1 AND payload ->> 'title' = $2",
        ["meeting.created", title],
      );
      expect(Number(meetings.rows[0]?.count ?? 0)).toBe(0);
      expect(Number(audits.rows[0]?.count ?? 0)).toBe(0);
    } finally {
      await pool.query("DROP TRIGGER IF EXISTS crm_test_reject_meeting_audit ON crm_audit_log");
      await pool.query("DROP FUNCTION IF EXISTS crm_test_reject_meeting_audit()");
    }
    },
  );

  it.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")(
    "atomically audits client invoice create and update paths",
    async () => {
      requireEphemeralDatabase();
      await serverReady;
      const token = verifiedFixtureToken();
      const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
      let contactId: number | undefined;
      let invoiceId: number | undefined;
      try {
        const contactResponse = await fetch(`${baseUrl}/crm/contacts`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            firstName: "CRM",
            lastName: "Invoice Fixture",
            stage: "closed_won",
          }),
        });
        expect(contactResponse.status).toBe(201);
        contactId = (await contactResponse.json()).id;

        const invoiceResponse = await fetch(`${baseUrl}/crm/invoices`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            contactId,
            invoiceNumber: `GP-CRM-SMOKE-${Date.now()}`,
            description: "Temporary audit transaction fixture",
            amount: 125,
          }),
        });
        expect(invoiceResponse.status).toBe(201);
        invoiceId = (await invoiceResponse.json()).id;

        const updateResponse = await fetch(`${baseUrl}/crm/invoices/${invoiceId}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({ status: "sent" }),
        });
        expect(updateResponse.status).toBe(200);

        const clientResponse = await fetch(`${baseUrl}/crm/clients/${contactId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        expect(clientResponse.status).toBe(200);
        const client = await clientResponse.json();
        expect(client.invoices).toEqual(expect.arrayContaining([
          expect.objectContaining({ id: invoiceId, status: "sent", amount: 125 }),
        ]));

        const audit = await getJson("/crm/audit-trail?limit=100");
        expect(audit.body).toEqual(expect.arrayContaining([
          expect.objectContaining({
            action: "invoice.created",
            entityId: invoiceId,
            actorLabel: "crm-smoke-fixture@example.test",
          }),
          expect.objectContaining({
            action: "invoice.updated",
            entityId: invoiceId,
            actorLabel: "crm-smoke-fixture@example.test",
          }),
        ]));
      } finally {
        if (invoiceId !== undefined) {
          await pool.query("DELETE FROM crm_invoices WHERE id = $1", [invoiceId]);
        }
        if (contactId !== undefined) {
          await pool.query("DELETE FROM crm_contacts WHERE id = $1", [contactId]);
        }
      }
    },
  );

  it("GET /crm/audit-trail/verify exposes legacy-aware chain verification", async () => {
    const response = await getJson("/crm/audit-trail/verify");
    expect(response.status).toBe(200);
    expect(response.body.cryptographicState).toBe("unkeyed-sha256");
    expect(response.body).toHaveProperty("legacyUnverifiableEntries");
  });

  it("GET /crm/clients returns only closed-won contacts", async () => {
    const response = await getJson("/crm/clients");
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.clients)).toBe(true);
    expect(response.body.clients.every((client: { stage: string }) => client.stage === "closed_won")).toBe(true);
  });
});
