import { afterEach, describe, expect, it } from "vitest";
import express from "express";
import rateLimit from "express-rate-limit";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { createInteractiveAuthLimiter, isInteractiveAuthPath } from "./interactiveAuthLimiter.js";

let server: Server | undefined;
afterEach(async () => {
  if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
  server = undefined;
});
async function fixture() {
  const app = express();
  app.use(createInteractiveAuthLimiter(2));
  app.use(rateLimit({
    windowMs: 60_000, max: 2,
    skip: req => isInteractiveAuthPath(req.path),
  }));
  app.use((req, res) => res.status(isInteractiveAuthPath(req.path) ? 401 : 200).json({ ok: false }));
  server = createServer(app);
  await new Promise<void>(resolve => server!.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
describe("Interactive sign-in rate limits", () => {
  it("matches only supported endpoints, including their legacy aliases", () => {
    for (const base of ["/api", "/api-server/api"]) {
      for (const path of ["send-otp", "verify-otp", "clerk-exchange"]) {
        expect(isInteractiveAuthPath(`${base}/auth/${path}`)).toBe(true);
        expect(isInteractiveAuthPath(`${base}/auth/${path}/`)).toBe(true);
        expect(isInteractiveAuthPath(`${base}/auth/${path}/extra`)).toBe(false);
      }
    }
    expect(isInteractiveAuthPath("/api/auth/signup")).toBe(false);
    expect(isInteractiveAuthPath("/api/auth")).toBe(false);
  });
  it("keeps sign-in available after unrelated traffic exhausts the general budget", async () => {
    const base = await fixture();
    await fetch(`${base}/api/telemetry`);
    await fetch(`${base}/api/telemetry`);
    expect((await fetch(`${base}/api/telemetry`)).status).toBe(429);
    expect((await fetch(`${base}/api/auth/verify-otp`, { method: "POST" })).status).toBe(401);
  });
  it("shares one auth budget across aliases and ignores spoofed email headers", async () => {
    const base = await fixture();
    await fetch(`${base}/api/auth/send-otp`, { method: "POST", headers: { "x-user-email": "one@example.test" } });
    await fetch(`${base}/api-server/api/auth/verify-otp`, { method: "POST", headers: { "x-user-email": "two@example.test" } });
    const limited = await fetch(`${base}/api/auth/clerk-exchange`, { method: "POST", headers: { "x-user-email": "three@example.test" } });
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(await limited.json()).toMatchObject({ error: "too_many_requests", retryAfterMs: 60_000 });
    expect((await fetch(`${base}/api/telemetry`)).status).toBe(200);
  });
  it("mounts auth protection before the shared limiter in the actual app", () => {
    const source = readFileSync(new URL("../app.ts", import.meta.url), "utf8");
    expect(source).toContain("isInteractiveAuthPath(req.path) ||");
    expect(source.indexOf("app.use(createInteractiveAuthLimiter())")).toBeLessThan(source.indexOf("app.use(generalLimiter)"));
  });
});