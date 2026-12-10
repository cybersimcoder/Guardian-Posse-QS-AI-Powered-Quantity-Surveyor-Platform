/**
 * POST /api/projects/:projectId/quick-ask
 *
 * Inline follow-up question endpoint for the AIInsightPanel.
 * Users can ask Kojie a direct question about what they're looking at.
 * Context includes project info + page data so answers are grounded in the actual project.
 */

import { Router } from "express";
import { db } from "@workspace/db";
import { governedAiFetch, inferenceProject, sendAdapterInferenceError } from "../services/governedAiTransport.js";
import { requireAuth } from "../middleware/security.js";
import { resolveOpenAICompatEndpoint, adaptChatBodyForEndpoint, resolveLocalTimeoutMs } from "../lib/localAiConfig.js";
import { injectGpKnowledge } from "../lib/gpKnowledgeBase.js";
import { sanitizeAiInput, sanitizeForPrompt } from "../lib/promptSanitizer.js";
import { boqItemsTable, riskRegisterTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";

const router = Router();

const PAGE_CONTEXT: Record<string, string> = {
  risk:              "a risk register tracking project risks with probability, impact, and mitigation actions",
  "loop-datasheets": "instrument loop datasheets tracking tag names, ranges, fail states, and calibration data",
  "tag-register":    "a SCADA/PLC tag register with instrument tags, protocol addresses, and update rates",
  "loop-performance":"control loop performance logs tracking PID gains, overshoot, settle times, and tuning history",
  "motor-assets":    "a motor and drive asset register with HP ratings, VFD specs, FLA, and operational status",
  oee:               "an OEE (Overall Equipment Effectiveness) dashboard tracking availability, performance, and quality",
  controls:          "an EVM-based project controls system tracking planned vs earned value and change management",
  cyber:             "a cybersecurity assessment module tracking IEC 62443 and NIST SP 800-82 compliance and findings",
};

router.post("/projects/:projectId/quick-ask", requireAuth, async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rawPage = req.body?.page;
    const rawQuestion = req.body?.question;

    if (!rawQuestion?.trim()) return res.status(400).json({ error: "question_required" });

    const question = sanitizeAiInput(String(rawQuestion), "question", 600);
    const page     = sanitizeForPrompt(String(rawPage ?? ""), 80);

    const project = await inferenceProject(req, projectId);

    const [boqItems, risks] = await Promise.all([
      db.select({ desc: boqItemsTable.description, pct: boqItemsTable.completionPct })
        .from(boqItemsTable).where(eq(boqItemsTable.projectId, projectId)).limit(10),
      db.select({ title: riskRegisterTable.title, prob: riskRegisterTable.probability, impact: riskRegisterTable.impact })
        .from(riskRegisterTable).where(eq(riskRegisterTable.projectId, projectId)).limit(10),
    ]);

    const pageCtx = PAGE_CONTEXT[page] ?? `the ${page} page`;

    const endpoint = resolveOpenAICompatEndpoint();
    if (!endpoint.apiKey && !endpoint.isLocal) {
      return res.json({
        answer: "I'd be happy to answer that — connect the AI integration in Settings to enable live responses. In the meantime, check the Kojie Tools calculators below for relevant engineering calculations.",
      });
    }

    const gpContext = injectGpKnowledge(question, { isLocal: endpoint.isLocal });

    const systemPrompt = [
      "You are Kojie — a senior engineering AI partner for Guardian QS, a nuclear decommissioning and industrial project management platform built by Guardian Posse.",
      "",
      "The user is asking a question while looking at " + pageCtx + " for their project.",
      "Answer directly, specifically, and with expert confidence. Reference their project data when relevant.",
      "Keep your answer to 2-4 sentences — concise but complete. Never pad with unnecessary caveats.",
      "If the question is about nuclear D&D regulations (MARSSIM, ALARA, NRC, DOE), answer with authority.",
      "If the question is about Guardian Posse products (VeriGate, PCM^RTOS, Nucleus Codec, SpiderClaw, GP-RTOS, Verified Legal AI), answer using the GP Knowledge blocks provided.",
      "Respond in plain text — no markdown, no bullet points, no headers. Just a clear expert answer.",
      gpContext,
    ].join("\n");

    const userMessage = [
      `Project: ${project.name} | ${project.status} | ${project.overallCompletion}% complete`,
      `BOQ: ${boqItems.length} items | Risks: ${risks.length} items`,
      `Page: ${pageCtx}`,
      "",
      `Question: ${question.trim()}`,
    ].join("\n");

    const aiRes = await governedAiFetch({
      req, projectId, operation: "project/quick-ask",
      sourceRefs: ["project-summary", "boq-count", "risk-count", "question", "gp-knowledge"],
      url: `${endpoint.baseUrl}/chat/completions`, provider: endpoint.isLocal ? "local" : "openai",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${endpoint.apiKey}` },
      body: JSON.stringify(adaptChatBodyForEndpoint({
        model: endpoint.model,
        max_completion_tokens: 300,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user",   content: userMessage },
        ],
      }, endpoint)),
      timeoutMs: endpoint.isLocal ? resolveLocalTimeoutMs(120_000) : 20_000,
    });

    if (!aiRes.ok) {
      req.log?.warn({ status: aiRes.status }, "Quick ask provider failed");
      return res.json({ answer: "I'm having trouble connecting right now. Try refreshing the AI panel or check the full analysis above." });
    }

    const aiJson = await aiRes.json() as any;
    const answer = aiJson?.choices?.[0]?.message?.content?.trim() ?? "I couldn't generate a response — please try again.";

    res.json({ answer });
  } catch (err: any) {
    if (sendAdapterInferenceError(err, res)) return;
    req.log?.error("Quick ask failed");
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
