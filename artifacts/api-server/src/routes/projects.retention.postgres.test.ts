import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { eq } from "drizzle-orm";
import { db, pool, projectsTable, guardianGovernorReceiptsTable, guardianAgentsTable } from "@workspace/db";
import { appendGovernorReceipt } from "../lib/guardian-governor.js";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";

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

const enabled = process.env.EPHEMERAL_DATABASE_TESTS === "1" || Boolean(process.env.GUARDIAN_GOVERNOR_TEST_ROOT);
describe.runIf(enabled)("project history retention in verified disposable PostgreSQL", () => {
  let server: http.Server;
  let base: string;
  let projectId: number;
  const ids: number[] = [];
  beforeAll(async () => {
    await assertGovernorTestDatabase(pool);
    const app = express();
    app.use(express.json(), projectsRouter);
    server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  beforeEach(async () => {
    const [project] = await db.insert(projectsTable).values({
      name: "retention-disposable-fixture", ownerEmail: "owner@example.invalid", status: "active",
    }).returning({ id: projectsTable.id });
    projectId = project.id;
    ids.push(projectId);
  });
  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (ids.length) {
      await pool.query("DELETE FROM guardian_governor_receipts WHERE project_id=ANY($1::int[])", [ids]);
      await pool.query("DELETE FROM guardian_governor_agents WHERE project_id=ANY($1::int[])", [ids]);
      await pool.query("DELETE FROM qs_projects WHERE id=ANY($1::int[])", [ids]);
    }
    await pool.end();
  });
  const remove = (actor = "owner@example.invalid") => fetch(`${base}/projects/${projectId}`, {
    method: "DELETE", headers: { "x-test-actor": actor },
  });
  it("preserves exact retained receipt bytes when the owner requests deletion", async () => {
    await db.transaction(tx => appendGovernorReceipt(tx, {
      projectId, eventType: "fixture.recorded", outcome: "recorded", actor: "owner@example.invalid",
      detail: { fixture: true },
    }));
    const before = await db.select().from(guardianGovernorReceiptsTable)
      .where(eq(guardianGovernorReceiptsTable.projectId, projectId));
    const response = await remove();
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "governance_retention_required" });
    expect(await db.select().from(guardianGovernorReceiptsTable)
      .where(eq(guardianGovernorReceiptsTable.projectId, projectId))).toEqual(before);
    expect(await db.select().from(projectsTable).where(eq(projectsTable.id, projectId))).toHaveLength(1);
  });
  it("still deletes a history-free project", async () => {
    expect((await remove()).status).toBe(200);
    expect(await db.select().from(projectsTable).where(eq(projectsTable.id, projectId))).toHaveLength(0);
  });
  it("waits for an in-flight FK writer and then refuses to cascade its committed history", async () => {
    const writer = await pool.connect();
    let response: Promise<Response> | undefined;
    try {
      await writer.query("BEGIN");
      const pid = (await writer.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
      await writer.query(
        "INSERT INTO guardian_governor_agents(project_id,agent_id,status) VALUES($1,$2,'active')",
        [projectId, "retention-concurrent-fixture"],
      );
      response = remove();
      let blocked = false;
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        const waiters = await pool.query(
          `SELECT 1 FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))
             AND query ILIKE '%qs_projects%' AND query ILIKE '%for update%'`, [pid],
        );
        if (waiters.rows.length) { blocked = true; break; }
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      expect(blocked).toBe(true);
      await writer.query("COMMIT");
      expect((await response).status).toBe(409);
      expect(await db.select().from(guardianAgentsTable)
        .where(eq(guardianAgentsTable.projectId, projectId))).toHaveLength(1);
    } finally {
      await writer.query("ROLLBACK");
      writer.release();
      await response;
    }
  }, 15000);
});
