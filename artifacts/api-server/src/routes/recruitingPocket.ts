import { Router, type Request } from "express";
import rateLimit from "express-rate-limit";
import { and, desc, eq, sql } from "drizzle-orm";
import { createHash, randomUUID } from "node:crypto";
import { db, recruitingContactsTable, recruitingPocketImportsTable, type RecruitingPocketImport } from "@workspace/db";
import {
  PreviewCandidatePocketImportBody, ConfirmCandidatePocketImportBody,
  PreviewCandidatePocketImportResponse, ListCandidatePocketImportsResponse,
  ConfirmCandidatePocketImportResponse, ReadCandidatePocketImportResponse,
  DeleteCandidatePocketImportResponse,
} from "@workspace/api-zod";
import { ObjectStorageService } from "../lib/objectStorage.js";
import {
  PocketError, fetchPocketSource, parsePocketSource, publicPocketPreview,
  signPocketPreview, verifyPocketPreview,
} from "../services/pocketImport.js";

function metadata(row: RecruitingPocketImport) {
  return {
    id: row.id, contactId: row.contactId, sourceUrl: row.sourceUrl, sourceSha256: row.sourceSha256,
    title: row.title, recordedDate: row.recordedDate, duration: row.duration,
    sections: row.sections, warnings: row.warnings, importedAt: row.importedAt,
  };
}
function validatedPreview(snapshot: Parameters<typeof publicPocketPreview>[0]) {
  return {
    ...publicPocketPreview(snapshot),
    fetchedAt: new Date(snapshot.fetchedAt), expiresAt: new Date(snapshot.expiresAt),
  };
}

