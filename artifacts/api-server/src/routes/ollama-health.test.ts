import { describe, it, expect, afterEach, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import ollamaHealthRouter from "./ollama-health.js";

const ORIGINAL_ENV = { ...process.env };

function startTestServer(): Promise<{ url: string; close: () => Promise<void> }> {
  const app = express();
  app.use(ollamaHealthRouter);
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((res) => server.close(() => res())),
      });
    });
  });
}

describe("GET /ollama-health", () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.restoreAllMocks();
  });

  it("reports isLocalMode:false and reachable:true in hosted mode", async () => {
    delete process.env.AI_PROVIDER_DEFAULT;
    const { url, close } = await startTestServer();
    try {
      const res = await fetch(`${url}/ollama-health`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual({ isLocalMode: false, reachable: true });
    } finally {
      await close();
    }
  });

  it("reports isLocalMode:true, reachable:true when Ollama answers 200", async () => {
    process.env.AI_PROVIDER_DEFAULT = "local";

    // Spin up a tiny mock Ollama root that returns 200.
    const mockOllama = http.createServer((_req, res) => {
      res.statusCode = 200;
      res.end("Ollama is running");
    });
    await new Promise<void>((resolve) => mockOllama.listen(0, resolve));
    const { port: ollamaPort } = mockOllama.address() as AddressInfo;
    process.env.AI_LOCAL_BASE_URL = `http://127.0.0.1:${ollamaPort}/v1`;

    const { url, close } = await startTestServer();
    try {
      const res = await fetch(`${url}/ollama-health`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual({ isLocalMode: true, reachable: true });
    } finally {
      await close();
      await new Promise<void>((resolve) => mockOllama.close(() => resolve()));
    }
  });

  it("reports isLocalMode:true, reachable:false when Ollama is not running", async () => {
    process.env.AI_PROVIDER_DEFAULT = "local";
    // Point at a port nothing is listening on.
    process.env.AI_LOCAL_BASE_URL = "http://127.0.0.1:19434/v1";

    const { url, close } = await startTestServer();
    try {
      const res = await fetch(`${url}/ollama-health`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual({ isLocalMode: true, reachable: false });
    } finally {
      await close();
    }
  });

  it("never leaks the resolved base URL or API key in the response", async () => {
    process.env.AI_PROVIDER_DEFAULT = "local";
    process.env.AI_LOCAL_BASE_URL = "http://secret-host:11434/v1";
    process.env.AI_LOCAL_API_KEY = "my-key";

    const { url, close } = await startTestServer();
    try {
      const res = await fetch(`${url}/ollama-health`);
      const body = (await res.json()) as Record<string, unknown>;
      const raw = JSON.stringify(body);
      expect(raw).not.toContain("secret-host");
      expect(raw).not.toContain("my-key");
      expect(Object.keys(body).sort()).toEqual(["isLocalMode", "reachable"].sort());
    } finally {
      await close();
    }
  });
});
