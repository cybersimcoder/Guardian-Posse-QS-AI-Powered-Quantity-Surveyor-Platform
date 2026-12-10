// ── Module-integrity smoke: secure-meet-notify route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { describe, it, expect } from "vitest";
import express from "express";
import { createServer } from "node:http";
import { once } from "node:events";

describe("secure-meet-notify route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./secure-meet-notify.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof mod[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
  it("blocks real delivery and fake receipt issuance at canonical and legacy paths", async () => {
    const { default: router } = await import("./secure-meet-notify.js");
    const app = express(); app.use(express.json()); app.use("/api", router);
    const server = createServer(app);
    server.listen(0, "127.0.0.1"); await once(server, "listening");
    try {
      const port = (server.address() as { port: number }).port;
      for (const path of ["/api/secure-meet/notify", "/api/api/secure-meet/notify"]) {
        const response = await fetch(`http://127.0.0.1:${port}${path}`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "invite", roomId: "test-room", attendees: ["synthetic@example.invalid"] }),
        });
        expect(response.status).toBe(410);
        const result = await response.json() as Record<string, unknown>;
        expect(result.emailsSent).toBe(0); expect(result.tag).toBeUndefined(); expect(result.receiptId).toBeUndefined();
      }
    } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
  });
});
