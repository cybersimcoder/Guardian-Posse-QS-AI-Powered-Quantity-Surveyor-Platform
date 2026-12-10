import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";

const fixture = vi.hoisted(() => ({ transaction: vi.fn() }));
vi.mock("@workspace/db", () => ({ db: { transaction: fixture.transaction } }));
vi.mock("./audit-chain.js", () => ({ appendChainedAuditInTransaction: async () => ({ id: 1 }) }));
vi.mock("../services/governedTrainingBridge.js", () => ({
  canonical: JSON.stringify,
  domainHash: (domain: string, value: string) => createHash("sha256").update(domain + value).digest("hex"),
}));
import { beginCmAttempt, observeCmAttempt, replyCmAttempt } from "./cm-attempt.js";
import { readCollectorWarningCustody } from "../services/auditWarningCustody.js";

let directory: string;
function requestResponse() {
  const headers = new Map<string, string>();
  const req = { method: "POST", path: "/config-items", params: { projectId: "1" },
    body: { title: "private-body-do-not-retain" }, verifiedEmail: "private-actor@example.invalid" } as unknown as Request;
  const res = { locals: {}, setHeader: vi.fn((key: string, value: string) => headers.set(key, value)),
    status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return { req, res: res as unknown as Response, response: res, headers };
}
async function retainedWarning(kind: string, attemptId: string) {
  await vi.waitFor(async () => {
    const result = await readCollectorWarningCustody(directory);
    expect(result.observations).toEqual([expect.objectContaining({ kind, requestId: attemptId })]);
    expect(JSON.stringify(result)).not.toMatch(/private-body|private-actor|private-database/);
    expect(result.authenticated).toBe(false);
  });
}
beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "cm-warning-custody-"));
  await fs.chmod(directory, 0o700);
  vi.stubEnv("GP_AUDIT_WARNING_CUSTODY_DIR", directory);
  fixture.transaction.mockReset().mockImplementation(async run => run({ execute: async () => undefined }));
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(process, "emitWarning").mockImplementation(() => undefined);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await fs.rm(directory, { recursive: true, force: true });
});
describe("CM capture-failure warning custody", () => {
  it("retains a correlated admission warning independently of the unavailable database", async () => {
    fixture.transaction.mockRejectedValueOnce(Error("private-database-failure"));
    const { req, res, response, headers } = requestResponse();
    expect(await beginCmAttempt(req, res)).toBe(false);
    expect(response.status).toHaveBeenCalledWith(503);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ businessDispatched: false }));
    const attemptId = headers.get("X-CM-Attempt-Id")!;
    await retainedWarning("cm-attempt-admission", attemptId);
    const warning = vi.mocked(console.warn).mock.calls[0];
    expect(warning).toHaveLength(1);
    expect(JSON.parse(String(warning[0]))).toMatchObject({
      component: "cm-attempt-evidence", phase: "admission", attemptId,
      captureConfirmed: false, businessOutcomeChanged: false,
    });
  });
  it("retains terminal warning without rewriting or repeating the committed business outcome", async () => {
    const { req, res, response, headers } = requestResponse();
    expect(await beginCmAttempt(req, res)).toBe(true);
    observeCmAttempt(res, "committed", `cm_${"a".repeat(48)}`);
    fixture.transaction.mockRejectedValueOnce(Error("private-database-terminal-failure"));
    await replyCmAttempt(req, res, 200, { row: { id: 1 } });
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({
      row: { id: 1 }, cmAttemptCapture: expect.objectContaining({ status: "terminal_unconfirmed" }),
    }));
    expect(res.locals.cmAttempt.businessOutcome).toBe("committed");
    expect(fixture.transaction).toHaveBeenCalledTimes(2);
    await retainedWarning("cm-attempt-terminal", headers.get("X-CM-Attempt-Id")!);
  });
  it("does not provision storage or lose the explicit failure response when custody is disabled", async () => {
    vi.stubEnv("GP_AUDIT_WARNING_CUSTODY_DIR", "");
    fixture.transaction.mockRejectedValueOnce(Error("private-database-failure"));
    const { req, res, response } = requestResponse();
    expect(await beginCmAttempt(req, res)).toBe(false);
    expect(response.status).toHaveBeenCalledWith(503);
    expect(await fs.readdir(directory)).toEqual([]);
  });
  it("reports unavailable warning storage without changing or retrying the denied operation", async () => {
    vi.stubEnv("GP_AUDIT_WARNING_CUSTODY_DIR", path.join(directory, "not-provisioned"));
    fixture.transaction.mockRejectedValueOnce(Error("private-database-failure"));
    const { req, res, response } = requestResponse();
    expect(await beginCmAttempt(req, res)).toBe(false);
    expect(response.status).toHaveBeenCalledWith(503);
    await vi.waitFor(() => expect(process.emitWarning).toHaveBeenCalledWith(
      expect.any(String), { code: "GP_AUDIT_WARNING_CUSTODY_UNCONFIRMED" }));
    expect(fixture.transaction).toHaveBeenCalledTimes(1);
    expect(await fs.readdir(directory)).toEqual([]);
  });
});
