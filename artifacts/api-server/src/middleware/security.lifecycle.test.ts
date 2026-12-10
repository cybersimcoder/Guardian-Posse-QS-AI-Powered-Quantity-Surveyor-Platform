import { EventEmitter } from "node:events";
import { createServer, get } from "node:http";
import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const stores = vi.hoisted(() => ({ begin: vi.fn(), retain: vi.fn(), deliver: vi.fn(), direct: vi.fn() }));
vi.mock("../services/apiOperationJournal.js", () => ({
  beginApiOperation: stores.begin, retainApiOperation: stores.retain, deliverApiOperation: stores.deliver,
}));
vi.mock("../services/apiOperationEvidence.js", () => ({ recordApiOperation: stores.direct }));
const { auditMiddleware } = await import("./security.js");
const { readAuditCollectionHealth } = await import("../services/auditCollectionHealth.js");

function request(path = "/api/fixture?private=excluded") {
  const req = Object.assign(new EventEmitter(), {
    path, method: "POST", headers: {}, socket: { remoteAddress: "127.0.0.1" },
    verifiedEmail: undefined as string | undefined, log: { error: vi.fn() },
  });
  const res = Object.assign(new EventEmitter(), { statusCode: 200 });
  const next = vi.fn();
  auditMiddleware(req as any, res as any, next);
  return { req, res, next };
}
async function settled() { await new Promise(resolve => setImmediate(resolve)); }
beforeEach(() => {
  vi.stubEnv("GP_API_AUDIT_JOURNAL_ENABLED", "1");
  vi.clearAllMocks();
  stores.begin.mockResolvedValue(undefined); stores.retain.mockResolvedValue(undefined);
  stores.deliver.mockResolvedValue(true); stores.direct.mockResolvedValue(1);
});
afterEach(async () => { await settled(); vi.unstubAllEnvs(); });

