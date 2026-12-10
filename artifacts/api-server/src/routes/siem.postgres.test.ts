import express from "express";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertGovernorTestDatabase, governorTestPreflight } from "../../scripts/guardian-governor-test-isolation.js";

vi.mock("../middleware/security.js", () => ({
  getUserEmail: () => "fixture-actor@example.test",
  requireAuth: (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!req.headers.authorization) res.sendStatus(401);
    else next();
  },
  requireAdmin: (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.headers.authorization !== "Bearer fixture-admin") res.sendStatus(403);
    else next();
  },
  requirePlatformAuth: vi.fn(),
  requirePlatformAdmin: vi.fn(),
}));

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe.runIf(process.env.EPHEMERAL_DATABASE_TESTS === "1")("SIEM disposable PostgreSQL evidence", () => {
  it("retains a producer event, restricts readback, and exports a sanitized correlated projection", async () => {
    await governorTestPreflight();
    const { pool } = await import("@workspace/db");
    await assertGovernorTestDatabase(pool);
    const [{ default: audit }, { default: siem }] = await Promise.all([
      import("./audit.js"), import("./siem.js"),
    ]);
    const app = express();
    app.use(express.json());
    app.use(audit);
    app.use("/siem", siem);
    const server = app.listen(0, "127.0.0.1");
    try {
      await new Promise<void>((resolve, reject) => server.once("listening", resolve).once("error", reject));
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      const localFetch = globalThis.fetch;
      const marker = "/private-fixture?value=do-not-export";
      const admin = { Authorization: "Bearer fixture-admin", "Content-Type": "application/json" };
      expect((await localFetch(`${base}/audit/nav`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page: marker, metadata: { private: "do-not-export" } }),
      })).status).toBe(200);
      expect((await localFetch(`${base}/siem/events`)).status).toBe(401);
      expect((await localFetch(`${base}/siem/events`, { headers: { Authorization: "Bearer ordinary" } })).status).toBe(403);
      const read = await localFetch(`${base}/siem/events?limit=1`, { headers: admin });
      expect(read.status).toBe(200);
      const { events: [event] } = await read.json();
      expect(event).toMatchObject({ event_type: "nav", request_path: marker, source_event_ref: expect.stringMatching(/^audit:\d+$/) });
      vi.stubEnv("GP_SIEM_ALLOWED_ORIGINS", "https://collector.example.test");
      const send = vi.fn().mockResolvedValueOnce(new Response(null, { status: 202 }))
        .mockResolvedValueOnce(new Response(null, { status: 503 }));
      vi.stubGlobal("fetch", send);
      const push = async (format: string) => (await localFetch(`${base}/siem/push`, {
        method: "POST", headers: admin,
        body: JSON.stringify({ endpoint: "https://collector.example.test/intake", limit: 1, format }),
      })).json();
      expect(await push("json_array")).toMatchObject({ delivery_state: "HTTP_ACCEPTED_UNVERIFIED", events_sent: 1 });
      expect(await push("cef_syslog")).toMatchObject({ delivery_state: "REJECTED", events_sent: 0 });
      const json = send.mock.calls[0]![1].body as string;
      const cef = send.mock.calls[1]![1].body as string;
      expect(JSON.parse(json)[0]).toMatchObject({
        source_event_ref: event.source_event_ref, timestamp: event.timestamp,
        actor: "redacted", source_ip: null, request_path: null,
      });
      expect(cef).toContain(`cs5=${event.source_event_ref}`);
      expect(json + cef).not.toMatch(/fixture-actor|127\.0\.0\.1|do-not-export|private-fixture/);
      expect(send).toHaveBeenCalledTimes(2);
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
