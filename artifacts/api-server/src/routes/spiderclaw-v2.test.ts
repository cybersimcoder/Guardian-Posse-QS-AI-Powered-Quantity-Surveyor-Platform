import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { SpiderClawV2 } from "../lib/spiderclaw-v2.js";
vi.mock("../lib/relayHeartbeatV1.js", async original => ({
  ...await original<typeof import("../lib/relayHeartbeatV1.js")>(),
  heartbeatCustodySummary: vi.fn(async () => ({ available: true, states: {} })),
}));

// The existing session verifier is tested separately. These isolated API tests
// exercise its verified-identity/admin boundary, not the database or live auth.
vi.mock("../middleware/security.js", async original => ({
  ...await original<typeof import("../middleware/security.js")>(),
  requireAuth(req: Request, res: Response, next: NextFunction) {
    const tokens: Record<string, { owner: string; admin: boolean }> = {
      "Bearer fixture-owner": { owner: "owner@example.test", admin: true },
      "Bearer fixture-other": { owner: "other@example.test", admin: true },
      "Bearer fixture-viewer": { owner: "owner@example.test", admin: false },
    };
    const actor = tokens[req.headers.authorization ?? ""];
    if (!actor) { res.status(401).json({ error: "Authentication required" }); return; }
    res.locals.actor = actor; next();
  },
  requireAdmin(_req: Request, res: Response, next: NextFunction) {
    if (!res.locals.actor.admin) { res.status(403).json({ error: "Admin access required" }); return; } next();
  },
  getUserEmail(req: Request) { return req.res?.locals.actor?.owner ?? null; },
}));
import { createSpiderClawV2Router } from "./spiderclaw-v2.js";

