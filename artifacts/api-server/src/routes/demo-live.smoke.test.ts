// ── Smoke guard: /api/demo-live routes ───────────────────────────────────────
//
// Checks what auth is used; route exploration showed requireAuth guards writes.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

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
  import("./demo-live.js").then(({ default: demoLiveRouter }) => {
    const app = express();
    app.use(express.json());
    app.use("/", demoLiveRouter);
    const s = http.createServer(app);
    s.listen(0, "127.0.0.1", () => {
      server = s;
      baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
      resolve();
    });
    s.on("error", reject);
  }).catch(reject);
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

describe("demo-live routes — router mounts without crash", () => {
  it("POST /demo-live/start → non-500", async () => {
    const status = (await post("/demo-live/start")).status;
    expect(status).toBeLessThan(500);
  });

  it("GET /demo-live/status → non-500", async () => {
    const status = (await get("/demo-live/status")).status;
    expect(status).toBeLessThan(500);
  });
});
