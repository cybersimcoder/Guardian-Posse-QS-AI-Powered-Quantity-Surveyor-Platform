import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import router from "./spiderclaw-core.js";

describe("SpiderClaw pipeline administrator boundary", () => {
  let server: Server;
  let origin: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use("/spiderclaw", router);
    server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  });

  it.each([
    ["GET", "status"], ["GET", "log"], ["GET", "connections"], ["GET", "config"],
    ["POST", "pull"], ["POST", "push"], ["POST", "retry-push"], ["POST", "test-connection"],
    ["PUT", "config"],
  ])("denies anonymous %s pipeline/%s before host/provider access", async (method, path) => {
    const response = await fetch(`${origin}/spiderclaw/pipeline/${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(method !== "GET" ? { body: "{}" } : {}),
    });
    expect(response.status).toBe(401);
    expect(response.headers.get("content-type")).toContain("application/json");
    const result = await response.json();
    expect(result).not.toHaveProperty("relay");
    expect(result).not.toHaveProperty("records");
  });
});