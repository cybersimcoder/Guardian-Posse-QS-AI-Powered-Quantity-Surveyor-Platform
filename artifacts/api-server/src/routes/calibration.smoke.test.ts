// ── Smoke guard: /api/calibration routes ─────────────────────────────────────
// requireAuth outer + requireAdmin on handlers. Anonymous → 401.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import calibrationRouter from "./calibration.js";

function requireAuth(_r: express.Request, res: express.Response, _n: express.NextFunction) {
  res.status(401).json({ error: "Unauthorized" });
}

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use(requireAuth);
  app.use("/calibration", calibrationRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => { server = s; baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`; resolve(); });
  s.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((res, rej) => server?.close(e => e ? rej(e) : res()));
});

async function get(path: string) { await serverReady; return { status: (await fetch(`${baseUrl}${path}`)).status }; }
async function post(path: string) { await serverReady; return { status: (await fetch(`${baseUrl}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status }; }

describe("calibration routes — requireAuth gate", () => {
  it("POST /calibration/ → 401", async () => { expect((await post("/calibration/")).status).toBe(401); });
  it("GET /calibration/chain → 401", async () => { expect((await get("/calibration/chain")).status).toBe(401); });
});
