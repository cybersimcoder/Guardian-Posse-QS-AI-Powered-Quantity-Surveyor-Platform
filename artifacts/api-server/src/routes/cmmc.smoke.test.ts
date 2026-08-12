// ── Smoke guard: /api/cmmc routes ────────────────────────────────────────────
//
// Routes:
//   GET /api/cmmc/posture         — requireAuth → 401
//   GET /api/cmmc/sprs            — requireAuth → 401
//   GET /api/cmmc/heartbeat       — requireAuth → 401
//   GET /api/cmmc/evidence-pack   — requireAdmin (ADMIN_KEY) → 403

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import cmmcRouter from "./cmmc.js";

// Block auth - stub requireAuth to 401, requireAdmin to 403
// The real middleware checks differently; we test raw mount behaviour here.
// Actually, requireAuth is the user-facing check. Without a session token → 401.
// requireAdmin on evidence-pack → without ADMIN_KEY header → 403.
// We mount the real router without stubbing to get actual auth gate responses.

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/cmmc", cmmcRouter);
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

async function get(path: string): Promise<{ status: number }> {
  await serverReady;
  return { status: (await fetch(`${baseUrl}${path}`)).status };
}

describe("CMMC routes — unauthenticated request status codes", () => {
  it("GET /cmmc/posture → 401 without auth", async () => {
    expect((await get("/cmmc/posture")).status).toBe(401);
  });

  it("GET /cmmc/sprs → 401 without auth", async () => {
    expect((await get("/cmmc/sprs")).status).toBe(401);
  });

  it("GET /cmmc/heartbeat → 401 without auth", async () => {
    expect((await get("/cmmc/heartbeat")).status).toBe(401);
  });

  it("GET /cmmc/evidence-pack → 403 without admin key", async () => {
    expect((await get("/cmmc/evidence-pack")).status).toBe(403);
  });
});
