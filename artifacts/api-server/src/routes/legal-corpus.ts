/**
 * Verified Legal AI — knowledgebase (legal corpus) admin API
 *
 *   GET    /api/legal-corpus              — list uploaded authorities (signed-in)
 *   GET    /api/legal-corpus/:id/sections — view a doc's chunked passages
 *   POST   /api/legal-corpus              — upload/replace an authority (admin)
 *   DELETE /api/legal-corpus/:id          — remove an authority (admin)
 *
 * This corpus is what the two-pass verification engine retrieves against so
 * the four agents check a candidate answer's citations against REAL uploaded
 * text instead of model memory.
 *
 * Gated by Clerk session (cookie on web), matching the demo workspace.
 * Mutations additionally require the signed-in user's email to be on the
 * shared admin allowlist (@workspace/admin-emails).
 */

import { Router } from "express";
import { clerkClient } from "@clerk/express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { isAdminEmail } from "@workspace/admin-emails";
import {
  ingestDocument,
  listDocuments,
  getDocumentSections,
  deleteDocument,
  type GoodLawStatus,
} from "../services/legalCorpus.js";

const router: Router = Router();

// ── Auth helpers ──────────────────────────────────────────────────────────────
function getUserId(req: any): string | null {
  const auth = getAuth(req);
  const claimUserId = auth?.sessionClaims?.userId;
  return auth?.userId || (typeof claimUserId === "string" ? claimUserId : null) || null;
}

async function getUserEmail(userId: string): Promise<string | null> {
  try {
    const user = await clerkClient.users.getUser(userId);
    const primaryId = user.primaryEmailAddressId;
    const primary = user.emailAddresses.find((e) => e.id === primaryId) ?? user.emailAddresses[0];
    const email = primary?.emailAddress;
    return typeof email === "string" ? email : null;
  } catch {
    return null;
  }
}

function requireSignedIn(req: any, res: any, next: any) {
  const userId = getUserId(req);
  if (!userId) {
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  }
  req.clerkUserId = userId;
  next();
}

async function requireAdmin(req: any, res: any, next: any) {
  const userId = getUserId(req);
  if (!userId) {
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  }
  const email = await getUserEmail(userId);
  if (!isAdminEmail(email)) {
    return res.status(403).json({ error: "Admin access required to manage the knowledgebase." });
  }
  req.clerkUserId = userId;
  req.clerkUserEmail = email;
  next();
}

// ── List ──────────────────────────────────────────────────────────────────────
router.get("/legal-corpus", requireSignedIn, async (_req, res) => {
  try {
    const docs = await listDocuments();
    res.json({ docs });
  } catch (err) {
    console.error("[legal-corpus] list failed:", err);
    res.status(500).json({ error: "Failed to list knowledgebase." });
  }
});

// ── Detail (sections) ───────────────────────────────────────────────────────────
router.get("/legal-corpus/:id/sections", requireSignedIn, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid document id." });
  }
  try {
    const result = await getDocumentSections(id);
    if (!result) return res.status(404).json({ error: "Document not found." });
    res.json(result);
  } catch (err) {
    console.error("[legal-corpus] sections failed:", err);
    res.status(500).json({ error: "Failed to load document." });
  }
});

// ── Upload / replace ────────────────────────────────────────────────────────────
const VALID_STATUS = new Set(["good", "questioned", "bad"]);

router.post("/legal-corpus", requireAdmin, async (req: any, res) => {
  const b = req.body ?? {};
  const title = typeof b.title === "string" ? b.title.trim() : "";
  const body = typeof b.body === "string" ? b.body.trim() : "";

  if (!title) return res.status(400).json({ error: "title is required." });
  if (!body) return res.status(400).json({ error: "body (document text) is required." });
  if (body.length > 1_500_000) {
    return res.status(413).json({ error: "Document too large. Split into smaller uploads (max ~1.5M chars)." });
  }

  const goodLawStatus =
    typeof b.goodLawStatus === "string" && VALID_STATUS.has(b.goodLawStatus)
      ? (b.goodLawStatus as GoodLawStatus)
      : "good";

  try {
    const result = await ingestDocument({
      title,
      body,
      slug: typeof b.slug === "string" ? b.slug : undefined,
      citation: typeof b.citation === "string" ? b.citation : undefined,
      authorityType: typeof b.authorityType === "string" ? b.authorityType : undefined,
      jurisdiction: typeof b.jurisdiction === "string" ? b.jurisdiction : undefined,
      court: typeof b.court === "string" ? b.court : undefined,
      effectiveDate: typeof b.effectiveDate === "string" ? b.effectiveDate : undefined,
      goodLawStatus,
      sourceUrl: typeof b.sourceUrl === "string" ? b.sourceUrl : undefined,
      sourceFilename: typeof b.sourceFilename === "string" ? b.sourceFilename : undefined,
      uploadedBy: req.clerkUserEmail || req.clerkUserId,
    });
    res.json({ ok: true, ...result });
  } catch (err: any) {
    const code = String(err?.message || "");
    if (["title_required", "body_required", "no_content_after_chunking"].includes(code)) {
      return res.status(400).json({ error: code });
    }
    console.error("[legal-corpus] ingest failed:", err);
    res.status(500).json({ error: "Failed to ingest document." });
  }
});

// ── Delete ──────────────────────────────────────────────────────────────────────
router.delete("/legal-corpus/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid document id." });
  }
  try {
    const ok = await deleteDocument(id);
    if (!ok) return res.status(404).json({ error: "Document not found." });
    res.json({ ok: true });
  } catch (err) {
    console.error("[legal-corpus] delete failed:", err);
    res.status(500).json({ error: "Failed to delete document." });
  }
});

export default router;
