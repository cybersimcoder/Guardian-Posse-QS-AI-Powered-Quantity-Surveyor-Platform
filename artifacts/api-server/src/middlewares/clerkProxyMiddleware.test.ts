import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { once } from "node:events";

const fixture = vi.hoisted(() => ({
  upstream: "",
  configuredTargets: [] as unknown[],
}));
vi.mock("httpxy", async (importOriginal) => {
  const actual = await importOriginal<typeof import("httpxy")>();
  return {
    ...actual,
    createProxyServer: (options: Parameters<typeof actual.createProxyServer>[0]) => {
      fixture.configuredTargets.push(options?.target);
      return actual.createProxyServer({ ...options, target: fixture.upstream });
    },
  };
});
import { CLERK_PROXY_PATH, clerkProxyMiddleware, getClerkProxyHost } from "./clerkProxyMiddleware";

const servers: Server[] = [];
async function listen(server: Server) {
  servers.push(server);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
async function gateway() {
  const app = express();
  app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
  app.use((_req, res) => res.status(404).end("not proxied"));
  app.use((_error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(502).end("upstream unavailable");
  });
  return listen(createServer(app));
}
afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  })));
  vi.unstubAllEnvs();
  fixture.configuredTargets.length = 0;
});

describe("literal Clerk proxy without glob dependencies", () => {
  it("streams the mounted method, query, body and existing forwarding headers to a fixed target", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CLERK_SECRET_KEY", "fixture-not-a-real-credential");
    fixture.upstream = await listen(createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      res.setHeader("content-type", "application/json");
      res.setHeader("set-cookie", "fixture-session=1; HttpOnly; SameSite=Lax");
      res.end(JSON.stringify({ method: req.method, url: req.url,
        body: Buffer.concat(chunks).toString(), headers: req.headers }));
    }));
    const base = await gateway();
    const response = await fetch(`${base}${CLERK_PROXY_PATH}/v1/client?test=1`, {
      method: "POST", body: "streamed-body",
      headers: { "x-forwarded-host": "customer.example, gateway.example",
        "x-forwarded-proto": "https", "x-forwarded-for": "192.0.2.1, 192.0.2.2" },
    });
    const echoed = await response.json();
    expect(echoed).toMatchObject({ method: "POST", url: "/v1/client?test=1", body: "streamed-body",
      headers: { "clerk-proxy-url": `https://customer.example${CLERK_PROXY_PATH}`,
        "clerk-secret-key": "fixture-not-a-real-credential", "x-forwarded-for": "192.0.2.1" } });
    expect(response.headers.get("set-cookie")).toContain("fixture-session=1");
    expect(fixture.configuredTargets).toEqual(["https://frontend-api.clerk.dev"]);
    expect((await fetch(`${base}/unrelated`)).status).toBe(404);
  });
  it("preserves upstream errors and does not follow redirects", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CLERK_SECRET_KEY", "fixture-not-a-real-credential");
    fixture.upstream = await listen(createServer((req, res) => {
      if (req.url === "/redirect") {
        res.writeHead(302, { location: "https://untrusted.example/" }).end();
      } else res.writeHead(503).end("Clerk unavailable");
    }));
    const base = await gateway();
    const redirect = await fetch(`${base}${CLERK_PROXY_PATH}/redirect`, { redirect: "manual" });
    expect(redirect.status).toBe(302);
    expect(redirect.headers.get("location")).toBe("https://untrusted.example/");
    expect((await fetch(`${base}${CLERK_PROXY_PATH}/error`)).status).toBe(503);
  });
  it("forwards connection failures to Express without hanging", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CLERK_SECRET_KEY", "fixture-not-a-real-credential");
    const unavailable = createServer();
    fixture.upstream = await listen(unavailable);
    await new Promise<void>(resolve => unavailable.close(() => resolve()));
    const base = await gateway();
    const response = await fetch(`${base}${CLERK_PROXY_PATH}/v1/client`,
      { signal: AbortSignal.timeout(5000) });
    expect(response.status).toBe(502);
  });
  it.each(["development", "production"])("remains a no-op without usable configuration (%s)", async mode => {
    vi.stubEnv("NODE_ENV", mode);
    vi.stubEnv("CLERK_SECRET_KEY", mode === "development" ? "fixture-not-a-real-credential" : "");
    const base = await gateway();
    expect((await fetch(`${base}${CLERK_PROXY_PATH}/v1/client`)).status).toBe(404);
    expect(fixture.configuredTargets).toEqual([]);
  });
  it("uses the first forwarded hostname and falls back to Host", () => {
    expect(getClerkProxyHost({ headers: { "x-forwarded-host": ["customer.example, proxy.example"], host: "internal" } })).toBe("customer.example");
    expect(getClerkProxyHost({ headers: { host: "customer.example" } })).toBe("customer.example");
  });
});
