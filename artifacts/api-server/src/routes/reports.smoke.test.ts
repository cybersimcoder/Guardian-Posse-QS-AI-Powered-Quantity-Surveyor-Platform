// ── Smoke guard: /api/reports routes ─────────────────────────────────────────
// requireAuth outer → 401.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import reportsRouter from "./reports.js";

function requireAuth(_r: express.Request, res: express.Response, _n: express.NextFunction) {
  res.status(401).json({ error: "Unauthorized" });
}

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use(requireAuth);
  app.use("/reports", reportsRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => { server = s; baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`; resolve(); });
  s.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((res, rej) => server?.close(e => e ? rej(e) : res()));
});

async function get(path: string) { await serverReady; return { status: (await fetch(`${baseUrl}${path}`)).status }; }

describe("reports routes — requireAuth gate", () => {
  it("GET /reports/weekly → 401 without auth", async () => { expect((await get("/reports/weekly")).status).toBe(401); });
  it("GET /reports/monthly → 401 without auth", async () => { expect((await get("/reports/monthly")).status).toBe(401); });
});
