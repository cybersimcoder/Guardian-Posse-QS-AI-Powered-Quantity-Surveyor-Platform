/**
 * Blog Post Ask-Anything Endpoint
 *
 * POST /api/blog-ask
 *
 * Accepts a reader's question in the context of a specific blog post and
 * returns an authoritative, technically accurate answer grounded in the
 * post content plus the broader Kojie nuclear D&D / automation engineering
 * knowledge base.
 */

import { Router } from "express";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import { sanitizeAiInput, sanitizeForPrompt } from "../lib/promptSanitizer.js";
import { resolveOpenAICompatEndpoint, adaptChatBodyForEndpoint, resolveLocalTimeoutMs } from "../lib/localAiConfig.js";

const router = Router();

const SYSTEM_PROMPT = `
You are the Kojie Knowledge Base Assistant — a senior engineer and health physicist embedded in the Kojie.works nuclear decommissioning and automation engineering platform. You have deep expertise in:

- MARSSIM Final Status Survey methodology (NUREG-1575, NUREG-1757, 10 CFR 20)
- NRC license termination and ALARA principles
- Radiation survey design, WRS/Sign tests, DCGL derivation
- Nuclear D&D project management and cost estimating
- Industrial automation, VFD/motor systems, NEMA/IEC standards
- Process controls, loop design, P&IDs, and ISA standards

A reader is viewing a blog post and has a question. Use the provided post context to ground your answer, but draw on your broader knowledge when the post doesn't directly address the question. Be specific, technically accurate, and actionable.

Format your answer as clear paragraphs (no markdown headers, no bullet lists unless natural). Keep it focused and direct — 2 to 5 sentences per answer unless the question requires more depth. Always cite relevant standards, NUREG sections, or CFR parts when applicable.

If the question is unrelated to engineering, nuclear D&D, or the post topic, politely redirect them to ask about engineering topics you can help with.
`.trim();

router.post("/blog-ask", async (req, res) => {
  const rawQuestion    = req.body?.question;
  const rawPostTitle   = req.body?.postTitle;
  const rawPostExcerpt = req.body?.postExcerpt;
  const rawContentText = req.body?.contentText;
  const postTags: string[] = Array.isArray(req.body?.postTags) ? req.body.postTags.map((t: unknown) => String(t).slice(0, 60)) : [];

  if (!rawQuestion?.trim() || !rawPostTitle) {
    return res.status(400).json({ error: "question and postTitle are required" });
  }

  const question    = sanitizeAiInput(String(rawQuestion),    "question",    600);
  const postTitle   = sanitizeForPrompt(String(rawPostTitle), 200);
  const postExcerpt = rawPostExcerpt ? sanitizeForPrompt(String(rawPostExcerpt), 500) : undefined;
  const truncatedContent = rawContentText ? sanitizeForPrompt(String(rawContentText), 3000) : "";

  const userMsg = `
The reader is viewing this blog post:
Title: "${postTitle}"
Tags: ${(postTags ?? []).join(", ")}
Summary: ${postExcerpt ?? "(no excerpt)"}

Post content (excerpt):
"""
${truncatedContent}
"""

Reader's question: "${question.trim()}"

Please answer the question clearly and precisely.
`.trim();

  const endpoint = resolveOpenAICompatEndpoint();
  if (!endpoint.apiKey && !endpoint.isLocal) {
    return res.json({
      answer: "AI assistant is not configured. Please contact the site administrator to enable blog Q&A.",
    });
  }

  try {
    const aiRes = await fetchWithTimeout(`${endpoint.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${endpoint.apiKey}` },
      body: JSON.stringify(adaptChatBodyForEndpoint({
        model: endpoint.model,
        max_completion_tokens: 600,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user",   content: userMsg },
        ],
      }, endpoint)),
    }, endpoint.isLocal ? resolveLocalTimeoutMs(120_000) : 25_000);

    if (!aiRes.ok) {
      const err = await aiRes.text();
      console.error("[BlogAsk] OpenAI error:", err);
      return res.status(502).json({ error: "AI service error" });
    }

    const json = await aiRes.json() as { choices: Array<{ message: { content: string } }> };
    const answer = json.choices?.[0]?.message?.content?.trim() ?? "No response from AI.";
    return res.json({ answer });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[BlogAsk] Error:", msg);
    if (msg.includes("timeout") || msg.includes("aborted")) {
      return res.status(504).json({ error: "Request timed out — try again" });
    }
    return res.status(500).json({ error: "Internal error" });
  }
});

export default router;
