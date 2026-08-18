import { Router } from "express";
import { db } from "@workspace/db";
import { communityRepliesTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";
import * as ws from "../lib/worldsocialService";
import { requireAuth } from "../middleware/security.js";
import { sanitizeForPrompt } from "../lib/promptSanitizer.js";
import { resolveOpenAICompatEndpoint, adaptChatBodyForEndpoint, resolveLocalTimeoutMs } from "../lib/localAiConfig.js";
import { normalizeOpenAIChatBody } from "../lib/openaiCompat.js";

import { isAdminEmail } from "@workspace/admin-emails";

const router = Router();

const ALLOWED_VISIBILITY  = new Set(["public", "private"]);
const ALLOWED_CATEGORIES  = new Set(["general", "dcgl", "marssim", "radiation", "compliance", "reporting"]);
const ALLOWED_TONES       = new Set(["professional", "casual", "technical"]);

function isAdminOrManager(email?: string): boolean {
  if (!email) return false;
  return isAdminEmail(email);
}

/** Strip control chars / zero-width chars + enforce length cap */
function sanitizeText(s: unknown, max = 500): string {
  if (typeof s !== "string") return "";
  return sanitizeForPrompt(s, max);
}

/** Accept only well-formed https:// image URLs; reject everything else */
function sanitizeImageUrl(raw: unknown): string | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:") return null;
    // Must end in a common image extension or be a known CDN
    if (!/\.(jpg|jpeg|png|gif|webp|avif|svg)(\?.*)?$/i.test(url.pathname) &&
        !/\/(image|img|media|upload|photo|cdn)\//i.test(url.pathname)) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

async function generateAiTip(category: string, tone: string): Promise<string> {
  const categoryPrompts: Record<string, string> = {
    general: "nuclear decommissioning project management and best practices",
    dcgl: "Derived Concentration Guideline Levels (DCGL) for C-14 and H-3 in nuclear decommissioning, including DCGL_W of 5,000 dpm/100cm² for C-14 and 15,000 dpm/100cm² for H-3",
    marssim: "MARSSIM (Multi-Agency Radiation Survey and Site Investigation Manual) final status survey planning and execution",
    radiation: "radiation survey techniques, instrumentation, and data quality objectives for nuclear decommissioning",
    compliance: "NRC and regulatory compliance for nuclear facility decommissioning and license termination",
    reporting: "progress claims, quantity surveying, and reporting for nuclear decommissioning projects",
  };

  const toneInstructions: Record<string, string> = {
    professional: "Use a formal, expert tone appropriate for nuclear industry professionals.",
    casual: "Use a friendly, approachable tone while remaining accurate.",
    technical: "Use highly technical language with specific regulatory references, isotope data, and industry standards.",
  };

  const topic = categoryPrompts[category] ?? categoryPrompts.general;
  const toneGuide = toneInstructions[tone] ?? toneInstructions.professional;
  const prompt = `Generate a concise, practical tip (2-4 sentences) about ${topic} for nuclear decommissioning professionals. ${toneGuide} Do not include a title — just the tip content. Make it specific and actionable. Focus on Kojie.works platform capabilities if relevant.`;

  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
          signal: AbortSignal.timeout(12000),
        }
      );
      if (res.ok) {
        const data = await res.json() as any;
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text.trim();
      }
    } catch { /* fall through */ }
  }

  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  if (anthropicKey) {
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": anthropicKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-3-haiku-20240307",
          max_tokens: 300,
          messages: [{ role: "user", content: prompt }],
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const data = await res.json() as any;
        const text = data?.content?.[0]?.text;
        if (text) return text.trim();
      }
    } catch { /* fall through */ }
  }

  const endpoint = resolveOpenAICompatEndpoint();
  if (endpoint.apiKey || endpoint.isLocal) {
    try {
      const res = await fetch(`${endpoint.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${endpoint.apiKey}` },
        body: JSON.stringify(normalizeOpenAIChatBody(adaptChatBodyForEndpoint({
          model: endpoint.isLocal ? endpoint.model : "gpt-5.4-mini",
          messages: [{ role: "user", content: prompt }],
          max_tokens: 300,
        }, endpoint))),
        signal: AbortSignal.timeout(endpoint.isLocal ? resolveLocalTimeoutMs(60_000) : 12000),
      });
      if (res.ok) {
        const data = await res.json() as any;
        const text = data?.choices?.[0]?.message?.content;
        if (text) return text.trim();
      }
    } catch { /* fall through */ }
  }

  const fallbacks: Record<string, string> = {
    dcgl: "Remember: DCGL_EMC = 3 × DCGL_W (C-14: 15,000 dpm/100cm² · H-3: 45,000 dpm/100cm²). Always verify your site-specific DCGLs against the characterisation report before classifying survey units.",
    marssim: "Class 1 areas require the highest measurement density — plan for at least the minimum MARSSIM sample count to ensure your Wilcoxon Rank Sum test has statistical power.",
    radiation: "Always document calibration certificates alongside survey data. NRC reviewers expect traceability from instrument to NIST-traceable source.",
    compliance: "Submit your FSS report checklist against NUREG-1575 Appendix H before final submission — it prevents 90% of RAIs.",
    reporting: "Progress claims should reference survey unit completion percentages, not just area coverage. BOQ line items tied to MARSSIM phases give clients clear milestone visibility.",
    general: "Maintaining a structured photo library with GPS coordinates and timestamps is one of the fastest ways to accelerate NRC FSS review acceptance.",
  };
  return fallbacks[category] ?? fallbacks.general;
}

