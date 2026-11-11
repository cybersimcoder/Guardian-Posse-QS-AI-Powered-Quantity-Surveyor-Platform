import express from "express";
import http from "node:http";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.doUnmock("@workspace/db");
});

it("keeps a missing CRM base table local to CRM instead of crashing shared telemetry", async () => {
  vi.stubEnv("EPHEMERAL_DATABASE_TESTS", "1");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.doMock("@workspace/db", async () => {
    const actual = await vi.importActual<typeof import("@workspace/db")>("@workspace/db");
    return {
      ...actual,
      pool: {
        ...actual.pool,
        query: () => Promise.reject(Object.assign(new Error("relation crm_contacts does not exist"), { code: "42P01" })),
      },
    };
  });
  const { crmClientsRouter } = await import("./crm-clients.js");
  // Let the rejection settle before any CRM caller awaits it. An unhandled
  // rejection here fails Vitest and would trigger the API's fatal boot handler.
  await new Promise(resolve => setTimeout(resolve, 10));
  expect(log).toHaveBeenCalledWith("[crm-clients] invoice schema unavailable", { code: "42P01" });
  const app = express();
  app.get("/independent-status", (_req, res) => res.json({ available: true }));
  app.use(crmClientsRouter);
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test listener missing");
    const base = `http://127.0.0.1:${address.port}`;
    expect((await fetch(`${base}/independent-status`)).status).toBe(200);
    expect((await fetch(`${base}/clients`)).status).toBe(500);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
