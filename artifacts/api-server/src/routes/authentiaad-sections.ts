/**
 * AuthentiAAD — Gap 3 + Gap 5
 *
 * Gap 3 — Assignment-Prompt Binding Receipt (APB-CR)
 *   Instructor seals the assignment prompt at creation time. Evaluate endpoint
 *   can accept a promptId and will score whether the submission is responsive
 *   to the sealed prompt. Catches recycled essays that pass AI detection.
 *
 *   POST /api/authentiaad/prompts/seal
 *   GET  /api/authentiaad/prompts/:promptId
 *   POST /api/authentiaad/prompts/:promptId/evaluate
 *
 * Gap 5 — Course-Section Similarity Mesh (CSM-CR)
 *   Each course section is enrolled as a ZeroClaw sub-platform. Every
 *   submission is registered into the section's keyword index. New submissions
 *   are compared against the full section corpus via Jaccard similarity —
 *   catching collusion between students that bypasses public-corpus plagiarism.
 *
 *   POST /api/authentiaad/sections/enroll
 *   GET  /api/authentiaad/sections/:sectionId
 *   POST /api/authentiaad/sections/:sectionId/register
 *   GET  /api/authentiaad/sections/:sectionId/similarity/:fingerprint
 */
import { Router, type Request, type Response } from "express";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import { fetchWithTimeout } from "../lib/aiUtils.js";

const router = Router();

const STATE_DIR  = process.env.SPIDERCLAW_STATE_DIR ?? "/var/lib/spiderclaw";
const LOCAL_BASE = (process.env.AI_LOCAL_BASE_URL ?? "http://localhost:11434/v1").replace(/\/$/, "");
const MODEL      = process.env.AI_LOCAL_MODEL ?? "llama3.2:3b";

const PROMPTS_PATH  = `${STATE_DIR}/authentiaad-prompts.json`;
const SECTIONS_PATH = `${STATE_DIR}/authentiaad-sections.json`;

// ── Helpers ───────────────────────────────────────────────────────────────────

function readJson<T>(p: string): T | null {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) as T; } catch { return null; }
}
function writeJson(p: string, data: unknown): void {
  try {
    fs.mkdirSync(p.split("/").slice(0, -1).join("/"), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(data, null, 2), "utf8");
  } catch { /* non-fatal */ }
}
function sha256(text: string): string { return crypto.createHash("sha256").update(text).digest("hex"); }
function hmac256(key: string, data: string): string { return crypto.createHmac("sha256", key).update(data).digest("hex"); }

// ── Gap 5: Keyword extraction + Jaccard similarity ────────────────────────────

const STOP_WORDS = new Set([
  "the","a","an","and","or","but","in","on","at","to","for","of","with",
  "by","from","is","are","was","were","be","been","being","have","has",
  "had","do","does","did","will","would","could","should","may","might",
  "i","you","he","she","it","we","they","this","that","these","those",
  "my","your","his","her","its","our","their","what","which","who","how",
  "when","where","why","as","if","than","then","so","not","no","more",
  "also","just","can","about","up","out","all","there","one","two","three",
]);

function extractKeywords(text: string): string[] {
  return text.toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 3 && !STOP_WORDS.has(w))
    .reduce((acc: Record<string, number>, w) => { acc[w] = (acc[w] ?? 0) + 1; return acc; }, {})
    // Top 30 by frequency
    .constructor === Object
    ? Object.entries(text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(w => w.length > 3 && !STOP_WORDS.has(w)).reduce((acc: Record<string, number>, w) => { acc[w] = (acc[w] ?? 0) + 1; return acc; }, {}))
        .sort(([, a], [, b]) => b - a).slice(0, 30).map(([w]) => w)
    : [];
}

function topKeywords(text: string): string[] {
  const freq: Record<string, number> = {};
  for (const w of text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/)) {
    if (w.length > 3 && !STOP_WORDS.has(w)) freq[w] = (freq[w] ?? 0) + 1;
  }
  return Object.entries(freq).sort(([, a], [, b]) => b - a).slice(0, 30).map(([w]) => w);
}

function jaccard(setA: string[], setB: string[]): number {
  const a = new Set(setA); const b = new Set(setB);
  const intersection = setA.filter(w => b.has(w)).length;
  const union        = new Set([...a, ...b]).size;
  return union === 0 ? 0 : Math.round((intersection / union) * 100);
}

// ── Gap 3: Prompt store ───────────────────────────────────────────────────────

