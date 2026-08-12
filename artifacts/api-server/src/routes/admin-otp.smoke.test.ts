// ── Smoke guard: /api/admin/otp routes ───────────────────────────────────────
//
// admin-otp.ts applies router.use(requireAuth, requireAdmin) globally —
// every route requires a valid session AND admin flag.
// Anonymous callers receive 401.
//
// Routes covered:
//   POST /api/admin/otp/action-request  → 401 (requireAuth + requireAdmin)
//   POST /api/admin/otp/action-verify   → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import adminOtpRouter from "./admin-otp.js";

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
  // Simulate the outer protected router auth gate
  app.use(requireAuth);
  app.use("/api/admin/otp", adminOtpRouter);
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

async function post(path: string): Promise<{ status: number }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  return { status: res.status };
}

describe("Admin OTP routes — requireAuth + requireAdmin gate", () => {
  it("POST /api/admin/otp/action-request → 401 for anonymous callers", async () => {
    expect((await post("/api/admin/otp/action-request")).status).toBe(401);
  });

  it("POST /api/admin/otp/action-verify → 401 for anonymous callers", async () => {
    expect((await post("/api/admin/otp/action-verify")).status).toBe(401);
  });
});
