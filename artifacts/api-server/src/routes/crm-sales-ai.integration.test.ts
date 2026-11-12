import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { db, pool, crmContacts, crmDeals, crmMeetings, crmSalesAiRuns, crmAuditLog } from "@workspace/db";
import { eq } from "drizzle-orm";
import { generateToken, generateClerkExchangeToken } from "../middleware/security.js";
import { crmSalesAiRouter } from "./crm-sales-ai.js";
import { CRM_SALES_AI_DDL } from "../services/crmSalesAiSchema.js";
import { SALES_AI_PREVIEW_TTL_MS, salesAiHash } from "../services/crmSalesAi.js";

const auditControl = vi.hoisted(() => ({ calls: 0, failAt: 0 }));
vi.mock("../services/crmAuditLog.js", async importOriginal => {
  const original = await importOriginal<typeof import("../services/crmAuditLog.js")>();
  return { ...original, appendCrmAuditLogInTransaction: async (...args: Parameters<typeof original.appendCrmAuditLogInTransaction>) => {
    auditControl.calls++;
    if (auditControl.calls === auditControl.failAt) throw Error("disposable audit failure");
    return original.appendCrmAuditLogInTransaction(...args);
  } };
});

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("approved CRM AI — disposable PostgreSQL and simulated provider", () => {
  let server: Server, base: string, contactId: number, otherContactId: number, dealId: number;
  const nativeFetch = globalThis.fetch;
  const ownerEmail = "sales-governance-fixture@example.test";
  const auth = () => generateClerkExchangeToken(ownerEmail, false, "user_SalesFixture1");
  const output = { summary: "Recorded source only.", talkingPoints: ["Custom application development."],
    questions: ["Would a calculator help?"], draftEmail: "A draft, not sent.", limitations: ["Needs are unverified."] };
  let provider: ReturnType<typeof vi.fn>;
  async function request(path = "", body?: object, token: string | null = auth()) {
    const response = await nativeFetch(`${base}${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json() };
  }
  const preview = async (extra = {}) => (await request("", { contactId, dealId, ...extra })).body;
  const approve = (run: any) => request(`/${run.id}/generate`, {
    inputHash: run.inputHash, approveExternalProcessing: true, confirmNoRestrictedData: true,
  });
  const history = () => request(`?contactId=${contactId}`);
  beforeAll(async () => {
    await pool.query(CRM_SALES_AI_DDL);
    [contactId, otherContactId] = await Promise.all(["Approved", "Other"].map(async firstName => {
      const [row] = await db.insert(crmContacts).values({
        firstName, lastName: "Fixture", company: "Synthetic Test Company",
        email: "never-share@example.test", phone: "555-0100", notes: "PRIVATE NOTES MUST NOT LEAVE",
        tags: ["PRIVATE-TAG"], stage: "qualified",
      }).returning();
      return row.id;
    }));
    const [deal] = await db.insert(crmDeals).values({
      contactId, title: "Calculator discovery", value: 4500, stage: "proposal", probability: 25,
    }).returning();
    dealId = deal.id;
    await db.insert(crmMeetings).values({
      contactId, dealId, title: "Logged discovery", meetingType: "discovery", heldAt: new Date(),
      notes: "PRIVATE MEETING NOTES",
    });
    const app = express(); app.use(express.json()); app.use("/crm", crmSalesAiRouter);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server.on("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/crm/sales-ai/runs`;
  });
  beforeEach(() => {
    auditControl.calls = 0; auditControl.failAt = 0;
    vi.stubEnv("AI_INTEGRATIONS_OPENAI_BASE_URL", "https://crm-ai-provider.invalid");
    vi.stubEnv("AI_INTEGRATIONS_OPENAI_API_KEY", "disposable-fixture-key");
    provider = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(output) } }] }), {
      status: 200, headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", (...args: Parameters<typeof fetch>) =>
      String(args[0]).startsWith("https://crm-ai-provider.invalid") ? provider(...args) : nativeFetch(...args));
  });
  afterAll(async () => {
    vi.unstubAllGlobals(); vi.unstubAllEnvs();
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  });
  it("requires real authentication and explicit approval; preview excludes private fields", async () => {
    expect((await request("", { contactId }, null)).status).toBe(401);
    const run = await preview();
    expect(run.status).toBe("preview");
    expect(run.checksumValid).toBe(true);
    expect(run.requestJson).not.toContain("never-share@example.test");
    expect(run.requestJson).not.toContain("PRIVATE NOTES");
    expect(run.requestJson).not.toContain("PRIVATE MEETING NOTES");
    expect(run.requestJson).not.toContain("PRIVATE-TAG");
    expect(salesAiHash(run.requestJson)).toBe(run.inputHash);
    expect(provider).not.toHaveBeenCalled();
    expect((await request(`/${run.id}/generate`, { inputHash: run.inputHash })).status).toBe(400);
    expect((await request(`/${run.id}/generate`, { inputHash: run.inputHash, approveExternalProcessing: false, confirmNoRestrictedData: true })).status).toBe(400);
    expect(provider).not.toHaveBeenCalled();
  });
  it("retains exact provider input and output, records review, and reloads without executing again", async () => {
    const run = await preview();
    const result = await approve(run);
    expect(result.status).toBe(200);
    expect(result.body.status).toBe("completed");
    expect(result.body.reviewedAt).toBeNull();
    expect(result.body.approvedBy).toBe(ownerEmail);
    expect(result.body.checksumValid).toBe(true);
    expect(provider.mock.calls[0][1].body).toBe(run.requestJson);
    expect(JSON.parse(result.body.outputJson)).toEqual(output);
    expect((await approve(run)).body.id).toBe(run.id);
    expect(provider).toHaveBeenCalledTimes(1);
    expect((await request(`/${run.id}/review`, { outputHash: result.body.outputHash, attestReviewed: false })).status).toBe(400);
    const reviewed = await request(`/${run.id}/review`, { outputHash: result.body.outputHash, attestReviewed: true });
    expect(reviewed.body.reviewedBy).toBe(ownerEmail);
    expect(reviewed.body.reviewedAt).not.toBeNull();
    expect((await history()).body.find((r: any) => r.id === run.id).outputJson).toBe(result.body.outputJson);
    expect(provider).toHaveBeenCalledTimes(1);
  });
  it("does not join another account or matching legacy-email history to Clerk ownership", async () => {
    const run = await preview();
    for (const token of [generateToken(ownerEmail, false), generateClerkExchangeToken(ownerEmail, false, "user_OtherFixture2")]) {
      expect((await request(`/${run.id}/generate`, { inputHash: run.inputHash, approveExternalProcessing: true, confirmNoRestrictedData: true }, token)).status).toBe(404);
      expect((await request(`?contactId=${contactId}`, undefined, token)).body).toEqual([]);
    }
    expect(provider).not.toHaveBeenCalled();
  });
  it("rejects stale sources, expired previews, wrong hashes and mismatched opportunities before provider use", async () => {
    expect((await request("", { contactId: otherContactId, dealId })).status).toBe(409);
    const changed = await preview();
    await db.update(crmContacts).set({ title: "Changed after preview" }).where(eq(crmContacts.id, contactId));
    expect((await approve(changed)).status).toBe(409);
    const expired = await preview();
    await db.update(crmSalesAiRuns).set({ createdAt: new Date(Date.now() - SALES_AI_PREVIEW_TTL_MS - 1000) }).where(eq(crmSalesAiRuns.id, expired.id));
    expect((await approve(expired)).status).toBe(409);
    expect((await approve({ ...expired, inputHash: "0".repeat(64) })).status).toBe(409);
    expect(provider).not.toHaveBeenCalled();
  });
  it("allows only one concurrent execution for a run", async () => {
    const run = await preview();
    const results = await Promise.all([approve(run), approve(run)]);
    expect(results.some(r => r.status === 200)).toBe(true);
    expect(results.every(r => [200, 409].includes(r.status))).toBe(true);
    expect(provider).toHaveBeenCalledTimes(1);
  });
  it("fails explicitly on malformed provider output and never retries an attempted run", async () => {
    const run = await preview();
    provider.mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] })));
    expect((await approve(run)).status).toBe(502);
    const saved = (await history()).body.find((r: any) => r.id === run.id);
    expect(saved.status).toBe("failed");
    expect(saved.outputJson).toBeNull();
    expect((await approve(run)).status).toBe(409);
    expect(provider).toHaveBeenCalledTimes(1);
  });
  it("fails closed before sending when the audit transaction cannot retain approval", async () => {
    const run = await preview();
    auditControl.failAt = auditControl.calls + 1;
    expect((await approve(run)).status).toBe(503);
    expect(provider).not.toHaveBeenCalled();
    expect((await history()).body.find((r: any) => r.id === run.id).status).toBe("preview");
  });
  it("keeps interrupted post-provider persistence unresolved, not falsely failed or re-executed", async () => {
    const run = await preview();
    auditControl.failAt = auditControl.calls + 2;
    expect((await approve(run)).status).toBe(503);
    const saved = (await history()).body.find((r: any) => r.id === run.id);
    expect(saved.status).toBe("running");
    expect(saved.outputJson).toBeNull();
    expect((await approve(run)).status).toBe(409);
    expect(provider).toHaveBeenCalledTimes(1);
  });
  it("requires authenticated owner, explicit acknowledgement, matching checksum and a stale attempt for closure", async () => {
    const run = await preview();
    const body = { inputHash: run.inputHash, attestOutcomeUnknown: true };
    expect((await request(`/${run.id}/resolve`, body, null)).status).toBe(401);
    expect((await request(`/${run.id}/resolve`, body, generateToken(ownerEmail, false))).status).toBe(404);
    expect((await request(`/${run.id}/resolve`, { inputHash: run.inputHash })).status).toBe(400);
    expect((await request(`/${run.id}/resolve`, body)).status).toBe(409);
    await db.update(crmSalesAiRuns).set({ status: "running", approvedBy: ownerEmail, approvedAt: new Date() }).where(eq(crmSalesAiRuns.id, run.id));
    expect((await request(`/${run.id}/resolve`, body)).status).toBe(409);
    await db.update(crmSalesAiRuns).set({ approvedAt: new Date(Date.now() - 180000) }).where(eq(crmSalesAiRuns.id, run.id));
    expect((await request(`/${run.id}/resolve`, { ...body, inputHash: "0".repeat(64) })).status).toBe(409);
    expect(provider).not.toHaveBeenCalled();
  });

  it("closes an interrupted paid attempt idempotently without another provider call", async () => {
    const run = await preview();
    auditControl.failAt = auditControl.calls + 2;
    expect((await approve(run)).status).toBe(503);
    auditControl.failAt = 0;
    await db.update(crmSalesAiRuns).set({ approvedAt: new Date(Date.now() - 180000) }).where(eq(crmSalesAiRuns.id, run.id));
    const body = { inputHash: run.inputHash, attestOutcomeUnknown: true };
    const responses = await Promise.all([request(`/${run.id}/resolve`, body), request(`/${run.id}/resolve`, body)]);
    for (const response of responses) {
      expect(response.status).toBe(200);
      expect(response.body.status).toBe("interrupted");
      expect(response.body.requestJson).toBe(run.requestJson);
      expect(response.body.outputJson).toBeNull();
      expect(response.body.completedAt).toBeNull();
      expect(response.body.error).toContain("charges");
    }
    const entries = await db.select().from(crmAuditLog).where(eq(crmAuditLog.entityId, run.id));
    expect(entries.filter(e => e.action === "sales_ai.interruption_acknowledged_no_retry")).toHaveLength(1);
    expect((await approve(run)).status).toBe(409);
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it("rolls back closure if its audit cannot be retained", async () => {
    const run = await preview();
    await db.update(crmSalesAiRuns).set({ status: "running", approvedBy: ownerEmail, approvedAt: new Date(Date.now() - 180000) }).where(eq(crmSalesAiRuns.id, run.id));
    auditControl.failAt = auditControl.calls + 1;
    expect((await request(`/${run.id}/resolve`, { inputHash: run.inputHash, attestOutcomeUnknown: true })).status).toBe(503);
    expect((await history()).body.find((r: any) => r.id === run.id).status).toBe("running");
    expect(provider).not.toHaveBeenCalled();
  });

  it("retains a late provider response after an interrupted-state acknowledgement", async () => {
    const run = await preview();
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    provider.mockImplementationOnce(async () => {
      await gate;
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(output) } }] }));
    });
    const result = approve(run);
    try {
      await vi.waitFor(() => expect(provider).toHaveBeenCalledTimes(1));
      await db.update(crmSalesAiRuns).set({ approvedAt: new Date(Date.now() - 180000) }).where(eq(crmSalesAiRuns.id, run.id));
      expect((await request(`/${run.id}/resolve`, { inputHash: run.inputHash, attestOutcomeUnknown: true })).body.status).toBe("interrupted");
    } finally { release(); }
    const completed = await result;
    expect(completed.status).toBe(200);
    expect(completed.body.status).toBe("completed");
    expect(completed.body.error).toBeNull();
    expect(completed.body.checksumValid).toBe(true);
    expect(completed.body.reviewedAt).toBeNull();
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it("exports the exact approved request with its reviewed draft, not newer CRM data", async () => {
    const run = await preview();
    expect((await request(`/${run.id}/handoff`)).status).toBe(409);
    const completed = (await approve(run)).body;
    expect((await request(`/${run.id}/handoff`)).status).toBe(409);
    await request(`/${run.id}/review`, { outputHash: completed.outputHash, attestReviewed: true });
    await db.update(crmContacts).set({ title: "New title after approved generation" }).where(eq(crmContacts.id, contactId));
    const exported = await request(`/${run.id}/handoff`);
    expect(exported.status).toBe(200);
    expect(salesAiHash(exported.body.payloadJson)).toBe(exported.body.sha256);
    const payload = JSON.parse(exported.body.payloadJson);
    expect(payload.run.requestJson).toBe(run.requestJson);
    expect(payload.run.outputJson).toBe(completed.outputJson);
    expect(payload.run.outputHash).toBe(completed.outputHash);
    expect(payload.run.reviewedBy).toBe(ownerEmail);
    expect(payload.run.requestJson).not.toContain("New title after approved generation");
    expect(payload.authority).toContain("not compliance approval");
    expect((await request(`/${run.id}/handoff`)).body).toEqual(exported.body);
    expect(provider).toHaveBeenCalledTimes(1);
    expect((await request(`/${run.id}/handoff`, undefined, null)).status).toBe(401);
    expect((await request(`/${run.id}/handoff`, undefined, generateToken(ownerEmail, false))).status).toBe(404);
    await db.update(crmSalesAiRuns).set({ outputJson: '{"changed":true}' }).where(eq(crmSalesAiRuns.id, run.id));
    expect((await request(`/${run.id}/handoff`)).status).toBe(409);
  });

  it("exposes checksum damage and blocks review rather than treating hashes as signatures", async () => {
    const run = await preview();
    const result = await approve(run);
    await db.update(crmSalesAiRuns).set({ outputJson: '{"edited":true}' }).where(eq(crmSalesAiRuns.id, run.id));
    const saved = (await history()).body.find((r: any) => r.id === run.id);
    expect(saved.checksumValid).toBe(false);
    expect((await request(`/${run.id}/review`, { outputHash: result.body.outputHash, attestReviewed: true })).status).toBe(409);
  });
});
