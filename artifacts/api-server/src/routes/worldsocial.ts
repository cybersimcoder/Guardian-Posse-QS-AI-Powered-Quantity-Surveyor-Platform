import { Router } from "express";
import * as ws from "../lib/worldsocialService";

const router = Router();

const ADMIN_EMAILS = ["racollins@gmail.com", "kojie@kojie.works", "cpweaeo@gmail.com"];

function isAdminOrManager(email?: string): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.toLowerCase());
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

  // Try Gemini first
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
    } catch {
      // fall through
    }
  }

  // Try Anthropic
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
    } catch {
      // fall through
    }
  }

  // Try OpenAI
  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          max_tokens: 300,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const data = await res.json() as any;
        const text = data?.choices?.[0]?.message?.content;
        if (text) return text.trim();
      }
    } catch {
      // fall through
    }
  }

  // Template fallback
  const templates: Record<string, string> = {
    general: "Always document your site characterisation data before beginning any decommissioning work. A well-organised data package will streamline NRC licence termination and reduce costly re-surveys.",
    dcgl: "For Smith-East Lab, C-14 DCGL_W is 5,000 dpm/100cm² and H-3 DCGL_W is 15,000 dpm/100cm² (LSC only). Ensure all surface activity measurements are taken within 15 cm of the surface and documented against these site-specific thresholds.",
    marssim: "When designing your MARSSIM Final Status Survey, classify survey units as Class 1, 2, or 3 based on prior use history. Class 1 areas require a minimum of 7 measurements for structure surfaces — use the WRS Test Calculator on Kojie.works to verify your sample sizes.",
    radiation: "Always perform instrument calibration checks at the start and end of each survey shift. Record the calibration source reading, background level, and instrument efficiency on every data sheet — this is required for NRC review.",
    compliance: "10 CFR 20.1402 requires that the dose to a member of the public from residual radioactivity not exceed 25 mrem/year. Ensure your DCGL calculations account for all relevant exposure pathways, including ingestion, inhalation, and direct exposure.",
    reporting: "Progress claims should be tied to measurable, verifiable milestones. Use Kojie.works to generate claim reports with supporting photographic evidence and radiation survey data to strengthen your claim package.",
  };
  return templates[category] ?? templates.general;
}

// ─── GET /api/worldsocial/feed ───────────────────────────────────────────────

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

// ─── POST /api/worldsocial/post ──────────────────────────────────────────────

router.post("/worldsocial/post", async (req, res) => {
  const { content, author_name, author_email, visibility, image_url } = req.body;

  if (!isAdminOrManager(author_email)) {
    return res.status(403).json({ error: "Admin or manager role required to post" });
  }
  if (!content || typeof content !== "string" || content.trim().length === 0) {
    return res.status(400).json({ error: "Content is required" });
  }
  if (content.length > 5000) {
    return res.status(400).json({ error: "Content must be 5000 characters or fewer" });
  }

  try {
    const post = await ws.createPost(
      content.trim(),
      author_name ?? "Kojie.works",
      author_email,
      visibility ?? "public",
      image_url,
    );
    return res.status(201).json(post);
  } catch (err: any) {
    console.error("WorldSocial post error:", err.message);
    return res.status(503).json({ error: "Failed to post to WorldSocial", detail: err.message });
  }
});

// ─── POST /api/worldsocial/share-tip ─────────────────────────────────────────

router.post("/worldsocial/share-tip", async (req, res) => {
  const { content, category, author_email } = req.body;

  if (!isAdminOrManager(author_email)) {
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

// ─── POST /api/worldsocial/generate-tip ──────────────────────────────────────

router.post("/worldsocial/generate-tip", async (req, res) => {
  const { category, tone, author_email, post_to_community } = req.body;

  if (!isAdminOrManager(author_email)) {
    return res.status(403).json({ error: "Admin or manager role required" });
  }

  try {
    const tipContent = await generateAiTip(category ?? "general", tone ?? "professional");

    let posted = null;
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
  if (!isAdminOrManager(author_email)) {
    return res.status(403).json({ error: "Admin or manager role required" });
  }
  try {
    await ws.deletePost(req.params.id);
    return res.json({ deleted: true });
  } catch (err: any) {
    return res.status(503).json({ error: "Failed to delete post", detail: err.message });
  }
});

export default router;
