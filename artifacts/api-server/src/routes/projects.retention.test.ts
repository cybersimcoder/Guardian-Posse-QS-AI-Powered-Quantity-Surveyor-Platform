import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

const state = vi.hoisted(() => ({
  owner: "owner@example.invalid" as string | null,
  exists: true,
  history: new Set<string>(),
  trace: [] as string[],
  deleted: false,
  lookupFailed: false,
  deleteFailure: null as unknown,
  historyAtLock: false,
}));
vi.mock("@workspace/db", async importOriginal => {
  const original = await importOriginal<typeof import("@workspace/db")>();
  const names = new Map([
    [original.guardianGovernorReceiptsTable, "receipts"],
    [original.guardianProposalsTable, "proposals"],
    [original.guardianApprovalsTable, "approvals"],
    [original.guardianPoliciesTable, "policies"],
    [original.guardianAgentsTable, "agents"],
    [original.guardianToolsTable, "tools"],
  ]);
  const project = () => state.exists ? [{ id: 1, ownerEmail: state.owner }] : [];
  const database = {
    select: () => ({
      from: (table: unknown) => ({
        where: () => table === original.projectsTable ? {
          then: (resolve: (rows: unknown[]) => unknown) => resolve(project()),
          for: async (mode: string) => {
            state.trace.push(`lock:${mode}`);
            if (state.historyAtLock) state.history.add("receipts");
            return project();
          },
        } : {
          limit: async () => {
            const name = names.get(table as never);
            state.trace.push(`history:${name}`);
            if (state.lookupFailed) throw new Error("fixture history lookup unavailable");
            return state.history.has(name!) ? [{ id: 10 }] : [];
          },
        },
      }),
    }),
    delete: () => ({
      where: async () => {
        state.trace.push("delete");
        if (state.deleteFailure) throw state.deleteFailure;
        state.deleted = true;
      },
    }),
    transaction: async (work: (tx: unknown) => Promise<unknown>) => {
      state.trace.push("begin");
      try {
        const result = await work(database);
        state.trace.push("commit");
        return result;
      } catch (error) {
        state.trace.push("rollback");
        throw error;
      }
    },
  };
  return { ...original, db: database };
});
vi.mock("../middleware/security.js", () => ({
  getUserEmail: (req: express.Request) => req.headers["x-test-actor"] ?? null,
  isAdmin: (email: string | null) => email === "admin@example.invalid",
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock("../lib/visionAnalysis.js", () => ({
  analyzeImageWithTriad: vi.fn(), extractPanoOcr: vi.fn(),
  VisionConsensusUnavailable: class extends Error {},
}));
vi.mock("../services/governedTrainingBridge.js", () => ({
  canonical: JSON.stringify, domainHash: vi.fn(), emitGovernedTrainingEvent: vi.fn(), sha256: vi.fn(),
}));
import projectsRouter from "./projects.js";

let server: http.Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json(), projectsRouter);
  app.use((_error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: "fixture_storage_failure" });
  });
  server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
beforeEach(() => {
  state.owner = "owner@example.invalid";
  state.exists = true;
  state.history.clear();
  state.trace = [];
  state.deleted = false;
  state.lookupFailed = false;
  state.deleteFailure = null;
  state.historyAtLock = false;
});
const remove = (actor: string | null = "owner@example.invalid") => fetch(`${base}/projects/1`, {
  method: "DELETE", headers: actor ? { "x-test-actor": actor } : {},
});

describe("project deletion preserves Governor history (mocked database)", () => {
  it("refuses unrelated project-stat reads before querying counts", async () => {
    const response = await fetch(`${base}/projects/1/stats`, { headers: { "x-test-actor": "other@example.invalid" } });
    expect(response.status).toBe(404);
    expect(state.trace).toEqual([]);
  });
  it("refuses unauthenticated and malformed project-stat reads", async () => {
    expect((await fetch(`${base}/projects/1/stats`)).status).toBe(401);
    expect((await fetch(`${base}/projects/not-a-number/stats`)).status).toBe(400);
    expect((await fetch(`${base}/projects/0/stats`)).status).toBe(400);
  });
  it.each(["receipts", "proposals", "approvals", "policies", "agents", "tools"])(
    "refuses deletion when %s exist, without deleting any records", async name => {
      state.history.add(name);
      const response = await remove();
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ error: "governance_retention_required" });
      expect(state.deleted).toBe(false);
      expect(state.trace.indexOf("lock:update")).toBeLessThan(state.trace.indexOf(`history:${name}`));
    },
  );
  it("also blocks an administrator from deleting retained governance history", async () => {
    state.history.add("receipts");
    expect((await remove("admin@example.invalid")).status).toBe(409);
    expect(state.deleted).toBe(false);
  });
  it("checks history after obtaining the parent lock, not from an earlier snapshot", async () => {
    state.historyAtLock = true;
    expect((await remove()).status).toBe(409);
    expect(state.deleted).toBe(false);
  });
  it("deletes an authorized project without governance history in the locked transaction", async () => {
    const response = await remove();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, deleted: 1 });
    expect(state.trace).toEqual(["begin", "lock:update", "history:receipts", "history:proposals",
      "history:approvals", "history:policies", "history:agents", "history:tools", "delete", "commit"]);
  });
  it("does not reveal history to another owner", async () => {
    state.history.add("receipts");
    expect((await remove("other@example.invalid")).status).toBe(404);
    expect(state.trace.some(step => step.startsWith("history:"))).toBe(false);
    expect(state.deleted).toBe(false);
  });
  it("does not query history for an absent project", async () => {
    state.exists = false;
    expect((await remove()).status).toBe(404);
    expect(state.deleted).toBe(false);
  });
  it("requires authentication before opening a transaction", async () => {
    expect((await remove(null)).status).toBe(401);
    expect(state.trace).toEqual([]);
  });
  it("refuses to delete when history availability is unknown", async () => {
    state.lookupFailed = true;
    expect((await remove()).status).toBe(500);
    expect(state.trace.at(-1)).toBe("rollback");
    expect(state.deleted).toBe(false);
  });
  it("preserves the existing retained-air-monitoring conflict", async () => {
    state.deleteFailure = { cause: { code: "23503", table: "qs_air_monitoring_uploads" } };
    const response = await remove();
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "air_monitoring_retention_required" });
    expect(state.deleted).toBe(false);
  });
  it("does not relabel an unrelated database constraint failure", async () => {
    state.deleteFailure = { cause: { code: "23503", table: "unrelated_fixture" } };
    expect((await remove()).status).toBe(500);
    expect(state.deleted).toBe(false);
  });
});