// ─── GET /api/worldsocial/feed ────────────────────────────────────────────────

router.get("/worldsocial/feed", async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const feed = await ws.getCommunityFeed(limit);
    return res.json({ posts: feed, count: feed.length });
  } catch (err: any) {
    console.error("WorldSocial feed error:", err.message);
    return res.status(503).json({ error: "Community feed unavailable", posts: [], count: 0 });
  }
});

// ─── POST /api/worldsocial/post — open to any authenticated user ─────────────

router.post("/worldsocial/post", async (req, res) => {
  const name      = sanitizeText(req.body?.author_name, 100) || "Community Member";
  const email     = sanitizeText(req.body?.author_email, 200);
  const rawContent = req.body?.content;
  const visibility = ALLOWED_VISIBILITY.has(req.body?.visibility) ? req.body.visibility : "public";
  const image_url  = sanitizeImageUrl(req.body?.image_url);

  if (!rawContent || typeof rawContent !== "string" || rawContent.trim().length === 0) {
    return res.status(400).json({ error: "Content is required" });
  }
  if (rawContent.length > 5000) {
    return res.status(400).json({ error: "Content must be 5000 characters or fewer" });
  }

  const content = sanitizeText(rawContent, 5000);

  try {
    const post = await ws.createPost(
      content,
      name,
      email || "community@kojie.works",
      visibility,
      image_url ?? undefined,
    );
    return res.status(201).json(post);
  } catch (err: any) {
    console.error("WorldSocial post error:", err.message);
    return res.status(503).json({ error: "Failed to post to WorldSocial", detail: err.message });
  }
});

// ─── GET /api/worldsocial/post/:id/replies ───────────────────────────────────

router.get("/worldsocial/post/:id/replies", async (req, res) => {
  try {
    const replies = await db
      .select()
      .from(communityRepliesTable)
      .where(eq(communityRepliesTable.postId, req.params.id))
      .orderBy(communityRepliesTable.createdAt);
    return res.json({ replies, count: replies.length });
  } catch (err: any) {
    console.error("Replies fetch error:", err.message);
    return res.status(500).json({ error: "Failed to fetch replies" });
  }
});

// ─── POST /api/worldsocial/post/:id/reply ────────────────────────────────────

