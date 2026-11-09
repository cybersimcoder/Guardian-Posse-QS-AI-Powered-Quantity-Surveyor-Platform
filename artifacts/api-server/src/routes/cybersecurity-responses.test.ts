import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import type { Request, Response, NextFunction } from "express";

const mocks = vi.hoisted(() => ({ create: vi.fn(), list: vi.fn(), transition: vi.fn() }));
vi.mock("@workspace/db", () => ({ pool: {} }));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: Request, res: Response, next: NextFunction) => {
    const token = req.headers.authorization;
    if (!["Bearer owner", "Bearer reviewer", "Bearer nonadmin"].includes(token ?? "")) {
      res.status(401).json({ error: "Authentication required" }); return;
    }
    (req as any).verifiedEmail = token === "Bearer reviewer" ? "reviewer@example.test" : "owner@example.test";
    (req as any).verifiedIsAdmin = token === "Bearer owner";
    next();
  },
  requireAdmin: (req: Request, res: Response, next: NextFunction) => {
    if (!(req as any).verifiedIsAdmin) { res.status(403).json({ error: "Admin access required" }); return; }
    next();
  },
}));
vi.mock("../services/cybersecurityResponses.js", async importOriginal => {
  const actual = await importOriginal<typeof import("../services/cybersecurityResponses.js")>();
  return { ...actual, CybersecurityResponses: class {
    create = mocks.create; list = mocks.list; transition = mocks.transition;
  } };
});
import router from "./cybersecurity-responses.js";

describe("owner response HTTP contract", () => {
  const server = createServer(express().use(express.json()).use("/api", router));
  let base: string;
  beforeAll(async () => {
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/cybersecurity-responses`;
  });
  afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));
  const body = () => ({ observationId: randomUUID(), reviewerEmail: "reviewer@example.test",
    action: "access_revoked", publishApprovedMetadata: true });
  async function request(path = "", token?: string, data?: unknown) {
    return fetch(base + path, { method: data ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "X-User-Email": "forged-owner@example.test" },
      ...(data ? { body: JSON.stringify(data) } : {}) });
  }
  it("rejects anonymous reads and writes, and non-admin proposals for platform observations", async () => {
    expect((await request()).status).toBe(401);
    expect((await request("", undefined, body())).status).toBe(401);
    expect((await request("", "nonadmin", body())).status).toBe(403);
  });
  it("scopes reads to the authenticated session, not header or query owner claims", async () => {
    mocks.list.mockResolvedValue([]);
    const result = await request("", "reviewer");
    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(mocks.list).toHaveBeenCalledWith("reviewer@example.test");
    expect((await request("?owner=someone", "owner")).status).toBe(400);
  });
  it("validates proposals, refuses private metadata and never accepts caller-supplied owner identities", async () => {
    for (const data of [
      { ...body(), ownerEmail: "forged@example.test" },
      { ...body(), networkAddress: "192.168.1.1" },
      { ...body(), publishApprovedMetadata: false },
      { ...body(), observationId: "not-uuid" },
    ]) expect((await request("", "owner", data)).status).toBe(400);
  });
  it("creates with server identity and validates transition UUIDs and evidence digests", async () => {
    const input = body();
    mocks.create.mockImplementation((actor, data) => ({ id: randomUUID(), observationId: data.observationId,
      ownerEmail: actor, reviewerEmail: data.reviewerEmail, action: data.action,
      state: "unverified", proposedAt: new Date().toISOString(), assurance: "Human review only" }));
    const result = await request("", "owner", input);
    expect(result.status).toBe(201);
    expect(mocks.create).toHaveBeenCalledWith("owner@example.test", input);
    expect((await request("/invalid/transition", "owner", { action: "revoke" })).status).toBe(400);
    expect((await request(`/${randomUUID()}/transition`, "owner",
      { action: "record_evidence", evidenceSha256: "not-sha256" })).status).toBe(400);
  });
  it("reports unavailable evidence storage explicitly rather than fabricating a verified record", async () => {
    mocks.list.mockRejectedValueOnce(new Error("private connection failure"));
    const result = await request("", "owner");
    expect(result.status).toBe(503);
    expect(await result.json()).toEqual({ error: "Response evidence store unavailable" });
  });
});
