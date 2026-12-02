import { describe, expect, it, vi, beforeEach } from "vitest";
import type { Response } from "express";

const { query, verifyToken } = vi.hoisted(() => ({
  query: vi.fn(),
  verifyToken: vi.fn(),
}));
vi.mock("@workspace/db", () => ({ pool: { query } }));
vi.mock("../middleware/security.js", () => ({
  verifyToken,
  requireAdmin: (_req: unknown, res: Response) =>
    res.status(403).json({ error: "Admin fixture unavailable" }),
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock("../lib/inferenceAudit.js", () => ({ logInference: vi.fn().mockResolvedValue({ status: "RECORDED" }) }));
vi.mock("../lib/spiderclawInferencePolicy.js", () => ({ authorizeSpiderclawInference: vi.fn().mockResolvedValue("synthetic:authorization") }));
const { recordInternalAgentActivity, recordInternalActivityInvocation } = vi.hoisted(() => ({
  recordInternalAgentActivity: vi.fn(), recordInternalActivityInvocation: vi.fn(),
}));
vi.mock("../services/internalAgentActivityRecorder.js", () => ({ recordInternalAgentActivity, recordInternalActivityInvocation }));

const command = await import("./sc-command-agent.js");
describe("sc command project scope", () => {
  beforeEach(() => { query.mockReset(); verifyToken.mockReset(); });
  it("keeps unscoped callers unscoped with no project lookup", async () => {
    await expect(command.ledgerScope({ headers: {} }, undefined)).resolves.toBeNull();
    expect(query).not.toHaveBeenCalled();
  });
  it("permits the verified project owner and verified admin", async () => {
    query.mockResolvedValue({ rows: [{ owner_email: "owner@example.com" }] });
    verifyToken.mockReturnValue({ email: "owner@example.com", isAdmin: false });
    await expect(command.ledgerScope({ headers: { authorization: "Bearer owner" } }, 9)).resolves.toEqual({ projectId: 9, actor: "owner@example.com" });
    verifyToken.mockReturnValue({ email: "admin@example.com", isAdmin: true });
    await expect(command.ledgerScope({ headers: { authorization: "Bearer admin" } }, 9)).resolves.toEqual({ projectId: 9, actor: "admin@example.com" });
  });
  it("rejects unauthenticated and non-owner scoped callers", async () => {
    await expect(command.ledgerScope({ headers: {} }, 9)).rejects.toMatchObject({ status: 401 });
    verifyToken.mockReturnValue({ email: "other@example.com", isAdmin: false });
    query.mockResolvedValue({ rows: [{ owner_email: "owner@example.com" }] });
    await expect(command.ledgerScope({ headers: { authorization: "Bearer other" } }, 9)).rejects.toMatchObject({ status: 403 });
  });
  it("accepts a client correlation UUID but rejects malformed scoped correlation", () => {
    expect(command.clientCorrelation({ headers: {} }, "00000000-0000-4000-8000-000000000001")).toBe("00000000-0000-4000-8000-000000000001");
    expect(() => command.clientCorrelation({ headers: {} }, "not-a-uuid")).toThrow(/invalid_operation_id/);
  });
  it("creates distinct attempts for the same client correlation", async () => {
    const correlation = "00000000-0000-4000-8000-000000000001";
    const one = await command.startActivity({ projectId: 9, actor: "owner@example.com" }, "sc-command/propose", "tool:sc-command-propose", correlation);
    const two = await command.startActivity({ projectId: 9, actor: "owner@example.com" }, "sc-command/propose", "tool:sc-command-propose", correlation);
    expect(one?.correlationId).toBe(correlation);
    expect(two?.correlationId).toBe(correlation);
    expect(one?.runId).not.toBe(two?.runId);
    expect(one?.operationId).not.toBe(two?.operationId);
  });
});