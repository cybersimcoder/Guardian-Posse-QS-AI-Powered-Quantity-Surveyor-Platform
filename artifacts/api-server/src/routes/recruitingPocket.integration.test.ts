import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import { randomUUID } from "node:crypto";
import { db, recruitingContactsTable, recruitingPocketImportsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { createPocketImportRouter } from "./recruitingPocket.js";
import { ObjectStorageService } from "../lib/objectStorage.js";
import * as pocket from "../services/pocketImport.js";

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("candidate Pocket import lifecycle", () => {
  const session = randomUUID(), foreign = randomUUID(), owner = `guest:${session}`;
  const objects = new Map<string, Buffer>();
  const source = "# Synthetic interview\n- Date: October 1, 2026\n- Duration: 15m\n## Summary\nCandidate describes engineering experience.\nAvailable in two weeks.\n## Action Items\n- Review resume.\n## Transcript\n[00:01] Candidate: I worked in project controls.";
  const snapshot = () => pocket.parsePocketSource(source, "https://app.heypocket.com/app/share/fixture123");
  let server: http.Server, base: string, contactId: number, otherId: number, foreignId: number, importId: number, token: string;
  async function call(path = "", method = "GET", body?: unknown, actor = session, contact = contactId) {
    const r = await fetch(`${base}/recruiting/contacts/${contact}/pocket-imports${path}`, {
      method, headers: { "Content-Type": "application/json", ...(actor ? { "X-Recruiting-Session": actor } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, body: await r.json(), cache: r.headers.get("cache-control") };
  }
  beforeAll(async () => {
    const rows = await db.insert(recruitingContactsTable).values([
      { ownerEmail: owner, fullName: "Synthetic Candidate", source: "synthetic-pocket-test" },
      { ownerEmail: owner, fullName: "Other Synthetic Candidate", source: "synthetic-pocket-test" },
      { ownerEmail: `guest:${foreign}`, fullName: "Foreign Synthetic Candidate", source: "synthetic-pocket-test" },
    ]).returning();
    [contactId, otherId, foreignId] = rows.map(r => r.id);
    const app = express(); app.use(express.json({ limit: "2mb" }));
    app.use(createPocketImportRouter(req => req.header("x-recruiting-session") ? `guest:${req.header("x-recruiting-session")}` : ""));
    server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as any).port}`;
  });
  beforeEach(() => {
    vi.spyOn(pocket, "fetchPocketSource").mockImplementation(async () => snapshot());
    vi.spyOn(ObjectStorageService.prototype, "storeCandidateResumeObject").mockImplementation(async (path, bytes) => { objects.set(path, Buffer.from(bytes)); });
    vi.spyOn(ObjectStorageService.prototype, "readCandidateResumeObject").mockImplementation(async path => {
      const bytes = objects.get(path); if (!bytes) throw new Error("fixture object missing"); return bytes;
    });
    vi.spyOn(ObjectStorageService.prototype, "deleteCandidateResumeObject").mockImplementation(async path => { objects.delete(path); });
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await db.delete(recruitingPocketImportsTable).where(eq(recruitingPocketImportsTable.ownerKey, owner));
    for (const id of [contactId, otherId, foreignId]) await db.delete(recruitingContactsTable).where(eq(recruitingContactsTable.id, id));
    await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
  });
  it("enforces authentication and candidate ownership before fetching", async () => {
    expect((await call("/preview", "POST", { url: "fixture" }, "")).status).toBe(401);
    expect((await call("/preview", "POST", { url: "fixture" }, foreign)).status).toBe(404);
    expect((await call("", "GET", undefined, session, foreignId)).status).toBe(404);
    expect(pocket.fetchPocketSource).not.toHaveBeenCalled();
  });
  it("previews without persisting anything and does not expose raw source in the preview object", async () => {
    const r = await call("/preview", "POST", { url: "https://app.heypocket.com/app/share/fixture123" });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.cache).toContain("no-store");
    token = r.body.previewToken;
    expect(r.body.preview.transcript).toContain("Candidate:");
    expect(r.body.preview).not.toHaveProperty("sourceText");
    expect((await call()).body.imports).toHaveLength(0);
    expect(objects.size).toBe(0);
  });
  it("rejects missing confirmation, tampering, changed candidate, owner and expired previews", async () => {
    expect((await call("", "POST", { previewToken: token })).status).toBe(400);
    expect((await call("", "POST", { previewToken: token + "x", confirmCandidate: true })).status).toBe(400);
    expect((await call("", "POST", { previewToken: token, confirmCandidate: true }, session, otherId)).status).toBe(400);
    expect((await call("", "POST", { previewToken: token, confirmCandidate: true }, foreign, foreignId)).status).toBe(400);
    const expired = pocket.parsePocketSource(source, snapshot().sourceUrl, false, Date.now() - 31 * 60_000);
    const expiredToken = pocket.signPocketPreview(expired, owner, contactId);
    expect((await call("", "POST", { previewToken: expiredToken, confirmCandidate: true })).status).toBe(410);
  });
  it("confirms the exact reviewed snapshot without another fetch, profile mutation, resume or outreach", async () => {
    const prior = await db.execute(sql`SELECT full_name, email, enrichment_raw FROM recruiting_contacts WHERE id=${contactId}`);
    const r = await call("", "POST", { previewToken: token, confirmCandidate: true });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    importId = r.body.import.id;
    expect(r.body.duplicate).toBe(false);
    expect(r.body.import).not.toHaveProperty("objectPath");
    expect(pocket.fetchPocketSource).not.toHaveBeenCalled();
    expect(objects.size).toBe(1);
    expect([...objects.values()][0].toString()).toBe(source);
    expect((await db.execute(sql`SELECT full_name, email, enrichment_raw FROM recruiting_contacts WHERE id=${contactId}`)).rows).toEqual(prior.rows);
    expect((await db.execute(sql`SELECT COUNT(*)::int n FROM recruiting_resumes WHERE contact_id=${contactId}`)).rows[0].n).toBe(0);
    expect((await db.execute(sql`SELECT COUNT(*)::int n FROM recruiter_sequences WHERE created_by=${owner}`)).rows[0].n).toBe(0);
  });
  it("deduplicates concurrent confirmations and reloads retained content from private storage", async () => {
    const rs = await Promise.all([call("", "POST", { previewToken: token, confirmCandidate: true }), call("", "POST", { previewToken: token, confirmCandidate: true })]);
    expect(rs.every(r => r.status === 200 && r.body.duplicate === true)).toBe(true);
    expect(objects.size).toBe(1);
    const list = await call();
    expect(list.body.imports).toHaveLength(1);
    const detail = await call(`/${importId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.content.transcript).toContain("project controls");
    expect(detail.body.content.sourceSha256).toBe(snapshot().sourceSha256);
    expect((await call(`/${importId}`, "GET", undefined, foreign, foreignId)).status).toBe(404);
    expect((await call(`/${importId}`, "DELETE", undefined, foreign, foreignId)).status).toBe(404);
  });
  it("fails closed on source drift instead of displaying altered transcript", async () => {
    const [path, bytes] = [...objects.entries()][0];
    objects.set(path, Buffer.from("altered bytes"));
    try {
      const r = await call(`/${importId}`);
      expect(r.status).toBe(503);
      expect(r.body.error).toBe("pocket_source_integrity_failed");
      expect(r.body).not.toHaveProperty("content");
    } finally { objects.set(path, bytes); }
  });
  it("retains metadata when source deletion fails, then safely removes source and record on retry", async () => {
    vi.mocked(ObjectStorageService.prototype.deleteCandidateResumeObject).mockRejectedValueOnce(new Error("synthetic private storage failure"));
    const failed = await call(`/${importId}`, "DELETE");
    expect(failed.status).toBe(503);
    expect(JSON.stringify(failed.body)).not.toContain("synthetic private storage");
    expect((await call()).body.imports).toHaveLength(1);
    expect(objects.size).toBe(1);
    expect((await call(`/${importId}`, "DELETE")).body.deleted).toBe(true);
    expect(objects.size).toBe(0);
    expect((await call()).body.imports).toHaveLength(0);
    expect((await call(`/${importId}`)).status).toBe(404);
  });
});
