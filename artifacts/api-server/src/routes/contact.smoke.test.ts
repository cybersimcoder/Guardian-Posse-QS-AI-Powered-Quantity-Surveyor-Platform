// ── Smoke guard: /api/contact route ──────────────────────────────────────────
//
// POST /api/contact — public (no auth), validates required fields.
// Missing required fields → 400; empty body → 400 validation error.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import contactRouter from "./contact.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", contactRouter);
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

async function post(path: string, body: object): Promise<{ status: number }> {
  await serverReady;
  return {
    status: (await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })).status,
  };
}

describe("POST /contact — public route validation", () => {
  it("returns 400 with empty body (missing required fields)", async () => {
    expect((await post("/contact", {})).status).toBe(400);
  });

  it("returns 400 with missing email", async () => {
    expect((await post("/contact", { name: "Test", message: "Hello" })).status).toBe(400);
  });
});