router.post("/worldsocial/post/:id/reply", async (req, res) => {
  const postId = req.params.id;
  const { content, author_name, author_email } = req.body;

  const name = sanitizeText(author_name, 100) || "Community Member";
  const email = sanitizeText(author_email, 200) || "community@kojie.works";
  const text = sanitizeText(content, 2000);

  if (!text) {
    return res.status(400).json({ error: "Reply content is required" });
  }

  try {
    const [reply] = await db
      .insert(communityRepliesTable)
      .values({ postId, authorName: name, authorEmail: email, content: text })
      .returning();

    // Bump comments_count on the WorldSocial post
    try {
      const parent = await ws.getPost(postId);
      await ws.updatePost(postId, { comments_count: (parent.comments_count ?? 0) + 1 });
    } catch { /* best-effort — don't fail if WS update errors */ }

    return res.status(201).json(reply);
  } catch (err: any) {
    console.error("Reply insert error:", err.message);
    return res.status(500).json({ error: "Failed to save reply" });
  }
});

// ─── POST /api/worldsocial/post/:id/like ─────────────────────────────────────

router.post("/worldsocial/post/:id/like", async (req, res) => {
  const postId = req.params.id;
  const email = sanitizeText(req.body.author_email, 200);

  if (!email || !email.includes("@")) {
    return res.status(400).json({ error: "A valid author_email is required to like a post" });
  }

  try {
    const result = await ws.toggleLike(postId, email);
    return res.json(result);
  } catch (err: any) {
    console.error("Like toggle error:", err.message);
    return res.status(503).json({ error: "Failed to toggle like", detail: err.message });
  }
});

// ─── POST /api/worldsocial/share-tip — admin only, JWT required ──────────────

router.post("/worldsocial/share-tip", requireAuth, async (req, res) => {
  const verifiedEmail = (req as any).verifiedEmail as string;
  const { content, category } = req.body;

  if (!isAdminOrManager(verifiedEmail)) {
    return res.status(403).json({ error: "Admin or manager role required" });
  }
  if (!content) return res.status(400).json({ error: "content is required" });

  try {
    const post = await ws.shareTip(content, category ?? "general");
    return res.status(201).json(post);
  } catch (err: any) {
    console.error("WorldSocial share-tip error:", err.message);
    return res.status(503).json({ error: "Failed to share tip", detail: err.message });
  }
});

// ─── POST /api/worldsocial/generate-tip — admin only, JWT required ───────────

router.post("/worldsocial/generate-tip", requireAuth, async (req, res) => {
  const verifiedEmail = (req as any).verifiedEmail as string;
  const rawCategory = req.body?.category;
  const rawTone     = req.body?.tone;
  const post_to_community = req.body?.post_to_community;

  if (!isAdminOrManager(verifiedEmail)) {
    return res.status(403).json({ error: "Admin or manager role required" });
  }

  const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : "general";
  const tone     = ALLOWED_TONES.has(rawTone)     ? rawTone     : "professional";

  try {
    const tipContent = await generateAiTip(category, tone);

    let posted: Awaited<ReturnType<typeof ws.shareTip>> | null = null;
    if (post_to_community) {
      posted = await ws.shareTip(tipContent, category ?? "general");
    }

    return res.json({ tip: tipContent, posted });
  } catch (err: any) {
    console.error("WorldSocial generate-tip error:", err.message);
    return res.status(503).json({ error: "Failed to generate tip", detail: err.message });
  }
});

// ─── GET /api/worldsocial/connection-test ────────────────────────────────────

router.get("/worldsocial/connection-test", async (_req, res) => {
  try {
    const result = await ws.testConnection();
    return res.json(result);
  } catch (err: any) {
    return res.status(503).json({ status: "error", message: err.message });
  }
});

// ─── DELETE /api/worldsocial/post/:id ────────────────────────────────────────

router.delete("/worldsocial/post/:id", async (req, res) => {
  const { author_email } = req.body;
  const email = sanitizeText(author_email, 200);

  try {
    const post = await ws.getPost(req.params.id);
    const isOwner = email && post.author_email === email;
    if (!isOwner && !isAdminOrManager(email)) {
      return res.status(403).json({ error: "You can only delete your own posts" });
    }
    await ws.deletePost(req.params.id);
    return res.json({ deleted: true });
  } catch (err: any) {
    return res.status(503).json({ error: "Failed to delete post", detail: err.message });
  }
});

export default router;
