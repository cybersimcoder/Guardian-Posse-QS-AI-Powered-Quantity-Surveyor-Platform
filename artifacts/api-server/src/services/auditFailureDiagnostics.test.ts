import { describe, expect, it, vi } from "vitest";
vi.mock("@workspace/db", () => ({ pool: { get totalCount() { return 10; }, idleCount: 0, waitingCount: 3 } }));
import { auditFailureDiagnostics } from "./auditFailureDiagnostics.js";
import { pool } from "@workspace/db";

describe("bounded audit failure diagnostics", () => {
  it.each([
    ["53300", "connection-limit"], ["57014", "query-cancelled"],
    ["55P03", "lock-unavailable"], ["40001", "transaction-conflict"],
    ["40P01", "transaction-conflict"], ["ETIMEDOUT", "connection-timeout"],
    ["ECONNRESET", "connection-unavailable"], ["57P01", "connection-unavailable"],
    ["private-code", "unknown"],
  ])("classifies %s without retaining error content", (code, failureClass) => {
    const result = auditFailureDiagnostics({ code, message: "private SQL and connection string",
      detail: "private tenant", stack: "private stack", cause: { message: "private cause" } });
    expect(result).toEqual({ failureClass, poolSnapshot: { total: 10, idle: 0, waiting: 3 },
      diagnosticScope: "current-process-at-failure-not-incident-root-cause" });
    expect(JSON.stringify(result)).not.toContain("private");
  });
  it.each(["timeout exceeded when trying to connect", "Connection terminated due to connection timeout"])(
    "does not claim pool saturation or provider outage from %s", message => {
      expect(auditFailureDiagnostics(Error(message)).failureClass).toBe("connection-acquisition-timeout");
    });
  it.each([undefined, null, "private error", { message: "timeout private SQL" }])(
    "bounds unknown errors", error => {
      expect(auditFailureDiagnostics(error).failureClass).toBe("unknown");
    });
  it("classifies a wrapped driver failure without retaining wrapper query text", () => {
    const result = auditFailureDiagnostics({ message: "private failed query and params",
      cause: { code: "57P01", message: "private database session" } });
    expect(result.failureClass).toBe("connection-unavailable");
    expect(JSON.stringify(result)).not.toContain("private");
  });
  it("bounds cyclic and deeply nested error causes", () => {
    const cyclic: { cause?: unknown } = {}; cyclic.cause = cyclic;
    expect(auditFailureDiagnostics(cyclic).failureClass).toBe("unknown");
    expect(auditFailureDiagnostics({ cause: { cause: { cause: { code: "ETIMEDOUT" } } } }).failureClass).toBe("unknown");
  });
  it("does not let a throwing error accessor replace the original failure", () => {
    expect(auditFailureDiagnostics({ get code() { throw Error("private"); } }))
      .toMatchObject({ failureClass: "unknown", poolSnapshot: null });
  });
  it("does not retain invalid pool counters", () => {
    const total = vi.spyOn(pool, "totalCount", "get").mockReturnValue(-1);
    try { expect(auditFailureDiagnostics().poolSnapshot?.total).toBeNull(); }
    finally { total.mockRestore(); }
  });
});
