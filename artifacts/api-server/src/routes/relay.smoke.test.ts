// ── Smoke guard: relay routes ─────────────────────────────────────────────────
//
// Only liveness is public. Relay identity, posture, callback paths, and
// upstream proxy data all require an authenticated identity.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import relayRouter from "./relay.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", relayRouter);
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

async function request(path: string, init?: RequestInit): Promise<{ status: number }> {
  await serverReady;
  return { status: (await fetch(`${baseUrl}${path}`, init)).status };
}

describe("relay routes — boundary smoke", () => {
  it("GET /relay/health → 200", async () => {
    expect((await request("/relay/health")).status).toBe(200);
  });

  it("hides sensitive relay posture and identity from anonymous callers", async () => {
    expect((await request("/relay/status")).status).toBe(401);
    expect((await request("/relay/identity")).status).toBe(401);
  });

  it("rejects unsigned callback writes before they can reach project data", async () => {
    const response = await request("/qs/agent-result", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ task_id: "job-1", project_id: 1, tenant_id: "owner@example.com" }),
    });
    expect([401, 503]).toContain(response.status);
  });

  it("requires a user session for GP proxy data reads", async () => {
    expect((await request("/relay/gp/portfolio")).status).toBe(401);
  });
});
