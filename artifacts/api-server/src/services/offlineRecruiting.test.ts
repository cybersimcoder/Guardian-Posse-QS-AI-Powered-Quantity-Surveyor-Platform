import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { recruitingInput, parseRecruitingResult, createRecruitingJob,
  listRecruitingJobs, claimRecruitingJob, finishRecruitingJob, reviewRecruitingJob, cancelRecruitingJob } from "./offlineRecruiting.js";

// Only the platform/architecture gate is simulated. Transport restrictions
// below still exercise the real loopback and proxy-header checks.
vi.mock("../lib/localOperatorAccess.js", async original => ({
  ...await original<typeof import("../lib/localOperatorAccess.js")>(),
  localOperatorRuntimeEnabled: () => true,
}));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!req.headers.authorization) return res.status(401).json({ error: "Authentication required" });
    req.verifiedEmail = "offline-test-installation@local.invalid"; next();
  },
  getUserEmail: (req: any) => req.verifiedEmail,
  isVerifiedLocalOperatorRequest: (req: any) => req.headers.authorization === "Bearer native-test-session",
}));
import { offlineRecruitingRouter } from "../routes/crm-offline-recruiting.js";
const app = express(); app.use(express.json()); app.use("/api/crm/offline-recruiting", offlineRecruitingRouter);
const route = "/api/crm/offline-recruiting";
let server: Server;
let origin = "";
beforeAll(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test HTTP listener unavailable");
  origin = `http://127.0.0.1:${address.port}`;
});
afterAll(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
const get = (headers: Record<string, string> = {}) =>
  fetch(origin + route, { headers, signal: AbortSignal.timeout(3000) });
describe("offline recruiting admission and schema", () => {
  it("requires auth and a verified installation session, not a cloud account", async () => {
    expect((await get()).status).toBe(401);
    expect((await get({ Authorization: "Bearer cloud-test-session" })).status).toBe(403);
  });
  it("rejects LAN/proxy-origin traffic even with a simulated local token", async () => {
    for (const headers of [{ Origin: "https://example.com" }, { "X-Forwarded-For": "127.0.0.1" }]) {
      const r = await get({ Authorization: "Bearer native-test-session", ...headers });
      expect(r.status).toBe(403);
    }
  });
  it("requires bounded source text and role evidence for matches/drafts", () => {
    expect(() => recruitingInput.parse({ label: "A", kind: "resume", resumeText: "" })).toThrow();
    expect(() => recruitingInput.parse({ label: "A", kind: "match", resumeText: "skills" })).toThrow();
    expect(() => recruitingInput.parse({ label: "A", kind: "outreach", resumeText: "skills", jobText: "x".repeat(30001) })).toThrow();
  });
  it("does not accept fabricated extra fields or structurally invalid model results", () => {
    expect(() => parseRecruitingResult("outreach", { subject: "hi", body: "draft", send: true })).toThrow();
    expect(() => parseRecruitingResult("match", { matchedSkills: "not an array", missingSkills: [], assessment: "" })).toThrow();
    expect(() => parseRecruitingResult("resume", {})).toThrow();
  });
});
const owner = `offline-test-${randomUUID()}@local.invalid`;
const other = `offline-test-${randomUUID()}@local.invalid`;
const enabled = process.env.EPHEMERAL_DATABASE_TESTS === "1";
const profile = { firstName: "Test", lastName: "Candidate", email: "", phone: "", title: "Engineer", skills: ["local skill"], summary: "Fixture only" };
describe.runIf(enabled)("offline recruiting disposable PostgreSQL custody", () => {
  afterAll(async () => { await pool.query("DELETE FROM gp_offline_recruiting WHERE owner=ANY($1)", [[owner, other]]); });
  it.each([
    ["resume", profile],
    ["match", { matchedSkills: ["local skill"], missingSkills: ["other skill"], assessment: "Review only" }],
    ["outreach", { subject: "Draft", body: "Unsent fixture message" }],
  ] as const)("persists %s results across independent reads, then retains operator review", async (kind, result) => {
    const input = recruitingInput.parse({ label: `Fixture ${kind}`, kind, resumeText: "Local fixture", jobText: "Fixture role" });
    const job = await createRecruitingJob(owner, input);
    const claims = await Promise.all([claimRecruitingJob(owner, job.id), claimRecruitingJob(owner, job.id)]);
    expect(claims.filter(Boolean)).toHaveLength(1);
    const claim = claims.find(Boolean);
    expect(await finishRecruitingJob(other, job.id, claim.lease, { result, model: "local-fixture" })).toBeNull();
    expect(await finishRecruitingJob(owner, job.id, randomUUID(), { result, model: "local-fixture" })).toBeNull();
    const saved = await finishRecruitingJob(owner, job.id, claim.lease, { result, model: "local-fixture" });
    expect(saved.status).toBe("needs_review");
    expect((await listRecruitingJobs(owner)).find(row => row.id === job.id)?.result).toEqual(result);
    expect((await listRecruitingJobs(other)).some(row => row.id === job.id)).toBe(false);
    expect(await finishRecruitingJob(owner, job.id, claim.lease, { result, model: "local-fixture" })).toBeNull();
    const reviewed = await reviewRecruitingJob(owner, job.id, { reviewed: true, result });
    expect(reviewed.status).toBe("approved"); expect(reviewed.result).toEqual(result);
  });
  it("cancel revokes a running save lease, preserves terminal state and does not retry", async () => {
    const job = await createRecruitingJob(owner, recruitingInput.parse({ label: "Cancel", kind: "resume", resumeText: "Fixture" }));
    const claim = await claimRecruitingJob(owner, job.id);
    expect((await cancelRecruitingJob(owner, job.id)).status).toBe("cancelled");
    expect(await finishRecruitingJob(owner, job.id, claim.lease, { result: profile, model: "local-fixture" })).toBeNull();
    expect(await claimRecruitingJob(owner, job.id)).toBeNull();
  });
  it("invalid output rolls back and can record explicit failure without saving a profile", async () => {
    const job = await createRecruitingJob(owner, recruitingInput.parse({ label: "Failure", kind: "resume", resumeText: "Fixture" }));
    const claim = await claimRecruitingJob(owner, job.id);
    await expect(finishRecruitingJob(owner, job.id, claim.lease, { result: {}, model: "local" })).rejects.toThrow();
    const failed = await finishRecruitingJob(owner, job.id, claim.lease, { error: "Fixture failure" });
    expect(failed.status).toBe("failed"); expect(failed.result).toBeNull();
  });
  it("expires interrupted execution instead of reporting completion", async () => {
    const job = await createRecruitingJob(owner, recruitingInput.parse({ label: "Expire", kind: "resume", resumeText: "Fixture" }));
    const claim = await claimRecruitingJob(owner, job.id);
    await pool.query("UPDATE gp_offline_recruiting SET lease_until=now()-interval '1 second' WHERE id=$1 AND owner=$2", [job.id, owner]);
    expect(await finishRecruitingJob(owner, job.id, claim.lease, { result: profile, model: "local" })).toBeNull();
    const expired = (await listRecruitingJobs(owner)).find(row => row.id === job.id);
    expect(expired.status).toBe("failed"); expect(expired.error).toContain("unknown");
  });
});
