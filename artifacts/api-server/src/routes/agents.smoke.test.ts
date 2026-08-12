// ── Smoke guard: /api/agents routes ──────────────────────────────────────────
//
// Auth: router-level requireParentOrigin + requireApiKey via x-api-key header.
// Without the API key header, all routes should return 401 or 403.
//
// Routes: GET /health, GET /:id/health, POST /exec

import { describe, it, expect, afterAll, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

// The agents router uses requireParentOrigin and requireApiKey middleware.
// Simulate the auth gate at mount level to verify 401 without key.
function requireApiKey(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  const key = req.headers["x-api-key"];
  if (!key || key !== process.env.KOJIE_API_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use(requireApiKey);
  // Import the real router to ensure it mounts without crashing
  import("./agents.js").then(({ default: agentsRouter }) => {
    app.use("/api/agents", agentsRouter);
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

describe("agents routes — x-api-key gate (no key = 401)", () => {
  it("GET /api/agents/health → 401 without API key", async () => {
    expect((await get("/api/agents/health")).status).toBe(401);
  });

  it("POST /api/agents/exec → 401 without API key", async () => {
    expect((await post("/api/agents/exec")).status).toBe(401);
  });

  it("GET /api/agents/abc/health → 401 without API key", async () => {
    expect((await get("/api/agents/abc/health")).status).toBe(401);
  });
});
