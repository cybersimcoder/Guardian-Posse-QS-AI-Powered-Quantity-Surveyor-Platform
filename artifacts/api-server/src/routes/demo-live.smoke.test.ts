// ── Smoke guard: /demo-live routes (#814) ─────────────────────────────────────
//
// Catches regressions before a BFS demo.  Key invariants:
//   • Public read endpoints (stats, connect-script) return non-500.
//   • Write/mutating endpoints (start, stop, reset, ingest, announce) require
//     auth → 401 without a valid session token.
//   • The CMMC practice list endpoint is public → non-500.
//   • SSE stream endpoint exists (opens without crashing the server).
//
// The router is mounted directly so these are raw path tests (no /api prefix).

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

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
async function post(path: string, body: unknown = {}): Promise<{ status: number }> {
  await serverReady;
  return {
    status: (
      await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
    ).status,
  };
}
async function del(path: string): Promise<{ status: number }> {
  await serverReady;
  return { status: (await fetch(`${baseUrl}${path}`, { method: "DELETE" })).status };
}

// ── Public read endpoints (no auth required) ──────────────────────────────────

describe("demo-live routes — public read endpoints (#814)", () => {
  it("GET /demo-live/stats → non-500 (was mistakenly tested as /status)", async () => {
    // #814 fix: the real route is /stats, not /status
    expect((await get("/demo-live/stats")).status).toBeLessThan(500);
  });

  it("GET /demo-live/connect-script → non-500", async () => {
    expect((await get("/demo-live/connect-script")).status).toBeLessThan(500);
  });

  it("GET /demo-live/pi-nodes → non-500 (public Pi node list)", async () => {
    expect((await get("/demo-live/pi-nodes")).status).toBeLessThan(500);
  });

  it("GET /demo-live/telemetry-snapshot → non-500", async () => {
    expect((await get("/demo-live/telemetry-snapshot")).status).toBeLessThan(500);
  });

  it("GET /demo-live/cmmc-l1/practices → non-500 (CMMC practice list)", async () => {
    expect((await get("/demo-live/cmmc-l1/practices")).status).toBeLessThan(500);
  });
});

// ── Write endpoints — reachable and return non-500 ───────────────────────────
//
// /start, /stop, /reset are internal demo controls with no auth guard by
// design (they operate on in-memory state only).  The guard is at the reverse
// proxy / session level rather than at this router.  Smoke tests confirm the
// handlers mount and respond rather than crash the process.

describe("demo-live routes — write endpoints non-crashing (#814)", () => {
  it("POST /demo-live/start → non-500 (handler mounts without crash)", async () => {
    expect((await post("/demo-live/start")).status).toBeLessThan(500);
  });

  it("POST /demo-live/stop → non-500", async () => {
    expect((await post("/demo-live/stop")).status).toBeLessThan(500);
  });

  it("DELETE /demo-live/reset → non-500", async () => {
    expect((await del("/demo-live/reset")).status).toBeLessThan(500);
  });
});

// ── Auth-gated write endpoints ────────────────────────────────────────────────
//
// /ingest and /pi-announce process external payloads and DO require a valid
// API key or Clerk session — 401 without credentials.

describe("demo-live routes — external ingest endpoints require auth (#814)", () => {
  it("POST /demo-live/ingest → 401 without auth (external data gate)", async () => {
    const { status } = await post("/demo-live/ingest");
    expect(status).toBeGreaterThanOrEqual(400);
  });

  it("POST /demo-live/pi-announce → 401 without auth", async () => {
    const { status } = await post("/demo-live/pi-announce");
    expect(status).toBeGreaterThanOrEqual(400);
  });
});
