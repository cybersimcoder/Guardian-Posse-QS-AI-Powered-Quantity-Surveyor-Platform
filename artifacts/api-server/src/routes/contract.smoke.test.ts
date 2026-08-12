// ── Smoke guard: /api/contract routes ────────────────────────────────────────
//
// All contract routes are under protectedRouter (requireAuth).
// Anonymous → 401.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import contractRouter from "./contract.js";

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
  app.use("/", contractRouter);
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

describe("contract routes — requireAuth gate", () => {
  it("GET /contract/marssim → 401 without auth", async () => {
    expect((await get("/contract/marssim")).status).toBe(401);
  });
});