export function createPocketImportRouter(ownerOf: (req: Request) => string) {
  const router = Router();
  const base = "/recruiting/contacts/:contactId/pocket-imports";
  router.use(base, async (req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store");
    const owner = ownerOf(req);
    if (!owner) { res.status(401).json({ error: "auth_required" }); return; }
    const contactId = Number(req.params.contactId);
    if (!Number.isSafeInteger(contactId) || contactId < 1) {
      res.status(400).json({ error: "invalid_candidate" }); return;
    }
    try {
      const [contact] = await db.select({ id: recruitingContactsTable.id }).from(recruitingContactsTable)
        .where(and(eq(recruitingContactsTable.id, contactId), eq(recruitingContactsTable.ownerEmail, owner))).limit(1);
      if (!contact) { res.status(404).json({ error: "candidate_not_found" }); return; }
      const ready = await db.execute(sql`SELECT to_regclass('public.recruiting_pocket_imports') IS NOT NULL AS ready`);
      if (ready.rows[0]?.ready !== true) {
        res.status(503).json({ error: "pocket_storage_unavailable", detail: "Publish the pending database schema before importing Pocket links." }); return;
      }
      res.locals.pocketScope = { owner, contactId };
      next();
    } catch { res.status(503).json({ error: "pocket_storage_unavailable", detail: "Candidate import storage is unavailable." }); }
  });
  router.post(`${base}/preview`, rateLimit({
    windowMs: 60_000, limit: 8, standardHeaders: "draft-7", legacyHeaders: false,
    message: { error: "pocket_preview_rate_limited", detail: "Please wait a minute before retrieving another Pocket preview." },
  }), async (req, res) => {
    const body = PreviewCandidatePocketImportBody.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "invalid_pocket_url" }); return; }
    try {
      const { owner, contactId } = res.locals.pocketScope;
      const snapshot = await fetchPocketSource(body.data.url);
      const previewToken = signPocketPreview(snapshot, owner, contactId);
      res.json(PreviewCandidatePocketImportResponse.parse({ previewToken, preview: validatedPreview(snapshot) }));
    } catch (e) { fail(res, e); }
  });
  router.get(base, async (_req, res) => {
    try {
      const { owner, contactId } = res.locals.pocketScope;
      const rows = await db.select().from(recruitingPocketImportsTable)
        .where(and(eq(recruitingPocketImportsTable.ownerKey, owner), eq(recruitingPocketImportsTable.contactId, contactId)))
        .orderBy(desc(recruitingPocketImportsTable.importedAt));
      res.json(ListCandidatePocketImportsResponse.parse({ imports: rows.map(metadata) }));
    } catch (e) { fail(res, e); }
  });
  router.post(base, async (req, res) => {
    const body = ConfirmCandidatePocketImportBody.safeParse(req.body);
    if (!body.success || body.data.confirmCandidate !== true) {
      res.status(400).json({ error: "candidate_confirmation_required", detail: "Confirm that this recording belongs to the selected candidate." }); return;
    }
    const { owner, contactId } = res.locals.pocketScope;
    const storage = new ObjectStorageService();
    let createdPath: string | undefined;
    try {
      const snapshot = verifyPocketPreview(body.data.previewToken, owner, contactId);
      const saved = await db.transaction(async tx => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`pocket:${owner}:${contactId}`},0))`);
        // Recheck ownership inside the serialized write; never adopt a deleted/changed candidate.
        const contact = await tx.select({ id: recruitingContactsTable.id }).from(recruitingContactsTable)
          .where(and(eq(recruitingContactsTable.id, contactId), eq(recruitingContactsTable.ownerEmail, owner))).for("share").limit(1);
        if (!contact.length) throw new PocketError("candidate_not_found", 404, "Candidate is no longer available.");
        const [existing] = await tx.select().from(recruitingPocketImportsTable).where(and(
          eq(recruitingPocketImportsTable.ownerKey, owner), eq(recruitingPocketImportsTable.contactId, contactId),
          eq(recruitingPocketImportsTable.sourceSha256, snapshot.sourceSha256),
        )).limit(1);
        if (existing) return { import: metadata(existing), duplicate: true };
        const path = `/objects/candidate-resumes/${randomUUID()}`;
        const mimeType = snapshot.sourceIsHtml ? "text/html; charset=utf-8" : "text/plain; charset=utf-8";
        // Same private create-only storage as resume originals, but never a resume record.
        createdPath = path;
        await storage.storeCandidateResumeObject(path, Buffer.from(snapshot.sourceText), mimeType);
        const [row] = await tx.insert(recruitingPocketImportsTable).values({
          ownerKey: owner, contactId, sourceUrl: snapshot.sourceUrl, sourceSha256: snapshot.sourceSha256,
          objectPath: path, sourceMimeType: mimeType, title: snapshot.title, recordedDate: snapshot.recordedDate,
          duration: snapshot.duration, sections: snapshot.sections, warnings: snapshot.warnings,
          fetchedAt: new Date(snapshot.fetchedAt),
        }).returning();
        return { import: metadata(row), duplicate: false };
      });
      createdPath = undefined; // durable row now owns these bytes
      res.json(ConfirmCandidatePocketImportResponse.parse(saved));
    } catch (e) {
      if (createdPath) {
        try { await storage.deleteCandidateResumeObject(createdPath); }
        catch {
          // Existing durable private-object cleanup queue; never silently lose custody.
          try { await db.execute(sql`INSERT INTO recruiting_resume_object_cleanup(object_path,owner_key)
            VALUES (${createdPath},${owner}) ON CONFLICT DO NOTHING`); }
          catch { res.status(503).json({ error: "pocket_cleanup_unavailable", detail: "Import failed and private-source cleanup could not be confirmed. Administrator review is required." }); return; }
        }
      }
      fail(res, e);
    }
  });
  router.get(`${base}/:importId`, async (req, res) => {
    try {
      const row = await findImport(req, res.locals.pocketScope);
      const bytes = await new ObjectStorageService().readCandidateResumeObject(row.objectPath);
      if (createHash("sha256").update(bytes).digest("hex") !== row.sourceSha256)
        throw new PocketError("pocket_source_integrity_failed", 503, "Retained source checksum mismatch. Content was not displayed.");
      const snapshot = parsePocketSource(bytes.toString("utf8"), row.sourceUrl, row.sourceMimeType.startsWith("text/html"), row.fetchedAt.getTime());
      // Retained organization is immutable even when future parser rules change.
      const content = { ...validatedPreview(snapshot), sections: row.sections, warnings: row.warnings };
      res.json(ReadCandidatePocketImportResponse.parse({ import: metadata(row), content }));
    } catch (e) { fail(res, e); }
  });
  router.delete(`${base}/:importId`, async (req, res) => {
    try {
      const { owner, contactId } = res.locals.pocketScope;
      await db.transaction(async tx => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`pocket:${owner}:${contactId}`},0))`);
        const row = await findImport(req, { owner, contactId }, tx);
        // Retain metadata on storage failure so the UI can honestly retry deletion.
        await new ObjectStorageService().deleteCandidateResumeObject(row.objectPath);
        await tx.delete(recruitingPocketImportsTable).where(eq(recruitingPocketImportsTable.id, row.id));
      });
      res.json(DeleteCandidatePocketImportResponse.parse({ deleted: true }));
    } catch (e) { fail(res, e); }
  });
  return router;
}

async function findImport(req: Request, scope: { owner: string; contactId: number }, connection: Pick<typeof db, "select"> = db) {
  const id = Number(req.params.importId);
  if (!Number.isSafeInteger(id) || id < 1) throw new PocketError("pocket_import_not_found", 404, "Import not found.");
  const [row] = await connection.select().from(recruitingPocketImportsTable).where(and(
    eq(recruitingPocketImportsTable.id, id), eq(recruitingPocketImportsTable.ownerKey, scope.owner),
    eq(recruitingPocketImportsTable.contactId, scope.contactId),
  )).limit(1);
  if (!row) throw new PocketError("pocket_import_not_found", 404, "Import not found.");
  return row;
}
function fail(res: import("express").Response, error: unknown) {
  if (error instanceof PocketError) { res.status(error.status).json({ error: error.code, detail: error.message }); return; }
  // Never echo provider pages, SQL queries, contact details or opaque preview tokens.
  res.status(503).json({ error: "pocket_import_unavailable", detail: "Pocket import storage is unavailable or the operation could not be confirmed. Refresh the saved list before retrying." });
}