interface PromptRecord {
  promptId:     string;
  text:         string;
  fingerprint:  string;
  instructorId: string | null;
  sealedAt:     string;
  hmac:         string;
}
type PromptStore = Record<string, PromptRecord>;

function readPrompts(): PromptStore { return readJson<PromptStore>(PROMPTS_PATH) ?? {}; }

function sealPrompt(text: string, instructorId: string | null): PromptRecord {
  const promptId    = `pmt-${crypto.randomBytes(6).toString("hex")}`;
  const fingerprint = sha256(text.trim());
  const sealedAt    = new Date().toISOString();
  const key         = sha256(`${os.hostname()}:apb:${promptId}:${sealedAt}`);
  const payload     = JSON.stringify({ promptId, fingerprint, instructorId, sealedAt });
  const rec: PromptRecord = { promptId, text, fingerprint, instructorId: instructorId ?? null, sealedAt, hmac: hmac256(key, payload) };
  const store = readPrompts();
  store[promptId] = rec;
  writeJson(PROMPTS_PATH, store);
  return rec;
}

// Relevance scoring via local model
const RELEVANCE_SYSTEM = `\
You are an assignment-relevance scorer for the AuthentiAAD platform.

Given an assignment prompt and a student submission, determine whether the submission
actually answers the prompt — not just shares a topic, but specifically addresses the
questions asked, the scope defined, and the format required.

Return ONLY valid JSON:
{
  "relevanceScore": <0-100, where 100 = fully responsive to the prompt>,
  "onTopic": <true/false>,
  "addressesScope": <true/false>,
  "missingElements": [<up to 3 elements from the prompt the submission ignores>],
  "summary": "<one sentence assessment>"
}`;

