import { afterAll, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

vi.mock("@workspace/db", () => ({
  db: { execute: vi.fn().mockRejectedValue(new Error("SSC setup unavailable")) },
}));

import sscRouter, { sscTableReady } from "./ssc.js";

describe("SSC bootstrap failure isolation", () => {
  const app = express();
  app.use(sscRouter);
  app.get("/whop/access", (_req, res) => res.json({ route: "whop" }));
  const server = http.createServer(app);
  const ready = new Promise<string>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    });
  });

  afterAll(() => server.close());

  it("leaves unrelated later-mounted API routes reachable when SSC is unavailable", async () => {
    await sscTableReady;
    const url = await ready;

    const unrelated = await fetch(`${url}/whop/access`);
    expect(unrelated.status).toBe(200);
    expect(await unrelated.json()).toEqual({ route: "whop" });

    const ssc = await fetch(`${url}/ssc/bundle-access-request`, { method: "POST" });
    expect(ssc.status).toBe(503);
    expect(await ssc.json()).toMatchObject({ ok: false });
  });
});