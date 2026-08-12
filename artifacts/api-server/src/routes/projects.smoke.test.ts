// ── Smoke guard: /api/projects routes ────────────────────────────────────────
//
// projects.ts has in-handler auth: unauthenticated requests to GET/POST /projects
// get 401. POST /projects/ai-assist is public.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import projectsRouter from "./projects.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", projectsRouter);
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
async function post(path: string, body: object = {}): Promise<{ status: number }> {
  await serverReady;
  return {
    status: (await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })).status,
  };
}

describe("projects routes — in-handler auth gates", () => {
  it("GET /projects → 401 without auth", async () => {
    expect((await get("/projects")).status).toBe(401);
  });

  it("POST /projects/ai-assist → non-500 (public, may need body)", async () => {
    const status = (await post("/projects/ai-assist", {})).status;
    expect(status).toBeLessThan(500);
  });
});
