import { describe, expect, it, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import mintLayer3SupportRouter from "./mint-layer3-support.js";

let server: http.Server;
let baseUrl: string;
const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use(mintLayer3SupportRouter);
  const next = http.createServer(app);
  next.listen(0, "127.0.0.1", () => {
    server = next;
    baseUrl = `http://127.0.0.1:${(next.address() as AddressInfo).port}`;
    resolve();
  });
  next.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((resolve, reject) => server?.close((error) => error ? reject(error) : resolve()));
});

describe("MINT Layer 3 route auth", () => {
  it("requires authentication for the manifest", async () => {
    await serverReady;
    expect((await fetch(`${baseUrl}/mint-layer3/support-manifest`)).status).toBe(401);
  });

  it("requires authentication for decisions", async () => {
    await serverReady;
    const response = await fetch(`${baseUrl}/mint-layer3/support-decision`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(response.status).toBe(401);
  });

  it.each([
    ["GET", "/mint-layer3/qualification-gates"],
    ["POST", "/mint-layer3/qualification-evaluate"],
    ["POST", "/mint-layer3/evidence"],
    ["GET", "/mint-layer3/evidence"],
    ["GET", "/mint-layer3/evidence/1"],
    ["POST", "/mint-layer3/evidence/1/approve"],
  ])("requires authentication for %s %s", async (method, path) => {
    await serverReady;
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: method === "POST" ? { "content-type": "application/json" } : undefined,
      body: method === "POST" ? "{}" : undefined,
    });
    expect(response.status).toBe(401);
  });
});