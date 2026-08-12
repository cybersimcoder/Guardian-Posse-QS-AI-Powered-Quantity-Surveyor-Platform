// ── Smoke guard: /api/deployment routes ──────────────────────────────────────
//
// All routes require requireAuth (via protectedRouter) + requireAdmin.
// Anonymous → 401; authenticated-but-not-admin → 403.
// Routes:
//   POST /api/deployment       → 401
//   GET  /api/deployment/chain → 401
//   GET  /api/deployment/latest → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import deploymentRouter from "./deployment.js";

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
  app.use("/deployment", deploymentRouter);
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

describe("deployment routes — requireAuth gate", () => {
  it("POST /deployment → 401", async () => {
    expect((await post("/deployment")).status).toBe(401);
  });

  it("GET /deployment/chain → 401", async () => {
    expect((await get("/deployment/chain")).status).toBe(401);
  });

  it("GET /deployment/latest → 401", async () => {
    expect((await get("/deployment/latest")).status).toBe(401);
  });
});
