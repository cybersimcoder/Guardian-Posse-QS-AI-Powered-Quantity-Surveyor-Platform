/**
 * VeriGate → CMMC evidence projection — real PostgreSQL boundary tests.
 *
 * This suite intentionally mocks only request identity and the VeriGate ledger
 * lookup. Evidence artifacts and links use the disposable PostgreSQL database,
 * so tenant scoping, uniqueness, and persisted hash behavior are exercised
 * against the same constraints used in production.
 */

import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import http from "node:http";
import express, { type Request, type Response, type NextFunction } from "express";
import type { AddressInfo } from "node:net";
import { db } from "@workspace/db";
import {
  cmmcEvidenceArtifactsTable,
  cmmcEvidenceLinksTable,
} from "@workspace/db/schema";
import { eq, ilike } from "drizzle-orm";

const HAS_DB = Boolean(process.env.DATABASE_URL);
const MARKER = `__verigate_import_${Date.now()}__`;
const RUN_ID = `${MARKER}_run`;
const BUNDLE_ROOT = "a".repeat(64);

const ledgerRuns = new Map<string, any>();

vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: Request, res: Response, next: NextFunction) => {
    if (!(req as any)._email) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    next();
  },
  getUserEmail: (req: Request) => (req as any)._email ?? null,
  requireAdmin: (req: Request, res: Response, next: NextFunction) => {
    const email = (req as any)._email;
    if (!email?.startsWith("admin")) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    next();
  },
}));

vi.mock("../services/legalVerifyLedger.js", () => ({
  getRun: vi.fn(),
}));

const { default: otcomplyRouter } = await import("./otcomply-intelligence.js");
const { getRun } = await import("../services/legalVerifyLedger.js");
const getRunMock = vi.mocked(getRun);

function makeApp(email: string | null) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    (req as any)._email = email;
    next();
  });
  app.use("/api/otcomply/intelligence", otcomplyRouter);
  return app;
}

async function withServer<T>(email: string | null, fn: (base: string) => Promise<T>) {
  const server = http.createServer(makeApp(email));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
  }
}

async function post(base: string, body: Record<string, unknown>) {
  const response = await fetch(`${base}/api/otcomply/intelligence/evidence/import/verigate-run`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() as any };
}

const run = () => ({
  runId: RUN_ID,
  verdict: "verified",
  engineVersion: "verigate-test-engine",
  bundleRoot: BUNDLE_ROOT,
  bundlePrevRoot: "b".repeat(64),
  bundleChainedHead: "c".repeat(64),
  bundle: JSON.stringify({ root: BUNDLE_ROOT }),
  inputHash: "stored-input-hash",
  outputHash: "stored-output-hash",
  createdAt: new Date("2026-09-02T09:00:00.000Z"),
});

describe.skipIf(!HAS_DB)("VeriGate CMMC evidence import — PostgreSQL boundary", () => {
  beforeEach(() => {
    ledgerRuns.clear();
    ledgerRuns.set(RUN_ID, run());
    getRunMock.mockImplementation(async (runId: string) => ledgerRuns.get(runId) ?? null);
  });

  afterAll(async () => {
    const artifacts = await db
      .select({ id: cmmcEvidenceArtifactsTable.id })
      .from(cmmcEvidenceArtifactsTable)
      .where(ilike(cmmcEvidenceArtifactsTable.sourceRecordId, `%${MARKER}%`));
    for (const artifact of artifacts) {
      await db.delete(cmmcEvidenceLinksTable)
        .where(eq(cmmcEvidenceLinksTable.artifactId, artifact.id));
      await db.delete(cmmcEvidenceArtifactsTable)
        .where(eq(cmmcEvidenceArtifactsTable.id, artifact.id));
    }
  });

  it("rejects anonymous and non-admin callers before reading the ledger", async () => {
    const body = { runId: RUN_ID, controlId: "AC.L2-3.1.1" };
    const anonymous = await withServer(null, (base) => post(base, body));
    const user = await withServer("member@example.com", (base) => post(base, body));

    expect(anonymous.status).toBe(401);
    expect(user.status).toBe(403);
    expect(getRunMock).not.toHaveBeenCalled();
  });

  it("rejects missing runs and non-canonical practice IDs", async () => {
    const missing = await withServer("admin-a@example.com", (base) =>
      post(base, { runId: `${MARKER}_missing`, controlId: "AC.L2-3.1.1" }));
    const invalidControl = await withServer("admin-a@example.com", (base) =>
      post(base, { runId: RUN_ID, controlId: "AC.L2-3.1.1-NOT-REAL" }));

    expect(missing.status).toBe(404);
    expect(invalidControl.status).toBe(400);
    expect(invalidControl.body.error).toContain("exact canonical");
  });

  it("projects stored run facts, ignores caller-supplied integrity fields, and is idempotent", async () => {
    const body = {
      runId: RUN_ID,
      controlId: "AC.L2-3.1.1",
      verdict: "verified-by-caller",
      bundleRoot: "f".repeat(64),
      outputHash: "forged-output-hash",
    };
    const first = await withServer("admin-a@example.com", (base) => post(base, body));
    const second = await withServer("admin-a@example.com", (base) => post(base, body));

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.evidenceArtifactId).toBe(first.body.evidenceArtifactId);
    expect(second.body.evidenceLinkId).toBe(first.body.evidenceLinkId);
    expect(first.body.source.bundleRoot).toBe(BUNDLE_ROOT);
    expect(first.body.source.verdict).toBe("verified");
    expect(first.body.practiceStatusChanged).toBe(false);

    const [artifact] = await db
      .select()
      .from(cmmcEvidenceArtifactsTable)
      .where(eq(cmmcEvidenceArtifactsTable.id, first.body.evidenceArtifactId));
    expect(artifact.sha256).toBe(BUNDLE_ROOT);
    expect(artifact.sourceType).toBe("verigate");
    expect(artifact.description).toContain("engine=verigate-test-engine");
    expect(artifact.description).toContain("output=stored-output-hash");
  });

  it("keeps the same run/control isolated when a different tenant imports it", async () => {
    const first = await withServer("admin-a@example.com", (base) =>
      post(base, { runId: RUN_ID, controlId: "AU.L2-3.3.1" }));
    const second = await withServer("admin-b@example.com", (base) =>
      post(base, { runId: RUN_ID, controlId: "AU.L2-3.3.1" }));

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.evidenceArtifactId).not.toBe(first.body.evidenceArtifactId);

    const artifacts = await db
      .select()
      .from(cmmcEvidenceArtifactsTable)
      .where(ilike(cmmcEvidenceArtifactsTable.sourceRecordId, `%${RUN_ID}:AU.L2-3.3.1`));
    expect(artifacts).toHaveLength(2);
    expect(new Set(artifacts.map((item) => item.ownerEmail))).toEqual(
      new Set(["admin-a@example.com", "admin-b@example.com"]),
    );
  });

  it("fails closed for a persisted run without a verifiable bundle", async () => {
    const noBundleId = `${MARKER}_no_bundle`;
    ledgerRuns.set(noBundleId, { ...run(), runId: noBundleId, bundle: null, bundleRoot: null });
    const result = await withServer("admin-a@example.com", (base) =>
      post(base, { runId: noBundleId, controlId: "AC.L2-3.1.1" }));

    expect(result.status).toBe(409);
    expect(result.body.error).toContain("persisted verifiable bundle");
  });
});