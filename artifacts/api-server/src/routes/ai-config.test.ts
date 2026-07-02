import { describe, it, expect, afterEach } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import aiConfigRouter from "./ai-config.js";

const ORIGINAL_ENV = { ...process.env };

function startTestServer(): Promise<{ url: string; close: () => Promise<void> }> {
  const app = express();
  app.use(aiConfigRouter);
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

describe("GET /ai-config", () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("reports isLocal:false by default (hosted provider)", async () => {
    delete process.env.AI_PROVIDER_DEFAULT;
    const { url, close } = await startTestServer();
    try {
      const res = await fetch(`${url}/ai-config`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual({ isLocal: false });
    } finally {
      await close();
    }
  });

  it("reports isLocal:true when AI_PROVIDER_DEFAULT=local", async () => {
    process.env.AI_PROVIDER_DEFAULT = "local";
    const { url, close } = await startTestServer();
    try {
      const res = await fetch(`${url}/ai-config`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual({ isLocal: true });
    } finally {
      await close();
    }
  });

  it("never exposes the resolved base URL, API key, or model", async () => {
    process.env.AI_PROVIDER_DEFAULT = "local";
    process.env.AI_LOCAL_BASE_URL = "http://internal-host:1234/v1";
    process.env.AI_LOCAL_API_KEY = "super-secret-key";
    process.env.AI_LOCAL_MODEL = "some-model";
    const { url, close } = await startTestServer();
    try {
      const res = await fetch(`${url}/ai-config`);
      const body = (await res.json()) as Record<string, unknown>;
      expect(Object.keys(body)).toEqual(["isLocal"]);
      const raw = JSON.stringify(body);
      expect(raw).not.toContain("internal-host");
      expect(raw).not.toContain("super-secret-key");
      expect(raw).not.toContain("some-model");
    } finally {
      await close();
    }
  });
});