describe("SpiderClaw V2 scoped HTTP integration", () => {
  let server: Server;
  let directory: string;
  let base: string;
  let service: SpiderClawV2;
  let queued: (() => void)[];
  beforeEach(async () => {
    directory = mkdtempSync(path.join(os.tmpdir(), "spiderclaw-v2-api-")); queued = [];
    service = new SpiderClawV2({ directory, root: directory, key: randomBytes(32).toString("hex"), readDigest: async () => createHash("sha256").update("isolated source fixture").digest("hex"), schedule: run => { queued.push(run); } });
    const app = express(); app.use(express.json()); app.use("/api/vgs/spiderclaw-v2", createSpiderClawV2Router(() => service));
    server = app.listen(0); await new Promise<void>(resolve => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/vgs/spiderclaw-v2`;
  });
  afterEach(async () => { await new Promise<void>(resolve => server.close(() => resolve())); rmSync(directory, { recursive: true, force: true }); });
  const request = async (suffix: string, body?: unknown, token = "fixture-owner") => {
    const response = await fetch(base + suffix, { method: body === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, data: await response.json() };
  };
  it("restricts recovery to approved administrator requests without requiring a baseline", async () => {
    expect((await request("/relay", undefined, "")).status).toBe(401);
    expect((await request("/relay", undefined, "fixture-viewer")).status).toBe(403);
    const status = await request("/relay");
    expect(status.status).toBe(200);
    expect(status.data).not.toHaveProperty("jwtSecret");
    expect(status.data).toHaveProperty("persistence");
    expect((await request("/relay/recover", { approved: true }, "fixture-viewer")).status).toBe(403);
    expect((await request("/relay/recover", { approved: false })).status).toBe(400);
  });
  const baseline = async () => {
    const p = await request("/baselines/preview", { artifactIds: ["readonly-command"] }); expect(p.status).toBe(201);
    const b = await request("/baselines", { previewId: p.data.preview.id, approved: true, policy: "integrity-readonly-v2" }); expect(b.status).toBe(201);
    return b.data.baseline;
  };
  it("requires authenticated owner scope and admin mutations without restricting owner visibility", async () => {
    expect((await request("", undefined, "")).status).toBe(401);
    expect((await request("", undefined, "forged")).status).toBe(401);
    expect((await request("", undefined, "fixture-viewer")).status).toBe(200);
    expect((await request("/baselines/preview", { artifactIds: ["readonly-command"] }, "fixture-viewer")).status).toBe(403);
  });
  it("integrates preview approval, running, stop, owner refresh and duplicate protection", async () => {
    const b = await baseline(); const requestId = randomUUID();
    const input = { baselineId: b.id, operation: "verify-baseline", approved: true, requestId };
    const started = await request("/jobs", input); expect(started.status).toBe(202); expect(started.data.job.status).toBe("running");
    expect((await request("/jobs", input)).status).toBe(409);
    expect((await request(`/jobs/${started.data.job.id}`)).data.job.id).toBe(started.data.job.id);
    expect((await request(`/jobs/${started.data.job.id}/stop`, {})).data.job.status).toBe("stopped");
    queued.splice(0).forEach(run => run());
    expect((await request("")).data.jobs[0].status).toBe("stopped");
  });
  it("denies missing approval and does not simulate relay availability", async () => {
    const b = await baseline();
    const denied = await request("/jobs", { baselineId: b.id, operation: "verify-baseline", requestId: randomUUID() });
    expect(denied.status).toBe(403); expect(denied.data.job.status).toBe("denied");
    const relay = await request("/jobs", { baselineId: b.id, operation: "relay-readonly", requestId: randomUUID(), approved: true });
    expect(relay.status).toBe(503); expect(relay.data.job.status).toBe("unavailable"); expect(queued).toHaveLength(0);
    expect((await request("")).data.jobs).toHaveLength(2);
  });
  it("lets the authenticated owner stop after losing admin authority but not start new work", async () => {
    const b = await baseline();
    const input = { baselineId: b.id, operation: "verify-baseline", approved: true, requestId: randomUUID() };
    const started = await request("/jobs", input);
    expect((await request(`/jobs/${started.data.job.id}/stop`, {}, "")).status).toBe(401);
    expect((await request(`/jobs/${started.data.job.id}/stop`, {}, "fixture-other")).status).toBe(404);
    const stopped = await request(`/jobs/${started.data.job.id}/stop`, {}, "fixture-viewer");
    expect(stopped.status).toBe(200); expect(stopped.data.job.status).toBe("stopped");
    expect((await request("/jobs", { ...input, requestId: randomUUID() }, "fixture-viewer")).status).toBe(403);
  });
  it("withholds cross-owner reads and effects and rejects caller-owned fields", async () => {
    const b = await baseline();
    const job = (await request("/jobs", { baselineId: b.id, operation: "verify-baseline", requestId: randomUUID(), approved: true })).data.job;
    expect((await request("", undefined, "fixture-other")).data.jobs).toEqual([]);
    expect((await request(`/jobs/${job.id}`, undefined, "fixture-other")).status).toBe(404);
    expect((await request(`/jobs/${job.id}/stop`, {}, "fixture-other")).status).toBe(404);
    expect((await request(`/jobs/${job.id}/jacob`, { approved: true }, "fixture-other")).status).toBe(404);
    expect((await request("/baselines/preview", { artifactIds: ["readonly-command"], owner: "other@example.test" })).status).toBe(400);
    expect((await request("/jobs", { baselineId: b.id, operation: "verify-baseline", requestId: randomUUID(), approved: true, digest: "caller-digest" })).status).toBe(400);
  });
  it("requires a separate explicit Jacob approval and only prepares sanitized local custody", async () => {
    const b = await baseline();
    const job = (await request("/jobs", { baselineId: b.id, operation: "verify-baseline", requestId: randomUUID(), approved: true })).data.job;
    queued.splice(0).forEach(run => run());
    for (let n = 0; n < 30 && service.inspect("owner@example.test", job.id).status === "running"; n++) await new Promise(resolve => setTimeout(resolve, 2));
    expect((await request(`/jobs/${job.id}/jacob`, {})).status).toBe(400);
    const handoff = await request(`/jobs/${job.id}/jacob`, { approved: true });
    expect(handoff.status).toBe(201); expect(handoff.data.handoff.status).toBe("prepared-locally-not-delivered");
    expect(JSON.stringify(handoff.data)).not.toContain("isolated source fixture");
    expect((await request("")).data.jobs[0].handoff).toBeTruthy();
  });
});
