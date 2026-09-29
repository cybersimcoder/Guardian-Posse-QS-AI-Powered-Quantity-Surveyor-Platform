import express, { type RequestHandler } from "express";
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRegulatoryCalculationRunsRouter } from "./regulatory-calculation-runs.js";
import { requireAuth } from "../middleware/security.js";
import {
  DcglRunConflictError,
  prepareDcglRun,
  verifyDcglRunRecord,
  type DcglRunInput,
  type DcglRunRecord,
  type DcglRunStore,
} from "../services/regulatoryCalculationRuns.js";

class MemoryDcglRunStore implements DcglRunStore {
  readonly rows = new Map<string, DcglRunRecord>();

  async insertOrGet(record: DcglRunRecord) {
    const key = `${record.actorEmail}|${record.idempotencyKey}`;
    const existing = this.rows.get(key);
    if (existing) {
      if (existing.requestHash !== record.requestHash) {
        throw new DcglRunConflictError();
      }
      return { record: existing, idempotent: true };
    }
    this.rows.set(key, record);
    return { record, idempotent: false };
  }

  async listOwner(actorEmail: string, limit: number) {
    return [...this.rows.values()]
      .filter((row) => row.actorEmail === actorEmail)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async getOwner(actorEmail: string, runId: string) {
    return [...this.rows.values()].find((row) => row.actorEmail === actorEmail && row.runId === runId) ?? null;
  }
}

const validInput = {
  idempotencyKey: "c3d3375d-d902-498d-b2a0-ef9349f0449f",
  siteLabel: "North facility",
  surveyUnitLabel: "SU-01",
  regulationEditionOrAsOf: "eCFR snapshot reviewed 2025-01-15",
  applicabilityRationale: "The site is evaluating a final status survey against its approved release basis.",
  selectedCalculatorRationale: "A DCGL comparison is the selected preliminary point-screening step.",
  siteBasisDocumentRef: "LTP Rev 4, Section 5.2, Table 5-1",
  siteBasisApprovalAssertion: "Operator asserts this basis was approved for this survey unit.",
  input: {
    isotopeId: "C-14",
    method: "direct-scan",
    measuredDpm: 2840,
    dcglW: 5000,
    areaCm2: 100,
  },
};

function authForTests(): RequestHandler {
  return (req, res, next) => {
    const authorization = req.headers.authorization;
    if (typeof authorization !== "string" || !authorization.startsWith("Bearer test:")) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    (req as express.Request & { verifiedEmail?: string }).verifiedEmail = authorization.slice("Bearer test:".length);
    next();
  };
}

describe("DCGL regulatory calculation run API", () => {
  let store: MemoryDcglRunStore;
  let server: Server;
  let baseUrl: string;

  beforeEach(async () => {
    store = new MemoryDcglRunStore();
    const app = express();
    app.use(express.json());
    app.use(createRegulatoryCalculationRunsRouter({
      authenticate: authForTests(),
      store,
    }));
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Test HTTP server did not bind.");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });

  async function postRun(body: unknown = validInput, email = "alice@example.test") {
    return fetch(`${baseUrl}/regulatory-calculation-runs/dcgl`, {
      method: "POST",
      headers: { authorization: `Bearer test:${email}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("requires an authenticated session and never accepts a caller-supplied owner", async () => {
    const anonymous = await fetch(`${baseUrl}/regulatory-calculation-runs/dcgl`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validInput),
    });
    expect(anonymous.status).toBe(401);

    const withClaimedOwner = await postRun({ ...validInput, actorEmail: "victim@example.test" });
    expect(withClaimedOwner.status).toBe(422);
    expect(store.rows.size).toBe(0);

    const actualAuthApp = express();
    actualAuthApp.use(express.json());
    actualAuthApp.use(createRegulatoryCalculationRunsRouter({ authenticate: requireAuth, store }));
    const actualAuthServer = createServer(actualAuthApp);
    await new Promise<void>((resolve) => actualAuthServer.listen(0, "127.0.0.1", resolve));
    const actualAddress = actualAuthServer.address();
    if (!actualAddress || typeof actualAddress === "string") throw new Error("Auth test server did not bind.");
    const denied = await fetch(`http://127.0.0.1:${actualAddress.port}/regulatory-calculation-runs/dcgl`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validInput),
    });
    await new Promise<void>((resolve, reject) => actualAuthServer.close((error) => error ? reject(error) : resolve()));
    expect(denied.status).toBe(401);
  });

  it("computes the screening result on the server and pins law and guidance separately", async () => {
    const response = await postRun();
    expect(response.status).toBe(201);
    const payload = await response.json() as { idempotent: boolean; run: any };
    expect(payload.idempotent).toBe(false);
    expect(payload.run.actorEmail).toBe("alice@example.test");
    expect(payload.run.status).toBe("SCREENING_ONLY_NOT_RELEASE_AUTHORIZATION");
    expect(payload.run.input).toMatchObject({
      isotopeId: "C-14",
      method: "direct-scan",
      measuredDpm: 2840,
      dcglW: 5000,
      dcglWUnit: "dpm/100 cm2",
      areaCm2: 100,
    });
    expect(payload.run.output).toMatchObject({
      scaledDcglDpm: 5000,
      ratioPercent: 56.8,
      comparison: "AT_OR_BELOW_SCREENING_VALUE",
      interpretation: "SCREENING_ONLY_NOT_RELEASE_AUTHORIZATION",
    });
    expect(payload.run.context.regulation).toMatchObject({
      citationText: "10 CFR 20.1402 — Radiological criteria for unrestricted use",
      role: "release criterion; not a DCGL_W derivation",
      sourceDocumentFetched: false,
    });
    expect(payload.run.context.guidance).toMatchObject({
      citationText: "NUREG-1757, Volume 2, Revision 2",
      role: "NRC decommissioning guidance; guidance, not law",
      sourceDocumentFetched: false,
    });
    expect(payload.run.context.siteBasis).toMatchObject({
      documentReference: validInput.siteBasisDocumentRef,
      approvalVerification: "operator-declared-not-verified",
      documentBytesStored: false,
    });
    expect(payload.run).toMatchObject({
      inputHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      outputHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      contextHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      receiptDigest: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
  });

  it("returns the original immutable row on an exact retry and conflicts on changed content", async () => {
    const created = await postRun();
    const first = await created.json() as { run: any };
    const retry = await postRun();
    expect(retry.status).toBe(200);
    const retried = await retry.json() as { idempotent: boolean; run: any };
    expect(retried.idempotent).toBe(true);
    expect(retried.run.runId).toBe(first.run.runId);
    expect(retried.run.receiptDigest).toBe(first.run.receiptDigest);

    const altered = await postRun({ ...validInput, siteLabel: "Different facility" });
    expect(altered.status).toBe(409);
    expect(store.rows.size).toBe(1);
    expect([...store.rows.values()][0].runId).toBe(first.run.runId);
  });

  it("lists and retrieves only the authenticated owner's rows; cross-owner detail is masked", async () => {
    const aliceResponse = await postRun();
    const aliceRun = (await aliceResponse.json() as { run: { runId: string } }).run;
    const bobResponse = await postRun({
      ...validInput,
      idempotencyKey: "f5f58c93-6623-4412-87fe-039b79a4ea15",
      siteLabel: "Bob facility",
    }, "bob@example.test");
    const bobRun = (await bobResponse.json() as { run: { runId: string } }).run;

    const aliceList = await fetch(`${baseUrl}/regulatory-calculation-runs/dcgl`, {
      headers: { authorization: "Bearer test:alice@example.test" },
    });
    expect((await aliceList.json() as { runs: any[] }).runs.map((run) => run.runId)).toEqual([aliceRun.runId]);

    const crossOwnerDetail = await fetch(`${baseUrl}/regulatory-calculation-runs/dcgl/${bobRun.runId}`, {
      headers: { authorization: "Bearer test:alice@example.test" },
    });
    expect(crossOwnerDetail.status).toBe(404);
  });

  it("rejects placeholder basis/source labels, invalid methods and H-3 without LSC", async () => {
    expect((await postRun({ ...validInput, siteBasisDocumentRef: "N/A" })).status).toBe(422);
    expect((await postRun({ ...validInput, siteBasisDocumentRef: "data:application/pdf;base64,AA==" })).status).toBe(422);
    expect((await postRun({ ...validInput, regulationEditionOrAsOf: "unknown" })).status).toBe(422);
    expect((await postRun({ ...validInput, input: { ...validInput.input, method: "field-test" } })).status).toBe(422);
    expect((await postRun({ ...validInput, input: { ...validInput.input, isotopeId: "H-3", method: "direct-scan" } })).status).toBe(422);
    expect((await postRun({ ...validInput, input: { ...validInput.input, measuredDpm: -1 } })).status).toBe(422);
    expect((await postRun({ ...validInput, regulationCitation: "caller supplied citation" })).status).toBe(422);
    expect(store.rows.size).toBe(0);
  });

  it("fails closed when the backing schema/store is unavailable", async () => {
    store.insertOrGet = async () => {
      throw new TypeError("database schema is unavailable");
    };
    const response = await postRun();
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: "dcgl_run_store_unavailable" });
    expect(store.rows.size).toBe(0);
  });

  it("detects a modified persisted canonical payload on owner-scoped reads", async () => {
    const response = await postRun();
    const { run } = await response.json() as { run: { runId: string } };
    const [key, record] = [...store.rows.entries()][0];
    store.rows.set(key, { ...record, outputCanonical: record.outputCanonical.replace("2840", "9999") });

    const read = await fetch(`${baseUrl}/regulatory-calculation-runs/dcgl/${run.runId}`, {
      headers: { authorization: "Bearer test:alice@example.test" },
    });
    expect(read.status).toBe(503);
    expect(await read.json()).toMatchObject({ error: "dcgl_run_integrity_check_failed" });
  });

  it("keeps the new run ledger separate from the legacy RCR write path", async () => {
    const [routeSource, serviceSource] = await Promise.all([
      readFile(new URL("./regulatory-calculation-runs.ts", import.meta.url), "utf8"),
      readFile(new URL("../services/regulatoryCalculationRuns.ts", import.meta.url), "utf8"),
    ]);
    expect(`${routeSource}\n${serviceSource}`).not.toMatch(/\b(?:recordRcrRun|rcrReceiptsTable|rcr_receipts)\b/);
    expect((await postRun()).status).toBe(201);
    expect(store.rows.size).toBe(1);
  });

  it("rejects NaN before durable storage and verifies a valid prepared receipt digest", () => {
    const parsed = validInput as DcglRunInput;
    expect(() => prepareDcglRun("alice@example.test", {
      ...parsed,
      input: { ...parsed.input, measuredDpm: Number.NaN },
    })).toThrow(/finite/);

    const record = prepareDcglRun("alice@example.test", parsed, new Date("2026-01-01T00:00:00.000Z"));
    expect(verifyDcglRunRecord(record)).toBe(true);
    expect(verifyDcglRunRecord({ ...record, inputCanonical: record.inputCanonical.replace("2840", "2841") })).toBe(false);
  });
});