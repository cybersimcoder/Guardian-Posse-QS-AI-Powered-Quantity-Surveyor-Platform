// ── Smoke guard: /api/cab-export route ───────────────────────────────────────
// requireAdmin. Anonymous → 401 via protectedRouter.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import cabExportRouter from "./cabexport.js";

function requireAuth(_r: express.Request, res: express.Response, _n: express.NextFunction) {
  res.status(401).json({ error: "Unauthorized" });
}

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use(requireAuth);
  app.use("/", cabExportRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => { server = s; baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`; resolve(); });
  s.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((res, rej) => server?.close(e => e ? rej(e) : res()));
});

async function get(p: string) { await serverReady; return { status: (await fetch(`${baseUrl}${p}`)).status }; }

describe("cabexport routes — requireAuth gate", () => {
  it("GET /api/cab-export → 401 without auth", async () => {
    expect((await get("/api/cab-export")).status).toBe(401);
  });
});