describe("HTTP audit lifecycle capture", () => {
  it("exposes capture lifecycle and admission failures independently of delivery counters", async () => {
    const before = readAuditCollectionHealth() as any;
    stores.begin.mockRejectedValueOnce(new Error("private admission detail"));
    const { res } = request();
    res.emit("finish"); res.emit("close");
    await settled();
    const after = readAuditCollectionHealth() as any;
    expect((after.capture?.started ?? 0) - (before.capture?.started ?? 0)).toBe(1);
    expect((after.capture?.completed ?? 0) - (before.capture?.completed ?? 0)).toBe(1);
    expect((after.capture?.admission ?? 0) - (before.capture?.admission ?? 0)).toBe(1);
    expect(after.state).toBe("attention-required");
    expect(JSON.stringify(after)).not.toContain("private admission detail");
  });
  it("continues routing without waiting for admission, resolves actor after auth, and records finish only once", async () => {
    let release!: () => void;
    stores.begin.mockReturnValueOnce(new Promise<void>(resolve => { release = resolve; }));
    const { req, res, next } = request();
    expect(next).toHaveBeenCalledOnce();
    req.verifiedEmail = "Authenticated@Example.invalid";
    req.path = "/changed-by-child-router";
    res.emit("finish"); res.emit("close"); req.emit("aborted");
    expect(stores.retain).not.toHaveBeenCalled();
    release(); await settled();
    expect(stores.retain).toHaveBeenCalledOnce();
    expect(stores.retain.mock.calls[0]![0]).toMatchObject({
      path: "/api/fixture", userEmail: "authenticated@example.invalid", completion: "completed", statusCode: 200,
    });
    expect(stores.deliver).toHaveBeenCalledOnce();
    expect(stores.begin.mock.calls[0]![0].requestId).toBe(stores.retain.mock.calls[0]![0].requestId);
    expect(JSON.stringify(stores.retain.mock.calls)).not.toContain("excluded");
  });
  it.each(["close", "aborted"])("records %s without inventing a completed status", async event => {
    const { req, res } = request();
    (event === "close" ? res : req).emit(event);
    res.emit("finish"); res.emit("close");
    await settled();
    expect(stores.retain).toHaveBeenCalledOnce();
    expect(stores.retain.mock.calls[0]![0]).toMatchObject({ completion: "interrupted", statusCode: null, userEmail: null });
  });
  it("excludes health without creating journal or response listeners", () => {
    const { res, next } = request("/api/health");
    expect(next).toHaveBeenCalledOnce(); expect(stores.begin).not.toHaveBeenCalled();
    expect(res.listenerCount("finish")).toBe(0);
  });
  it("can retain the terminal observation after failed initial admission", async () => {
    stores.begin.mockRejectedValueOnce(new Error("private database detail"));
    const { req, res } = request(); res.emit("finish"); await settled();
    expect(req.log.error).toHaveBeenCalledWith(expect.objectContaining({ phase: "admission" }), expect.any(String));
    expect(stores.retain).toHaveBeenCalledOnce(); expect(stores.deliver).toHaveBeenCalledOnce();
    expect(JSON.stringify(req.log.error.mock.calls)).not.toContain("private database detail");
  });
  it("does not pretend a failed terminal write was recoverably queued", async () => {
    stores.retain.mockRejectedValueOnce(new Error("private storage detail"));
    const { req, res } = request(); res.emit("finish"); await settled();
    expect(stores.deliver).not.toHaveBeenCalled();
    expect(req.log.error.mock.calls[0]![0].phase).toBe("terminal");
  });
  it.each(["admission", "terminal", "delivery-pending"] as const)(
    "preserves %s warning and adds sanitized connection diagnostics", async phase => {
      const store = phase === "admission" ? stores.begin : phase === "terminal" ? stores.retain : stores.deliver;
      store.mockRejectedValueOnce(Object.assign(Error("private tenant and database URL"), { code: "ECONNRESET" }));
      const { req, res } = request(); res.emit("finish"); await settled();
      expect(req.log.error).toHaveBeenCalledWith(expect.objectContaining({
        phase, failureClass: "connection-unavailable",
        diagnosticScope: "current-process-at-failure-not-incident-root-cause",
      }), expect.any(String));
      expect(JSON.stringify(req.log.error.mock.calls)).not.toContain("private");
    });
  it("reports pending delivery without falling back to an unjournaled duplicate", async () => {
    stores.deliver.mockRejectedValueOnce(new Error("private receipt failure"));
    const { req, res } = request(); res.emit("finish"); await settled();
    expect(req.log.error.mock.calls[0]![0].phase).toBe("delivery-pending");
    expect(stores.direct).not.toHaveBeenCalled();
  });
  it("journals automatically when no activation flag is configured", async () => {
    vi.stubEnv("GP_API_AUDIT_JOURNAL_ENABLED", "");
    const { res } = request(); res.emit("finish"); await settled();
    expect(stores.begin).toHaveBeenCalledOnce();
    expect(stores.retain).toHaveBeenCalledOnce();
    expect(stores.deliver).toHaveBeenCalledOnce();
    expect(stores.direct).not.toHaveBeenCalled();
  });
  it("preserves direct collection only when journal delivery is explicitly disabled", async () => {
    vi.stubEnv("GP_API_AUDIT_JOURNAL_ENABLED", "0");
    const { res } = request(); res.emit("close"); await settled();
    expect(stores.begin).not.toHaveBeenCalled(); expect(stores.direct).toHaveBeenCalledOnce();
    expect(stores.direct.mock.calls[0]![0]).toMatchObject({ completion: "interrupted", statusCode: null });
  });
  it("bounds in-flight audit work and reports saturation without stopping routes", async () => {
    const requests = Array.from({ length: 128 }, () => request());
    const overflow = request();
    expect(overflow.next).toHaveBeenCalledOnce();
    expect(overflow.req.log.error.mock.calls[0]![0].phase).toBe("capacity");
    expect(stores.begin).toHaveBeenCalledTimes(128);
    for (const { res } of requests) res.emit("finish");
    await settled();
    const recovered = request(); recovered.res.emit("finish"); await settled();
    expect(stores.begin).toHaveBeenCalledTimes(129);
  });
  it("captures an actual socket disconnect after response headers without calling it success", async () => {
    const app = express();
    app.use(auditMiddleware);
    app.get("/stream", (req, res) => {
      (req as any).verifiedEmail = "socket-fixture@example.invalid";
      res.write("synthetic-stream-only");
    });
    const server = createServer(app);
    try {
      await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
      const address = server.address() as { port: number };
      await new Promise<void>((resolve, reject) => {
        const client = get(`http://127.0.0.1:${address.port}/stream?private=excluded`, response => {
          response.once("data", () => { response.destroy(); resolve(); });
        });
        client.once("error", reject);
      });
      await vi.waitFor(() => expect(stores.retain).toHaveBeenCalledOnce());
      expect(stores.retain.mock.calls[0]![0]).toMatchObject({
        userEmail: "socket-fixture@example.invalid", completion: "interrupted", statusCode: null, path: "/stream",
      });
    } finally {
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
