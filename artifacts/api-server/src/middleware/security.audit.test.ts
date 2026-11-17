import { EventEmitter } from "node:events";
import type { Request, Response } from "express";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
const fixtures = vi.hoisted(() => {
  vi.stubEnv("SESSION_SECRET", "test-only-audit-session-classification-fixture");
  return { completed: vi.fn(), claims: {} as Record<string, Record<string, unknown>> };
});
vi.mock("../services/apiOperationEvidence.js", () => ({ recordApiOperation: fixtures.completed }));
vi.mock("jsonwebtoken", () => ({ default: {
  verify: (token: string) => fixtures.claims[token] ?? null,
  decode: (token: string) => fixtures.claims[token] ?? null,
} }));
vi.mock("../lib/localOperatorAccess.js", async original => ({
  ...await original<typeof import("../lib/localOperatorAccess.js")>(),
  validLocalOperatorClaims: (claims: Record<string, unknown>) => claims.localOperator === true,
}));
import { auditMiddleware, getApiAuditActor } from "./security";
afterAll(() => { vi.unstubAllEnvs(); });
beforeEach(() => {
  vi.stubEnv("GP_API_AUDIT_JOURNAL_ENABLED", "0");
  fixtures.completed.mockReset().mockResolvedValue({});
  fixtures.claims = {};
});
const request = (overrides: Record<string, unknown> = {}) => ({
  headers: { host: "localhost", "x-forwarded-for": "203.0.113.123", "x-request-id": "caller-controlled" },
  socket: { remoteAddress: "127.0.0.1" }, ip: "127.0.0.1", method: "POST", path: "/api/fixture",
  ...overrides,
} as unknown as Request);
describe("receipted request provenance", () => {
  it("generates its own correlation ID and records the direct socket rather than spoofed forwarding headers", async () => {
    const req = request();
    const response = Object.assign(new EventEmitter(), { setHeader: vi.fn(), statusCode: 200 });
    const next = vi.fn();
    auditMiddleware(req, response as unknown as Response, next);
    expect(next).toHaveBeenCalled();
    response.emit("finish");
    await new Promise(resolve => setImmediate(resolve));
    const details = fixtures.completed.mock.calls[0][0];
    expect(details.ipAddress).toBe("127.0.0.1");
    expect(details.requestId).toMatch(/^[a-f0-9-]{36}$/);
    expect(details.requestId).not.toBe("caller-controlled");
    expect(response.setHeader).toHaveBeenCalledWith("X-GP-Audit-Correlation-ID", details.requestId);
    expect(details).toMatchObject({ actor: { kind: "anonymous", subject: null, humanIdentityEstablished: false } });
    expect(details.latencyMs).toBeGreaterThanOrEqual(0);
  });
  it("reads verified identity at response completion, after route authentication", async () => {
    const req = request() as Request & { verifiedEmail?: string };
    const response = Object.assign(new EventEmitter(), { setHeader: vi.fn(), statusCode: 200 });
    auditMiddleware(req, response as unknown as Response, () => { req.verifiedEmail = "account@example.test"; });
    response.emit("finish");
    await new Promise(resolve => setImmediate(resolve));
    expect(fixtures.completed.mock.calls[0][0]).toMatchObject({ userEmail: "account@example.test",
      actor: { kind: "authenticated-account", subject: "account@example.test", humanIdentityEstablished: false } });
  });
  it("never promotes a user-supplied email header to authenticated attribution", () => {
    const actor = getApiAuditActor(request({ headers: { host: "localhost", "x-user-email": "claimed@example.test" } }));
    expect(actor).toEqual({ kind: "unverified-claim", subject: null, source: "none", humanIdentityEstablished: false });
  });
  it("labels a verified loopback installation session as a device operator, not a human", () => {
    fixtures.claims.installation = { source: "platform", sub: "fixture-installation", email: "device@local.invalid",
      role: "operator", localOperator: true };
    const req = request({ headers: { host: "localhost", authorization: "Bearer installation" }, verifiedEmail: "device@local.invalid" });
    expect(getApiAuditActor(req)).toEqual({ kind: "installation-operator", subject: "fixture-installation",
      source: "platform-session", humanIdentityEstablished: false });
  });
});