async function scoreRelevance(promptText: string, docText: string): Promise<{
  relevanceScore: number; onTopic: boolean; addressesScope: boolean;
  missingElements: string[]; summary: string; relevanceMs: number;
}> {
  const t0 = Date.now();
  try {
    const r = await fetchWithTimeout(`${LOCAL_BASE}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: RELEVANCE_SYSTEM },
          { role: "user", content: `PROMPT:\n${promptText.slice(0, 1500)}\n\nSUBMISSION:\n${docText.slice(0, 4000)}` },
        ],
        temperature: 0.1, max_tokens: 400,
      }),
    }, 45_000);

    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json() as { choices?: { message: { content: string } }[] };
    const raw  = data.choices?.[0]?.message?.content ?? "{}";
    const m    = raw.match(/\{[\s\S]*\}/);
    if (!m) throw new Error("non-JSON");

    const p = JSON.parse(m[0]) as { relevanceScore?: number; onTopic?: boolean; addressesScope?: boolean; missingElements?: string[]; summary?: string };
    return {
      relevanceScore:  Math.max(0, Math.min(100, Number(p.relevanceScore ?? 50))),
      onTopic:         Boolean(p.onTopic),
      addressesScope:  Boolean(p.addressesScope),
      missingElements: Array.isArray(p.missingElements) ? p.missingElements.slice(0, 3) : [],
      summary:         p.summary ?? "Relevance analysis complete.",
      relevanceMs:     Date.now() - t0,
    };
  } catch {
    // Heuristic fallback: keyword overlap between prompt and doc
    const promptKw = topKeywords(promptText);
    const docKw    = topKeywords(docText);
    const overlap  = jaccard(promptKw, docKw);
    return {
      relevanceScore: overlap, onTopic: overlap > 30, addressesScope: overlap > 50,
      missingElements: [], summary: `Keyword overlap heuristic: ${overlap}% (Ollama unavailable).`,
      relevanceMs: Date.now() - t0,
    };
  }
}

// ── Gap 5: Section store ──────────────────────────────────────────────────────

interface SectionSubmission { fingerprint: string; keywords: string[]; aiScore: number; submitterId: string | null; ts: string; }
interface SectionRecord { sectionId: string; name: string; enrolledAt: string; hmac: string; submissions: SectionSubmission[]; }
type SectionStore = Record<string, SectionRecord>;

function readSections(): SectionStore { return readJson<SectionStore>(SECTIONS_PATH) ?? {}; }

// ─────────────────────────────────────────────────────────────────────────────
// Gap 3 Routes
// ─────────────────────────────────────────────────────────────────────────────

// POST /api/authentiaad/prompts/seal
router.post("/authentiaad/prompts/seal", (req: Request, res: Response) => {
  const { promptText, instructorId } = req.body as { promptText?: string; instructorId?: string };
  if (!promptText || promptText.trim().length < 10) {
    res.status(400).json({ ok: false, error: "promptText must be at least 10 characters" }); return;
  }
  const rec = sealPrompt(promptText.trim(), instructorId ?? null);
  res.json({
    ok: true, promptId: rec.promptId, fingerprint: rec.fingerprint, sealedAt: rec.sealedAt,
    receipt: { type: "APB-CR", promptId: rec.promptId, fingerprint: rec.fingerprint, instructorId: rec.instructorId, sealedAt: rec.sealedAt, hmac: rec.hmac, message: "Prompt sealed — submissions can now be checked for responsiveness" },
  });
});

// GET /api/authentiaad/prompts/:promptId
router.get("/authentiaad/prompts/:promptId", (req: Request, res: Response) => {
  const rec = readPrompts()[req.params.promptId as string];
  if (!rec) { res.status(404).json({ ok: false, error: "prompt not found" }); return; }
  res.json({
    ok: true, promptId: rec.promptId, fingerprint: rec.fingerprint,
    instructorId: rec.instructorId, sealedAt: rec.sealedAt, hmac: rec.hmac,
    promptPreview: rec.text.slice(0, 200) + (rec.text.length > 200 ? "…" : ""),
  });
});

// POST /api/authentiaad/prompts/:promptId/evaluate
router.post("/authentiaad/prompts/:promptId/evaluate", async (req: Request, res: Response) => {
  const rec = readPrompts()[req.params.promptId as string];
  if (!rec) { res.status(404).json({ ok: false, error: "prompt not found" }); return; }

  const { document: docText, submitterId } = req.body as { document?: string; submitterId?: string };
  if (!docText || docText.trim().length < 20) {
    res.status(400).json({ ok: false, error: "document_too_short" }); return;
  }

  const t0  = Date.now();
  const rel = await scoreRelevance(rec.text, docText);
  const ms  = Date.now() - t0;

  const apbTs  = new Date().toISOString();
  const apbKey = sha256(`${os.hostname()}:apb:${rec.promptId}:${apbTs}`);
  const apbPayload = JSON.stringify({ promptId: rec.promptId, promptFingerprint: rec.fingerprint, submissionFingerprint: sha256(docText.trim()), relevanceScore: rel.relevanceScore, ts: apbTs });

  res.json({
    ok: true,
    promptId:       rec.promptId,
    promptFingerprint: rec.fingerprint,
    submissionFingerprint: sha256(docText.trim()),
    relevanceScore: rel.relevanceScore,
    onTopic:        rel.onTopic,
    addressesScope: rel.addressesScope,
    missingElements: rel.missingElements,
    summary:        rel.summary,
    processingMs:   ms,
    recycledEssayFlag: rel.relevanceScore < 35,
    recycledEssayReason: rel.relevanceScore < 35
      ? `Submission is only ${rel.relevanceScore}% responsive to the sealed prompt — possible recycled essay from a different assignment`
      : null,
    receipt: {
      type: "APB-CR", promptId: rec.promptId, promptFingerprint: rec.fingerprint,
      submissionFingerprint: sha256(docText.trim()), relevanceScore: rel.relevanceScore,
      recycledEssayFlag: rel.relevanceScore < 35, ts: apbTs,
      hmac: hmac256(apbKey, apbPayload),
      message: "Submission scored against sealed assignment prompt",
    },
    meta: { submitterId: submitterId ?? null, relevanceMs: rel.relevanceMs },
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Gap 5 Routes
// ─────────────────────────────────────────────────────────────────────────────

// POST /api/authentiaad/sections/enroll
router.post("/authentiaad/sections/enroll", (req: Request, res: Response) => {
  const { sectionId, sectionName } = req.body as { sectionId?: string; sectionName?: string };
  if (!sectionId?.trim()) { res.status(400).json({ ok: false, error: "sectionId required" }); return; }

  const store    = readSections();
  const existing = store[sectionId];
  const ts       = existing?.enrolledAt ?? new Date().toISOString();
  const key      = sha256(`${os.hostname()}:csm:${sectionId}:${ts}`);
  const payload  = JSON.stringify({ sectionId, name: sectionName ?? sectionId, enrolledAt: ts });

  const rec: SectionRecord = {
    sectionId, name: sectionName ?? sectionId, enrolledAt: ts,
    hmac: hmac256(key, payload),
    submissions: existing?.submissions ?? [],
  };
  store[sectionId] = rec;
  writeJson(SECTIONS_PATH, store);

  res.json({
    ok: true, sectionId, name: rec.name, enrolledAt: rec.enrolledAt,
    submissionCount: rec.submissions.length,
    receipt: { type: "CSM-CR", sectionId, name: rec.name, enrolledAt: rec.enrolledAt, hmac: rec.hmac, message: "Section enrolled — submissions will be indexed for cross-submission similarity" },
  });
});

// GET /api/authentiaad/sections/:sectionId
router.get("/authentiaad/sections/:sectionId", (req: Request, res: Response) => {
  const rec = readSections()[req.params.sectionId as string];
  if (!rec) { res.status(404).json({ ok: false, error: "section not found" }); return; }
  res.json({
    ok: true, sectionId: rec.sectionId, name: rec.name, enrolledAt: rec.enrolledAt,
    submissionCount: rec.submissions.length,
    submissions: rec.submissions.map(s => ({ fingerprint: s.fingerprint, aiScore: s.aiScore, submitterId: s.submitterId, ts: s.ts })),
  });
});

// POST /api/authentiaad/sections/:sectionId/register
router.post("/authentiaad/sections/:sectionId/register", (req: Request, res: Response) => {
  const store = readSections();
  const rec   = store[req.params.sectionId as string];
  if (!rec) { res.status(404).json({ ok: false, error: "section not found — enroll first" }); return; }

  const { document: docText, fingerprint, aiScore, submitterId } =
    req.body as { document?: string; fingerprint?: string; aiScore?: number; submitterId?: string };

  const fp  = fingerprint ?? sha256((docText ?? "").trim());
  const kws = docText ? topKeywords(docText) : [];

  // Check for duplicate
  const dup = rec.submissions.find(s => s.fingerprint === fp);
  if (dup) { res.json({ ok: true, registered: false, reason: "fingerprint already in section corpus", fingerprint: fp }); return; }

  const entry: SectionSubmission = { fingerprint: fp, keywords: kws, aiScore: Number(aiScore ?? 50), submitterId: submitterId ?? null, ts: new Date().toISOString() };
  rec.submissions.push(entry);
  if (rec.submissions.length > 500) rec.submissions = rec.submissions.slice(-500);
  store[req.params.sectionId as string] = rec;
  writeJson(SECTIONS_PATH, store);

  res.json({ ok: true, registered: true, fingerprint: fp, submissionCount: rec.submissions.length, keywordsIndexed: kws.length });
});

// GET /api/authentiaad/sections/:sectionId/similarity/:fingerprint
router.get("/authentiaad/sections/:sectionId/similarity/:fingerprint", (req: Request, res: Response) => {
  const store = readSections();
  const rec   = store[req.params.sectionId as string];
  if (!rec) { res.status(404).json({ ok: false, error: "section not found" }); return; }

  const { fingerprint } = req.params;
  const target = rec.submissions.find(s => s.fingerprint === fingerprint);
  if (!target) { res.status(404).json({ ok: false, error: "fingerprint not registered in this section" }); return; }

  const others = rec.submissions.filter(s => s.fingerprint !== fingerprint);
  const scores = others.map(s => ({
    fingerprint:  s.fingerprint,
    submitterId:  s.submitterId,
    similarity:   jaccard(target.keywords, s.keywords),
    aiScore:      s.aiScore,
    ts:           s.ts,
  })).sort((a, b) => b.similarity - a.similarity);

  const top3    = scores.slice(0, 3);
  const highest = top3[0]?.similarity ?? 0;
  const collusionFlag = highest >= 60;

  const csmTs  = new Date().toISOString();
  const csmKey = sha256(`${os.hostname()}:csm:${req.params.sectionId}:${fingerprint}:${csmTs}`);
  const csmPayload = JSON.stringify({ sectionId: req.params.sectionId, fingerprint, highestSimilarity: highest, collusionFlag, ts: csmTs });

  res.json({
    ok: true, sectionId: req.params.sectionId, fingerprint,
    comparedAgainst: others.length, highestSimilarity: highest,
    collusionFlag, collusionReason: collusionFlag
      ? `Submission is ${highest}% similar (keyword Jaccard) to ${top3[0]?.submitterId ?? "another submission"} in this section — possible collusion`
      : null,
    topMatches: top3,
    receipt: {
      type: "CSM-CR", sectionId: req.params.sectionId, fingerprint,
      comparedAgainst: others.length, highestSimilarity: highest,
      collusionFlag, ts: csmTs, hmac: hmac256(csmKey, csmPayload),
      message: collusionFlag
        ? "COLLUSION FLAG — similarity exceeds 60% threshold against section corpus"
        : "Section similarity check passed",
    },
  });
});

export default router;
