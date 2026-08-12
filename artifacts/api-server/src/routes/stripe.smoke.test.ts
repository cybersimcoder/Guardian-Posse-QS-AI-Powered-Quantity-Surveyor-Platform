// ── Smoke guard: /api/stripe routes ──────────────────────────────────────────
// GET /stripe/subscription-status — requires identity check → 401 or 200 depending on session.
// Without auth → non-500.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import stripeRouter from "./stripe.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", stripeRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => { server = s; baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`; resolve(); });
  s.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((res, rej) => server?.close(e => e ? rej(e) : res()));
});

async function get(p: string) { await serverReady; return { status: (await fetch(`${baseUrl}${p}`)).status }; }

describe("stripe routes — unauthenticated requests", () => {
  it("GET /stripe/subscription-status → non-500 without auth", async () => {
    expect((await get("/stripe/subscription-status")).status).toBeLessThan(500);
  });
});
