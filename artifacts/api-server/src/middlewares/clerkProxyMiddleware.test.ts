import express from "express";
import { createServer, type Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLERK_PROXY_PATH, clerkProxyMiddleware, getClerkProxyHost } from "./clerkProxyMiddleware.js";

// Only loopback fixture traffic; never contact Clerk or use real credentials.
const fixture = vi.hoisted(() => ({ target: "", created: 0 }));
vi.mock("httpxy", async importOriginal => {
  const actual = await importOriginal<typeof import("httpxy")>();
  return {
    ...actual,
    createProxyServer(options: Parameters<typeof actual.createProxyServer>[0]) {
      fixture.created++;
      return actual.createProxyServer({ ...options, target: fixture.target });
    },
  };
});

const servers: Server[] = [];
async function listen(server: Server): Promise<string> {
  servers.push(server);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw Error("Missing fixture port");
  return `http://127.0.0.1:${addr.port}`;
}

async function startApp(mountWithPrefix = true): Promise<string> {
  const app = express();
  // Intentionally before any JSON parser, matching production mounting.
  if (mountWithPrefix) app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
  else app.use(clerkProxyMiddleware());
  app.use((_req, res) => { res.status(204).end(); });
  return listen(createServer(app));
}

beforeEach(() => {
  fixture.created = 0;
  fixture.target = "";
  vi.stubEnv("GP_AUTH_MODE", "");
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("CLERK_SECRET_KEY", "synthetic-proxy-test-only");
});
afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
    server.closeAllConnections();
  })));
  vi.unstubAllEnvs();
});

describe("Clerk fixed-path proxy without vulnerable glob matching", () => {
  it("retains canonical forwarded host selection", () => {
    expect(getClerkProxyHost({ headers: { "x-forwarded-host": "public.example.test, internal", host: "internal" } }))
      .toBe("public.example.test");
    expect(getClerkProxyHost({ headers: { "x-forwarded-host": ["public.example.test", "internal"] } }))
      .toBe("public.example.test");
    expect(getClerkProxyHost({ headers: { host: "fallback.example.test" } }))
      .toBe("fallback.example.test");
  });

  it("passes through in development without creating a proxy", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const base = await startApp();
    expect((await fetch(base + CLERK_PROXY_PATH + "/v1/client")).status).toBe(204);
    expect(fixture.created).toBe(0);
  });

  it("passes through when no cloud credential is configured", async () => {
    vi.stubEnv("CLERK_SECRET_KEY", "");
    const base = await startApp();
    expect((await fetch(base + CLERK_PROXY_PATH + "/v1/client")).status).toBe(204);
    expect(fixture.created).toBe(0);
  });

  it("fails closed offline even when cloud settings remain", async () => {
    vi.stubEnv("GP_AUTH_MODE", "local");
    const base = await startApp();
    const response = await fetch(base + CLERK_PROXY_PATH + "/v1/client");
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "cloud_identity_disabled_offline" });
    expect(fixture.created).toBe(0);
  });

  it.each([true, false])("preserves path, query, raw body, headers and response (prefix mount=%s)", async prefix => {
    let observed: Record<string, unknown> = {};
    fixture.target = await listen(createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", chunk => chunks.push(Buffer.from(chunk)));
      req.on("end", () => {
        observed = { url: req.url, method: req.method, headers: req.headers, body: Buffer.concat(chunks).toString() };
        res.writeHead(201, { "Content-Type": "application/json", "Set-Cookie": "fixture_session=synthetic; HttpOnly" });
        res.end('{"fixture":true}');
      });
    }));
    const base = await startApp(prefix);
    const body = '{"raw":"é and %2F"}';
    const response = await fetch(base + CLERK_PROXY_PATH + "/v1/client?redirect=%2Fhub", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-Host": "public.example.test, internal.example.test",
        "X-Forwarded-Proto": "https",
        "X-Forwarded-For": "203.0.113.20, 127.0.0.1",
        "Clerk-Secret-Key": "synthetic-client-forgery",
        "Clerk-Proxy-Url": "https://forged.example.test",
      },
      body,
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ fixture: true });
    expect(response.headers.get("set-cookie")).toContain("fixture_session=synthetic");
    expect(observed).toMatchObject({
      url: "/v1/client?redirect=%2Fhub", method: "POST", body,
      headers: {
        "clerk-secret-key": "synthetic-proxy-test-only",
        "clerk-proxy-url": "https://public.example.test/api/__clerk",
        "x-forwarded-for": "203.0.113.20",
        host: new URL(fixture.target).host,
      },
    });
  });

  it("returns a sanitized 502 on upstream failure", async () => {
    fixture.target = await listen(createServer(req => { req.socket.destroy(); }));
    const base = await startApp();
    const response = await fetch(base + CLERK_PROXY_PATH + "/v1/client");
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "identity_proxy_unavailable" });
  });
});
