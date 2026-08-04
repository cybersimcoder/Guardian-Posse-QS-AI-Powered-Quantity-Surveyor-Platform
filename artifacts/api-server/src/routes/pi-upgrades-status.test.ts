/**
 * pi-upgrades-status.test.ts
 *
 * Regression guard: PUT /api/pi-upgrades/node-status must reject unknown node
 * IDs with HTTP 400 and must accept a valid payload with HTTP 200.
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import piUpgradesStatusRouter from "./pi-upgrades-status.js";

const TEST_ADMIN_KEY = "test-admin-key-for-pi-upgrades";

function startTestServer(): Promise<{ url: string; close: () => Promise<void> }> {
  const app = express();
  app.use(express.json());
  app.use(piUpgradesStatusRouter);
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((res) => server.close(() => res())),
      });
    });
  });
}

describe("PUT /api/pi-upgrades/node-status", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.ADMIN_KEY = TEST_ADMIN_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("returns 400 with the unknown ID named when an unrecognised node ID is supplied", async () => {
    const { url, close } = await startTestServer();
    try {
      const res = await fetch(`${url}/pi-upgrades/node-status`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-admin-key": TEST_ADMIN_KEY,
        },
        body: JSON.stringify({ bogus: "available" }),
      });

      expect(res.status).toBe(400);
      const body = (await res.json()) as { ok: boolean; error: string };
      expect(body.ok).toBe(false);
      expect(body.error).toMatch(/bogus/);
    } finally {
      await close();
    }
  });

  it("returns 400 naming every unknown ID when multiple unknown IDs are supplied", async () => {
    const { url, close } = await startTestServer();
    try {
      const res = await fetch(`${url}/pi-upgrades/node-status`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-admin-key": TEST_ADMIN_KEY,
        },
        body: JSON.stringify({ bogus: "available", ghost: "preview" }),
      });

      expect(res.status).toBe(400);
      const body = (await res.json()) as { ok: boolean; error: string };
      expect(body.ok).toBe(false);
      expect(body.error).toMatch(/bogus/);
      expect(body.error).toMatch(/ghost/);
    } finally {
      await close();
    }
  });

  it("returns 200 with updated statuses when all-known IDs and valid statuses are supplied", async () => {
    const { url, close } = await startTestServer();
    try {
      const res = await fetch(`${url}/pi-upgrades/node-status`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-admin-key": TEST_ADMIN_KEY,
        },
        body: JSON.stringify({ mint: "available", harvest: "coming-soon" }),
      });

      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        ok: boolean;
        statuses: Record<string, string>;
        updatedAt: string;
      };
      expect(body.ok).toBe(true);
      expect(body.statuses.mint).toBe("available");
      expect(body.statuses.harvest).toBe("coming-soon");
      expect(typeof body.updatedAt).toBe("string");
    } finally {
      await close();
    }
  });

  it("returns 403 when the admin key is missing", async () => {
    const { url, close } = await startTestServer();
    try {
      const res = await fetch(`${url}/pi-upgrades/node-status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mint: "available" }),
      });

      expect(res.status).toBe(403);
    } finally {
      await close();
    }
  });
});
