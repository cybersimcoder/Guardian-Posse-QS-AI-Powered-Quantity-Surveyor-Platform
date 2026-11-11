import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
const mocks = vi.hoisted(() => ({ transaction: vi.fn(), tracking: vi.fn(), matches: vi.fn() }));
vi.mock("@workspace/db", () => ({
  db: { transaction: mocks.transaction },
  recruiterSequencesTable: { id: "id", name: "name", roleTitle: "roleTitle", createdBy: "createdBy" },
}));
vi.mock("../services/scoutVaultIntelligence.js", () => ({
  getScoutCandidateTracking: mocks.tracking, getScoutVaultCandidates: mocks.matches,
}));
import router from "./scout-workspace.js";

let server: Server, base: string;
let existing: Array<{ name: string; roleTitle: string }> = [];
const insert = vi.fn(), lock = vi.fn();
const csv = "name,roleTitle,brief\nTeam,Engineer,Find radiation protection engineers";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  // Test-only verified identity fixture. The production parent requires verified auth AND admin.
  app.use((req, _res, next) => { (req as any).verifiedEmail = req.header("x-test-verified-owner"); next(); });
  app.use(router);
  await new Promise<void>((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
beforeEach(() => {
  existing = []; insert.mockReset(); lock.mockReset(); mocks.transaction.mockReset();
  mocks.matches.mockReset(); mocks.tracking.mockReset();
  mocks.transaction.mockImplementation(async (work) => work({
    execute: lock,
    select: () => ({ from: () => ({ where: async () => existing }) }),
    insert: () => ({ values: (values: any[]) => {
      insert(values);
      return { returning: async () => values.map((row, index) => ({ id: index + 1, name: row.name })) };
    } }),
  }));
});
const request = (body: unknown, owner = "operator@scout-test.invalid") => fetch(`${base}/recruiter/scout-import`, {
  method: "POST", headers: { "Content-Type": "application/json", ...(owner ? { "x-test-verified-owner": owner } : {}) },
  body: JSON.stringify(body),
});

describe("Scout workspace handlers", () => {
  it("requires verified identity before reaching the database", async () => {
    expect((await request({ csv, commit: true }, "")).status).toBe(401);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
  it("previews without writes or a commit lock", async () => {
    const response = await request({ csv, commit: false });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ valid: 1, imported: 0, committed: false, sequences: [] });
    expect(insert).not.toHaveBeenCalled();
    expect(lock).not.toHaveBeenCalled();
  });
  it("creates only valid nonduplicate rows, paused and owned, using one atomic transaction", async () => {
    existing = [{ name: "Team", roleTitle: "Engineer" }];
    const response = await request({ csv: `${csv}\nNew team,Technician,Find qualified instrumentation technicians`, commit: true });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ valid: 1, duplicates: 1, imported: 1, committed: true });
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(lock).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0][0]).toHaveLength(1);
    expect(insert.mock.calls[0][0][0]).toMatchObject({ name: "New team", createdBy: "operator@scout-test.invalid", status: "paused" });
    expect(insert.mock.calls[0][0][0].tagsJson.length).toBeGreaterThan(0);
  });
  it("blocks the entire commit if any row is invalid", async () => {
    const response = await request({ csv: `${csv}\nBad,Engineer,short`, commit: true });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ valid: 1, invalid: 1, imported: 0, committed: false });
    expect(insert).not.toHaveBeenCalled();
  });
  it("makes retries of an already imported file a no-op", async () => {
    existing = [{ name: "Team", roleTitle: "Engineer" }];
    const response = await request({ csv, commit: true });
    expect(await response.json()).toMatchObject({ valid: 0, duplicates: 1, imported: 0, committed: true });
    expect(insert).not.toHaveBeenCalled();
  });
  it.each([{ csv, commit: "true" }, { csv, commit: true, createdBy: "other@scout-test.invalid" }, { csv: 1, commit: true }])(
    "rejects malformed requests and client ownership fields", async (body) => {
      expect((await request(body)).status).toBe(400);
      expect(mocks.transaction).not.toHaveBeenCalled();
    },
  );
  it("reports a failed transaction explicitly rather than an import success", async () => {
    mocks.transaction.mockRejectedValueOnce(new Error("database unavailable"));
    expect((await request({ csv, commit: true })).status).toBe(500);
  });
  it("validates Scout and closed-filter inputs before candidate reads", async () => {
    const headers = { "x-test-verified-owner": "operator@scout-test.invalid" };
    expect((await fetch(`${base}/recruiter/scouts/NaN/vault-matches`, { headers })).status).toBe(400);
    expect((await fetch(`${base}/recruiter/scouts/1/vault-matches?includeClosed=yes`, { headers })).status).toBe(400);
    expect(mocks.matches).not.toHaveBeenCalled();
  });
  it("returns another owner's Scout as not found and forwards verified ownership", async () => {
    mocks.matches.mockResolvedValue(null);
    const response = await fetch(`${base}/recruiter/scouts/1/vault-matches`, { headers: { "x-test-verified-owner": "operator@scout-test.invalid" } });
    expect(response.status).toBe(404);
    expect(mocks.matches).toHaveBeenCalledWith("operator@scout-test.invalid", 1, false);
  });
});
