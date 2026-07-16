// ─── Admin AI-timeout override lifecycle — HTTP route-layer integration test ──
//
// lib/localAiConfig.test.ts covers resolveLocalTimeoutMs()'s DB-override
// priority logic with a mocked db. This suite exercises the layer on top of
// it that a curl/Playwright session can't catch automatically: the Express
// route in routes/admin-settings.ts — that it stays gated behind requireAuth
// + requireAdmin (401 with no token, 403 for a non-admin token), and that a
// signed-in admin can round-trip set → read-back → clear over the REAL
// `platform_settings` table (via the Replit-managed Postgres used in dev).
//
// If DATABASE_URL is absent the whole suite skips rather than failing. The
// suite is self-cleaning: it snapshots whatever override is stored under the
// global sentinel key before running and restores it in afterAll, so a run
// against a real dev DB never leaves a stray value behind or clobbers one
// that was already set.

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { db, platformSettingsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { generateToken, generateActionToken } from "../middleware/security.js";
import {
  GLOBAL_SETTINGS_OWNER,
  AI_LOCAL_TIMEOUT_SETTING_KEY,
} from "../lib/localAiConfig.js";
import adminSettingsRouter from "./admin-settings.js";

const hasDb = !!process.env.DATABASE_URL;
const describeIfDb = hasDb ? describe : describe.skip;

function startTestServer(): Promise<{ url: string; close: () => Promise<void> }> {
  const app = express();
  app.use(express.json());
  app.use("/api", adminSettingsRouter);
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

async function readStoredValue(): Promise<string | null> {
  const rows = await db
    .select({ value: platformSettingsTable.value })
    .from(platformSettingsTable)
    .where(and(
      eq(platformSettingsTable.userEmail, GLOBAL_SETTINGS_OWNER),
      eq(platformSettingsTable.key, AI_LOCAL_TIMEOUT_SETTING_KEY),
    ))
    .limit(1);
  return rows[0]?.value ?? null;
}

async function writeStoredValue(value: string | null): Promise<void> {
  const existing = await db
    .select({ id: platformSettingsTable.id })
    .from(platformSettingsTable)
    .where(and(
      eq(platformSettingsTable.userEmail, GLOBAL_SETTINGS_OWNER),
      eq(platformSettingsTable.key, AI_LOCAL_TIMEOUT_SETTING_KEY),
    ))
    .limit(1);
  if (existing.length === 0) {
    if (value === null) return; // nothing to restore — row never existed
    await db.insert(platformSettingsTable).values({
      userEmail: GLOBAL_SETTINGS_OWNER,
      key: AI_LOCAL_TIMEOUT_SETTING_KEY,
      value,
    });
    return;
  }
  await db
    .update(platformSettingsTable)
    .set({ value, updatedAt: new Date() })
    .where(and(
      eq(platformSettingsTable.userEmail, GLOBAL_SETTINGS_OWNER),
      eq(platformSettingsTable.key, AI_LOCAL_TIMEOUT_SETTING_KEY),
    ));
}

describeIfDb("admin-settings — AI timeout override lifecycle", () => {
  let originalValue: string | null = null;
  const ADMIN_EMAIL = "admin-settings-test-admin@example.com";
  const adminToken = generateToken(ADMIN_EMAIL, true);
  const nonAdminToken = generateToken("admin-settings-test-user@example.com", false);
  const actionToken = () => generateActionToken(ADMIN_EMAIL, "update_ai_timeout");

  beforeAll(async () => {
    originalValue = await readStoredValue();
  });

  afterAll(async () => {
    await writeStoredValue(originalValue);
  });

  describe("auth gating", () => {
    it("GET rejects with 401 when no token is present", async () => {
      const { url, close } = await startTestServer();
      try {
        const res = await fetch(`${url}/api/admin/settings/ai-timeout`);
        expect(res.status).toBe(401);
      } finally {
        await close();
      }
    });

    it("GET rejects with 403 for a signed-in non-admin", async () => {
      const { url, close } = await startTestServer();
      try {
        const res = await fetch(`${url}/api/admin/settings/ai-timeout`, {
          headers: { Authorization: `Bearer ${nonAdminToken}` },
        });
        expect(res.status).toBe(403);
      } finally {
        await close();
      }
    });

    it("POST rejects with 401 when no token is present", async () => {
      const { url, close } = await startTestServer();
      try {
        const res = await fetch(`${url}/api/admin/settings/ai-timeout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ valueMs: 60_000 }),
        });
        expect(res.status).toBe(401);
      } finally {
        await close();
      }
    });

    it("POST rejects with 403 for a signed-in non-admin", async () => {
      const { url, close } = await startTestServer();
      try {
        const res = await fetch(`${url}/api/admin/settings/ai-timeout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${nonAdminToken}`,
          },
          body: JSON.stringify({ valueMs: 60_000 }),
        });
        expect(res.status).toBe(403);
      } finally {
        await close();
      }
    });

    it("rejects an invalid/garbage bearer token with 401, not a 500", async () => {
      const { url, close } = await startTestServer();
      try {
        const res = await fetch(`${url}/api/admin/settings/ai-timeout`, {
          headers: { Authorization: "Bearer not-a-real-token" },
        });
        expect(res.status).toBe(401);
      } finally {
        await close();
      }
    });
  });

  describe("admin round-trip against the real platform_settings table", () => {
    it("sets an override via POST, then GET reflects it with source:'admin'", async () => {
      const { url, close } = await startTestServer();
      try {
        const postRes = await fetch(`${url}/api/admin/settings/ai-timeout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
            "x-admin-action-token": actionToken(),
          },
          body: JSON.stringify({ valueMs: 42_000 }),
        });
        expect(postRes.status).toBe(200);
        const postBody = await postRes.json();
        expect(postBody).toEqual({ ok: true, valueMs: 42_000 });

        const getRes = await fetch(`${url}/api/admin/settings/ai-timeout`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        expect(getRes.status).toBe(200);
        const getBody = (await getRes.json()) as { valueMs: number | null; source: string };
        expect(getBody.valueMs).toBe(42_000);
        expect(getBody.source).toBe("admin");

        // Confirms the write actually landed in Postgres, not just an
        // in-memory cache the route happens to echo back.
        expect(await readStoredValue()).toBe("42000");
      } finally {
        await close();
      }
    });

    it("clears the override via POST {valueMs:null}, then GET falls back to env/default", async () => {
      const { url, close } = await startTestServer();
      try {
        await fetch(`${url}/api/admin/settings/ai-timeout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
            "x-admin-action-token": actionToken(),
          },
          body: JSON.stringify({ valueMs: 55_000 }),
        });

        const clearRes = await fetch(`${url}/api/admin/settings/ai-timeout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
            "x-admin-action-token": actionToken(),
          },
          body: JSON.stringify({ valueMs: null }),
        });
        expect(clearRes.status).toBe(200);
        const clearBody = await clearRes.json();
        expect(clearBody).toEqual({ ok: true, valueMs: null });

        const getRes = await fetch(`${url}/api/admin/settings/ai-timeout`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        const getBody = (await getRes.json()) as { valueMs: number | null; source: string };
        expect(getBody.valueMs).toBeNull();
        expect(getBody.source).not.toBe("admin");

        expect(await readStoredValue()).toBeNull();
      } finally {
        await close();
      }
    });

    it("rejects an out-of-range valueMs with 400 and does not touch the stored value", async () => {
      const { url, close } = await startTestServer();
      try {
        await writeStoredValue("77000");

        const res = await fetch(`${url}/api/admin/settings/ai-timeout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
            "x-admin-action-token": actionToken(),
          },
          body: JSON.stringify({ valueMs: 999_999_999 }),
        });
        expect(res.status).toBe(400);
        expect(await readStoredValue()).toBe("77000");
      } finally {
        await close();
      }
    });

    it("rejects a non-numeric valueMs with 400", async () => {
      const { url, close } = await startTestServer();
      try {
        const res = await fetch(`${url}/api/admin/settings/ai-timeout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
            "x-admin-action-token": actionToken(),
          },
          body: JSON.stringify({ valueMs: "soon" }),
        });
        expect(res.status).toBe(400);
      } finally {
        await close();
      }
    });
  });
});
