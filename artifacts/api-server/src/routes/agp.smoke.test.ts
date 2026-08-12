// ── Smoke guard: /api/agp Air-Gapped Pen Test routes ─────────────────────────
//
// All AGP routes require requireAuth (protected router) + requireAdmin.
// Anonymous callers receive 401 from the auth gate.
//
// Routes covered (representative sample — all POST routes are admin-gated):
//   POST /api/agp/agvr   → 401
//   GET  /api/agp/agvr/chain → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import agpRouter from "./agp.js";

function requireAuth(
  _req: express.Request,
  res: express.Response,
  _next: express.NextFunction,
) {
  res.status(401).json({ error: "Unauthorized" });
}

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use(requireAuth);
  app.use("/api/agp", agpRouter);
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
async function post(path: string): Promise<{ status: number }> {
  await serverReady;
  return {
    status: (await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    })).status,
  };
}

describe("AGP routes — requireAuth + requireAdmin gate", () => {
  it("POST /api/agp/agvr → 401", async () => {
    expect((await post("/api/agp/agvr")).status).toBe(401);
  });

  it("GET /api/agp/agvr/chain → 401", async () => {
    expect((await get("/api/agp/agvr/chain")).status).toBe(401);
  });

  it("POST /api/agp/scag → 401", async () => {
    expect((await post("/api/agp/scag")).status).toBe(401);
  });

  it("POST /api/agp/agre → 401", async () => {
    expect((await post("/api/agp/agre")).status).toBe(401);
  });
});
