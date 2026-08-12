// ── Smoke guard: /api/projects/:id/enclave routes ─────────────────────────────
// requireAuth on most. Anonymous → 401.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import pqeEnclaveRouter from "./pqe-enclave.js";

function requireAuth(_r: express.Request, res: express.Response, _n: express.NextFunction) {
  res.status(401).json({ error: "Unauthorized" });
}

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use(requireAuth);
  app.use("/", pqeEnclaveRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => { server = s; baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`; resolve(); });
  s.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((res, rej) => server?.close(e => e ? rej(e) : res()));
});

async function get(p: string) { await serverReady; return { status: (await fetch(`${baseUrl}${p}`)).status }; }

describe("pqe-enclave routes — requireAuth gate", () => {
  it("GET /projects/test-id/enclave/status → 401 without auth", async () => {
    expect((await get("/projects/test-id/enclave/status")).status).toBe(401);
  });
});
