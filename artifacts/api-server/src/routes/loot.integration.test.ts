/**
 * Loot persistence integration test.
 *
 * Requires DATABASE_URL to point at an ephemeral or real Postgres with the
 * loot_artifacts table already created (the ephemeral-db test script does this
 * via `drizzle-kit push --force`).
 *
 * Skipped automatically when DATABASE_URL is absent so unit tests keep working
 * without a database.
 *
 * Safety: all test rows are tagged with a unique `nodeId` prefix so teardown
 * deletes only the rows this test suite created. The live table is never
 * truncated — a misconfigured DATABASE_URL pointing at a real DB will not lose
 * production loot artifacts.
 *
 * Auth:
 *   POST /ingest uses the real KOJIE_API_KEY env var (present in CI via
 *   test-with-ephemeral-db.sh) with the `x-api-key` header.
 *
 *   GET /list and GET /:id require a Clerk session JWT, which is not available
 *   in CI. We stub `@clerk/express` so `getAuth()` returns a synthetic userId,
 *   letting requireClerkAuth pass through and the DB queries run.
 */
import { vi, describe, it, expect, beforeAll, afterAll } from "vitest";

// Persistence fixture only: authenticated admin behavior has its own guard tests.
// This explicit sentinel does not treat every caller as a global operator.
vi.hoisted(() => vi.stubEnv("KOJIE_API_KEY", "synthetic-loot-ingest-fixture"));
vi.mock("../middleware/piOperatorAdmin.js", () => ({
  requirePiGlobalOperatorAdmin: (req: any, res: any, next: () => void) => {
    if (req.headers.authorization !== "Bearer synthetic-loot-admin-fixture") {
      res.status(401).json({ error: "fixture_admin_required" });
      return;
    }
    next();
  },
}));

import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import crypto from "node:crypto";
import { lootRouter } from "./loot.js";
import { db } from "@workspace/db";
import { lootArtifactsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";

const DATABASE_URL = process.env.DATABASE_URL;
const KOJIE_API_KEY = process.env.KOJIE_API_KEY ?? "";

const describeIfDb = DATABASE_URL ? describe : describe.skip;

// Unique tag scoping all rows this test run creates — deleted on teardown only.
const TEST_NODE_PREFIX = `test-loot-integ-${crypto.randomUUID().slice(0, 8)}`;

describeIfDb("loot persistence — ingest → list → get", () => {
  let server: http.Server;
  let baseUrl: string;

  const serverReady = new Promise<void>((resolve, reject) => {
    const app = express();
    app.use(express.json());
    app.use("/", lootRouter);
    const s = http.createServer(app);
    s.listen(0, "127.0.0.1", () => {
      server = s;
      baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
      resolve();
    });
    s.on("error", reject);
  });

  beforeAll(async () => {
    await serverReady;
    // Clean up any rows from a previous interrupted run with the same prefix
    // (extremely unlikely given UUID, but safe to do).
    await db.delete(lootArtifactsTable).where(eq(lootArtifactsTable.nodeId, TEST_NODE_PREFIX));
  });

  afterAll(async () => {
    await serverReady.catch(() => {});
    // Delete ONLY the rows this test suite created — never the full table.
    await db.delete(lootArtifactsTable)
      .where(eq(lootArtifactsTable.nodeId, TEST_NODE_PREFIX))
      .catch(() => {});
    await new Promise<void>((res, rej) => server?.close(e => e ? rej(e) : res()));
  });

  async function apiGet(path: string): Promise<{ status: number; body: any }> {
    await serverReady;
    const r = await fetch(`${baseUrl}${path}`, {
      headers: { Authorization: "Bearer synthetic-loot-admin-fixture" },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { status: r.status, body: (await r.json()) as any };
  }

  async function apiPost(path: string, body: unknown): Promise<{ status: number; body: any }> {
    await serverReady;
    // POST /ingest uses requireApiKey — send x-api-key header.
    const r = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": KOJIE_API_KEY },
      body: JSON.stringify(body),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { status: r.status, body: (await r.json()) as any };
  }

  it("POST /ingest stores artifact and returns it", async () => {
    const { status, body } = await apiPost("/ingest", {
      timestamp: "2026-08-12T09:00:00Z",
      device: "bash-bunny-test",
      fileCount: 7,
      nodeId: TEST_NODE_PREFIX,
      raw: "passwd shadow id_rsa config.cfg",
    });

    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.artifact.device).toBe("bash-bunny-test");
    expect(body.artifact.fileCount).toBe(7);
    expect(body.artifact.id).toMatch(/^LOOT-/);
    expect(body.artifact.crtaTag).toMatch(/^LOOT-CR-/);
  }, 60_000);

  it("GET /list returns ingested artifacts newest-first", async () => {
    // Ingest a second artifact after a brief gap to ensure stable ordering
    await new Promise(r => setTimeout(r, 50));
    await apiPost("/ingest", {
      timestamp: "2026-08-12T09:01:00Z",
      device: "shark-jack-test",
      fileCount: 3,
      nodeId: TEST_NODE_PREFIX,
    });

    const { status, body } = await apiGet("/list");
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    // Filter to only our test rows to avoid coupling to other data in the DB
    const ours: any[] = body.artifacts.filter((a: any) => a.nodeId === TEST_NODE_PREFIX);
    expect(ours.length).toBeGreaterThanOrEqual(2);
    // Newest artifact must appear first (list is ordered by createdAt desc)
    expect(ours[0].device).toBe("shark-jack-test");
    expect(ours[1].device).toBe("bash-bunny-test");
  }, 60_000);

  it("GET /:id retrieves artifact by loot ID", async () => {
    await new Promise(r => setTimeout(r, 50));
    const { body: ingestBody } = await apiPost("/ingest", {
      timestamp: "2026-08-12T09:02:00Z",
      device: "packet-squirrel-test",
      fileCount: 12,
      nodeId: TEST_NODE_PREFIX,
    });

    const lootId: string = ingestBody.artifact.id;
    const { status, body } = await apiGet(`/${lootId}`);
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.artifact.id).toBe(lootId);
    expect(body.artifact.device).toBe("packet-squirrel-test");
    expect(body.artifact.fileCount).toBe(12);
  }, 60_000);

  it("GET /:id returns 404 for unknown loot ID", async () => {
    const { status } = await apiGet("/LOOT-0000000000-NOTREAL");
    expect(status).toBe(404);
  });

  it("complianceFlags, cmmc, and nist are deserialized as arrays", async () => {
    const { body } = await apiGet("/list");
    const ours: any[] = body.artifacts.filter((a: any) => a.nodeId === TEST_NODE_PREFIX);
    expect(ours.length).toBeGreaterThan(0);
    for (const artifact of ours) {
      expect(Array.isArray(artifact.complianceFlags)).toBe(true);
      expect(Array.isArray(artifact.cmmc)).toBe(true);
      expect(Array.isArray(artifact.nist)).toBe(true);
    }
  });
});
