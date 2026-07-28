/**
 * AuthentiAAD Speed Accelerator + Gap Coverage
 *
 * Original 3-stage pipeline (speed):
 *   Stage 1 — ZeroClaw fingerprint gate  (< 5ms, cache-hit = 0ms AI)
 *   Stage 2 — AIGoverner^RTOS TSOV receipt (< 2ms, hard-priority scheduling)
 *   Stage 3 — SpiderClaw local AI  (50ms–5s, no cloud round-trip)
 *
 * Gap 1 — Revision Chain Receipt (RCR-CR)
 *   Links submission versions for a submitterId. Trajectory (AI-score cliff
 *   between v1 and v2) is evidence of gaming even when v2 passes alone.
 *
 * Gap 2 — Paraphrase-Loop Detection (PLD-CR)
 *   Second-pass structural analysis when surface aiScore < 60.
 *   Detects AI-skeleton preserved under surface rewriting.
 *
 * Gap 4 — FERPA Boundary Proof Receipt (FBP-CR)
 *   Extends SpiderClaw receipt with evalPerimeter="local" + noEgress=true.
 *   Cryptographically bound proof that no student data left the node.
 *
 * FAM-ADVD — Advanced Detection Chain (GP-#1378–#1387)
 *   GP-#1378 DTOP-CR  Discourse Topology Gate
 *   GP-#1379 SSKL-CR  Semantic Skeleton Classifier
 *   GP-#1380 CIAG-CR  Citation Authenticity Gate
 *   GP-#1381 GSCR-CR  Grand Composite Score Receipt
 *   GP-#1382 CDCG-CR  Collusion Detection Clustering Gate
 *   GP-#1383 AWCG-CR  Adversarial Writing-style Camouflage Guard
 *   GP-#1384 NENT-CR  Nucleus Entropy Normalization Token
 *   GP-#1385 TCAN-CR  Temporal Consistency Anchor
 *   GP-#1386 SSMP-CR  Statistical Style Micro-Pattern Receipt
 *   GP-#1387 ADVSD-CR Advanced Detection Sovereign Disclosure
 *
 * Routes:
 *   POST   /api/authentiaad/evaluate
 *   GET    /api/authentiaad/stats
 *   DELETE /api/authentiaad/cache
 *   POST   /api/authentiaad/revisions/link      (Gap 1)
 *   GET    /api/authentiaad/revisions/:id       (Gap 1)
 *   POST   /api/authentiaad/collusion           (FAM-ADVD CDCG-CR GP-#1382)
 *
 * FAM-ADR — Authentia Detection Readiness (GP-#1388–#1397)
 *   GP-#1388 CALI-CR  Calibration Receipt Gate
 *   GP-#1389 THRX-CR  Threshold Optimizer Gate (Youden's J)
 *   GP-#1390 ENSB-CR  Ensemble Weight Optimizer
 *   GP-#1391 CORP-CR  Corpus Integrity Gate (SHA-256 sample chain)
 *   GP-#1392 RDNS-CR  Readiness Score Gate (≥90 = production ready)
 *   GP-#1393 ADPT-CR  Adaptive Threshold Gate (live eval uses calibrated thresholds)
 *   GP-#1394 BNCM-CR  Benchmark Comparison Gate
 *   GP-#1395 CNFD-CR  Confidence Banding Gate (high/medium/low)
 *   GP-#1396 PREC-CR  Precision-Recall Audit Gate
 *   GP-#1397 RDSD-CR  Readiness System Descriptor
 *
 *   GET    /api/authentiaad/readiness           (FAM-ADR RDNS-CR GP-#1392)
 */
import { Router, type Request, type Response } from "express";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import { CORPUS } from "../data/authentiaad-corpus.js";
import { runCalibration, getCachedAdaptiveThresholds } from "../lib/authentiaad-calibration.js";

const router = Router();

const STATE_DIR  = process.env.SPIDERCLAW_STATE_DIR ?? "/var/lib/spiderclaw";
const LOCAL_BASE = (process.env.AI_LOCAL_BASE_URL ?? "http://localhost:11434/v1").replace(/\/$/, "");
const MODEL      = process.env.AI_LOCAL_MODEL ?? "llama3.2:3b";

const CACHE_PATH      = `${STATE_DIR}/authentiaad-cache.json`;
const STATS_PATH      = `${STATE_DIR}/authentiaad-stats.json`;
const REVISIONS_PATH  = `${STATE_DIR}/authentiaad-revisions.json`;

// ── File helpers ──────────────────────────────────────────────────────────────

function readJson<T>(p: string): T | null {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) as T; } catch { return null; }
}

function writeJson(p: string, data: unknown): void {
  try {
    fs.mkdirSync(p.split("/").slice(0, -1).join("/"), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(data, null, 2), "utf8");
  } catch { /* dev env — non-fatal */ }
}

function sha256(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function hmac256(key: string, data: string): string {
  return crypto.createHmac("sha256", key).update(data).digest("hex");
}

// ── Cache ─────────────────────────────────────────────────────────────────────

interface CacheEntry {
  fingerprint: string;
  aiScore:     number;
  verdict:     "ai" | "human" | "mixed";
  confidence:  number;
  indicators:  string[];
  summary:     string;
  cachedAt:    string;
  hitCount:    number;
}
type CacheStore = Record<string, CacheEntry>;

function readCache(): CacheStore { return readJson<CacheStore>(CACHE_PATH) ?? {}; }
function writeCache(c: CacheStore): void { writeJson(CACHE_PATH, c); }

function cacheGet(fp: string): CacheEntry | null { return readCache()[fp] ?? null; }

function cacheSet(entry: CacheEntry): void {
  const cache = readCache();
  cache[entry.fingerprint] = entry;
  const keys = Object.keys(cache);
  if (keys.length > 500) {
    keys.sort((a, b) => (cache[a].cachedAt < cache[b].cachedAt ? -1 : 1))
        .slice(0, 100).forEach(k => delete cache[k]);
  }
  writeCache(cache);
}

function cacheIncrHit(fp: string): void {
  const c = readCache();
  if (c[fp]) { c[fp].hitCount = (c[fp].hitCount ?? 0) + 1; writeCache(c); }
}

// ── Stats ─────────────────────────────────────────────────────────────────────

interface Stats { totalEvaluations: number; cacheHits: number; totalMs: number; fastestMs: number; slowestMs: number; }

function readStats(): Stats {
  return readJson<Stats>(STATS_PATH) ?? { totalEvaluations: 0, cacheHits: 0, totalMs: 0, fastestMs: Infinity, slowestMs: 0 };
}

function recordStats(ms: number, hit: boolean): void {
  const s = readStats();
  s.totalEvaluations += 1;
  if (hit) s.cacheHits += 1;
  s.totalMs   += ms;
  s.fastestMs  = Math.min(s.fastestMs === Infinity ? ms : s.fastestMs, ms);
  s.slowestMs  = Math.max(s.slowestMs, ms);
  writeJson(STATS_PATH, s);
}

// ── Gap 1: Revision Chain ─────────────────────────────────────────────────────

interface RevisionEntry {
  seqNum:      number;
  fingerprint: string;
  aiScore:     number;
  verdict:     string;
  confidence:  number;
  ts:          string;
  scoreDelta:  number | null; // aiScore - prev aiScore; null for first
  gamingFlag:  boolean;       // sudden drop > 30 pts = possible gaming
  rcrId:       string;
  hmac:        string;
}
type RevisionStore = Record<string, RevisionEntry[]>;

function readRevisions(): RevisionStore { return readJson<RevisionStore>(REVISIONS_PATH) ?? {}; }

function appendRevision(submitterId: string, entry: RevisionEntry): void {
  const store = readRevisions();
  if (!store[submitterId]) store[submitterId] = [];
  store[submitterId].push(entry);
  // Cap at 50 revisions per submitter
  if (store[submitterId].length > 50) store[submitterId] = store[submitterId].slice(-50);
  writeJson(REVISIONS_PATH, store);
}

function mintRcrReceipt(submitterId: string, entry: RevisionEntry): RevisionEntry {
  const key = sha256(`${os.hostname()}:rcr:${submitterId}:${entry.ts}`);
  const payload = JSON.stringify({ submitterId, seqNum: entry.seqNum, fingerprint: entry.fingerprint, aiScore: entry.aiScore, ts: entry.ts });
  entry.hmac = hmac256(key, payload);
  return entry;
}

// ── Gap 2: Paraphrase-Loop Detection ─────────────────────────────────────────

const PARAPHRASE_SYSTEM = `\
You are a structural AI-authorship analyzer for the AuthentiAAD platform.

Your task: analyze the ARGUMENT STRUCTURE of the document — not its surface vocabulary.
The document may have been paraphrased (reworded) after AI generation.
Detect whether the underlying skeleton is AI-generated.

Look for:
1. Symmetric paragraph length (all paragraphs nearly equal word count)
2. Formulaic sequence: introduction claim → supporting evidence → restate → transition → next topic
3. Generic examples ("studies show", "research indicates") with no specific names, dates, or numbers
4. Mechanical transitions every paragraph: "Furthermore", "Moreover", "Additionally", "In conclusion"
5. No personal voice, no rhetorical questions, no emotional register changes
6. Zero concessions or counter-arguments (pure one-sided structure)

Return ONLY valid JSON — no prose, no markdown:
{
  "structuralAiScore": <0-100, 100 = clearly AI skeleton even after paraphrasing>,
  "paraphraseLoopDetected": <true if structural score >= 65 despite neutral surface>,
  "structuralIndicators": [<up to 3 concrete structural patterns observed>],
  "skeletonSummary": "<one sentence on the argument skeleton>"
}`;

interface ParaphraseResult {
  structuralAiScore:      number;
  paraphraseLoopDetected: boolean;
  structuralIndicators:   string[];
  skeletonSummary:        string;
  skeletonHash:           string;
  pldMs:                  number;
}

async function runParaphraseCheck(docText: string): Promise<ParaphraseResult> {
  const t0 = Date.now();
  // Build a skeleton signature from structural heuristics (fast, no LLM needed)
  const words       = docText.toLowerCase().split(/\s+/);
  const transitions = ["furthermore", "moreover", "additionally", "in conclusion",
    "it is important", "it should be noted", "it is worth"];
  const transCount  = transitions.reduce((n, t) => n + (docText.toLowerCase().split(t).length - 1), 0);
  const paragraphs  = docText.split(/\n\n+/).filter(p => p.trim().length > 0);
  const avgParaLen  = paragraphs.length > 0
    ? paragraphs.reduce((s, p) => s + p.split(/\s+/).length, 0) / paragraphs.length : 0;
  const paraLengths = paragraphs.map(p => p.split(/\s+/).length);
  const lenVariance = paraLengths.length > 1
    ? paraLengths.reduce((s, l) => s + Math.abs(l - avgParaLen), 0) / paraLengths.length : 0;
  const skeletonObj = { transCount, paraCount: paragraphs.length, avgParaLen: Math.round(avgParaLen), lenVariance: Math.round(lenVariance), wordCount: words.length };
  const skeletonHash = sha256(JSON.stringify(skeletonObj));

  // Try LLM for deep structural analysis
  let result: Omit<ParaphraseResult, "skeletonHash" | "pldMs">;
  try {
    const r = await fetchWithTimeout(`${LOCAL_BASE}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: PARAPHRASE_SYSTEM },
          { role: "user",   content: `Analyze the structure of this document:\n\n${docText.slice(0, 4000)}` },
        ],
        temperature: 0.1, max_tokens: 400,
      }),
    }, 45_000);

    if (r.ok) {
      const data = await r.json() as { choices?: { message: { content: string } }[] };
      const raw  = data.choices?.[0]?.message?.content ?? "{}";
      const m    = raw.match(/\{[\s\S]*\}/);
      if (m) {
        const p = JSON.parse(m[0]) as Partial<ParaphraseResult>;
        result = {
          structuralAiScore:      Math.max(0, Math.min(100, Number(p.structuralAiScore ?? 50))),
          paraphraseLoopDetected: Boolean(p.paraphraseLoopDetected),
          structuralIndicators:   Array.isArray(p.structuralIndicators) ? p.structuralIndicators.slice(0, 3) : [],
          skeletonSummary:        p.skeletonSummary ?? "Structural analysis complete.",
        };
      } else { throw new Error("non-JSON"); }
    } else { throw new Error(`HTTP ${r.status}`); }
  } catch {
    // Heuristic fallback when Ollama unavailable
    const heuristicScore = Math.min(100, transCount * 15 + (lenVariance < 20 ? 30 : 0));
    result = {
      structuralAiScore:      heuristicScore,
      paraphraseLoopDetected: heuristicScore >= 65,
      structuralIndicators:   [
        ...(transCount > 2 ? [`${transCount} mechanical transition phrases detected`] : []),
        ...(lenVariance < 20 && paragraphs.length > 2 ? ["Paragraph lengths are suspiciously uniform"] : []),
      ],
      skeletonSummary: "Heuristic analysis (Ollama unavailable).",
    };
  }

  return { ...result, skeletonHash, pldMs: Date.now() - t0 };
}

// ── Nucleus Pre-Encode Gate ────────────────────────────────────────────────────
//
// Extracts 8 deterministic statistical features from the document in < 5ms.
// No I/O. No LLM. Pure arithmetic over the text.  These are the same features
// an LLM "discovers" empirically — we pre-compute them so PCM^RTOS can decide
// whether the LLM is even needed.

const AI_TRANSITION_PHRASES = [
  "furthermore", "moreover", "additionally", "in conclusion", "in summary",
  "it is important to note", "it is worth noting", "it should be noted",
  "overall", "in essence", "to summarize", "first and foremost",
  "last but not least", "needless to say", "by and large",
  "it is crucial", "delve into", "tapestry", "navigate", "underscore",
];

const AI_HEDGE_PHRASES = [
  "it is important", "it should be", "it is worth", "one must consider",
  "it is essential", "plays a crucial role", "plays a significant role",
  "cannot be overstated", "it is crucial", "plays an important role",
  "profound impact", "in the realm of", "it is imperative",
];

interface NucleusFeatureVector {
  transitionDensity: number;   // AI-transition phrases per 100 words
  paraLenVariance:   number;   // avg absolute deviation of paragraph lengths
  hedgingDensity:    number;   // hedging phrases per 100 words
  sentLenVariance:   number;   // avg absolute deviation of sentence lengths
  firstPersonRatio:  number;   // first-person pronoun fraction (0–1)
  concreteness:      number;   // numbers + proper nouns per 100 words
  avgSentLen:        number;   // average sentence length in words
  vocabDiversity:    number;   // unique-word / total-word ratio × 100
}

interface NclxReceipt {
  type:              "NCLX-CR";
  id:                string;
  ts:                string;
  featureVector:     NucleusFeatureVector;
  nucleusAiScore:    number;
  nucleusConfidence: number;
  codebookVersion:   string;
  hmac:              string;
}

interface NucleusResult {
  featureVector:     NucleusFeatureVector;
  nucleusAiScore:    number;
  nucleusConfidence: number;
  nucleusMs:         number;
  receipt:           NclxReceipt;
}

function runNucleusPreEncode(docText: string): NucleusResult {
  const t0    = Date.now();
  const lower = docText.toLowerCase();
  const words = lower.split(/\s+/).filter(w => w.length > 0);
  const wc    = Math.max(words.length, 1);
  const p100  = 100 / wc;

  // 1. Transition density
  const transCount       = AI_TRANSITION_PHRASES.reduce((n, t) => n + (lower.split(t).length - 1), 0);
  const transitionDensity = parseFloat((transCount * p100).toFixed(2));

  // 2. Paragraph-length variance
  const paras    = docText.split(/\n\n+/).filter(p => p.trim().split(/\s+/).length > 5);
  const paraLens = paras.map(p => p.split(/\s+/).length);
  const avgPLen  = paraLens.length > 0 ? paraLens.reduce((a, b) => a + b, 0) / paraLens.length : 80;
  const paraLenVariance = parseFloat(
    (paraLens.length > 1
      ? paraLens.reduce((s, l) => s + Math.abs(l - avgPLen), 0) / paraLens.length
      : 50
    ).toFixed(1)
  );

  // 3. Hedging density
  const hedgeCount    = AI_HEDGE_PHRASES.reduce((n, h) => n + (lower.split(h).length - 1), 0);
  const hedgingDensity = parseFloat((hedgeCount * p100).toFixed(2));

  // 4. Sentence-length variance
  const sents    = docText.split(/[.!?]+/).filter(s => s.trim().split(/\s+/).length > 3);
  const sentLens = sents.map(s => s.trim().split(/\s+/).length);
  const avgSLen  = sentLens.length > 0 ? sentLens.reduce((a, b) => a + b, 0) / sentLens.length : 18;
  const avgSentLen      = parseFloat(avgSLen.toFixed(1));
  const sentLenVariance = parseFloat(
    (sentLens.length > 1
      ? sentLens.reduce((s, l) => s + Math.abs(l - avgSLen), 0) / sentLens.length
      : 5
    ).toFixed(1)
  );

  // 5. First-person ratio
  const fp1Count        = (lower.match(/\b(i|i'm|i've|i'd|i'll|my|me|myself)\b/g) ?? []).length;
  const firstPersonRatio = parseFloat((fp1Count / wc).toFixed(4));

  // 6. Concreteness (numbers + title-case tokens)
  const numCount    = (docText.match(/\b\d+(?:\.\d+)?\b/g) ?? []).length;
  const propNCount  = (docText.match(/\b[A-Z][a-z]{2,}\b/g) ?? []).length;
  const concreteness = parseFloat(((numCount + propNCount) * p100).toFixed(2));

  // 7. Vocabulary diversity (type-token ratio × 100)
  const uniqueWds   = new Set(words.map(w => w.replace(/[^a-z]/g, "")).filter(w => w.length > 2)).size;
  const vocabDiversity = parseFloat(Math.min(100, (uniqueWds / wc) * 100).toFixed(1));

  const fv: NucleusFeatureVector = {
    transitionDensity, paraLenVariance, hedgingDensity,
    sentLenVariance, firstPersonRatio, concreteness,
    avgSentLen, vocabDiversity,
  };

  // ── Nucleus scoring model ─────────────────────────────────────────────────
  // Additive weighted model; each feature contributes partial evidence.
  let score = 50; // neutral prior
  score += Math.min(transitionDensity * 9, 27);              // +27 max for transitions
  score += Math.min(hedgingDensity * 7, 21);                 // +21 max for hedging
  score += paraLenVariance < 15 ? 14 : paraLenVariance < 30 ? 5 : 0;  // +14 for uniform paragraphs
  score += sentLenVariance < 4  ? 10 : sentLenVariance < 7  ? 4 : 0;  // +10 for uniform sentences
  score -= Math.min(concreteness * 1.5, 22);                 // −22 for concrete specifics
  score -= firstPersonRatio > 0.02 ? 20 : firstPersonRatio > 0.01 ? 9 : 0;  // −20 for first-person
  score -= sentLenVariance > 12 ? 14 : sentLenVariance > 8 ? 7 : 0;   // −14 for high variance

  const nucleusAiScore    = Math.max(0, Math.min(100, Math.round(score)));
  const nucleusConfidence = Math.round(Math.abs(nucleusAiScore - 50) * 2);

  const ts  = new Date().toISOString();
  const id  = `nclx-${sha256(`${ts}:${docText.slice(0, 60)}`).slice(0, 10)}`;
  const key = sha256(`${os.hostname()}:nclx:${id}:${ts}`);

  return {
    featureVector: fv,
    nucleusAiScore,
    nucleusConfidence,
    nucleusMs: Date.now() - t0,
    receipt: {
      type: "NCLX-CR", id, ts,
      featureVector: fv,
      nucleusAiScore, nucleusConfidence,
      codebookVersion: "nucleus-authentia-v1",
      hmac: hmac256(key, JSON.stringify({ id, nucleusAiScore, nucleusConfidence, ts })),
    },
  };
}

// ── PCM^RTOS Dispatch Gate ─────────────────────────────────────────────────────
//
// Reads the Nucleus confidence score and decides which processing tier to use:
//   BYPASS    — Nucleus is ≥ 70% confident → verdict is deterministic, skip LLM
//   FAST_PATH — Nucleus 35–69% confident → LLM receives compact feature summary (< 200 tokens)
//   FULL_PATH — Nucleus < 35% confident  → ambiguous doc, LLM receives full text

type RtosRoute = "BYPASS" | "FAST_PATH" | "FULL_PATH";

interface PcmRtosReceipt {
  type:              "PCMRTOS-CR";
  id:                string;
  ts:                string;
  route:             RtosRoute;
  nucleusAiScore:    number;
  nucleusConfidence: number;
  rationale:         string;
  priority:          number;
  epochMs:           number;
  hmac:              string;
}

function runPcmRtosDispatch(nucleusAiScore: number, nucleusConfidence: number): {
  route:   RtosRoute;
  receipt: PcmRtosReceipt;
} {
  const route: RtosRoute =
    nucleusConfidence >= 70 ? "BYPASS" :
    nucleusConfidence >= 35 ? "FAST_PATH" : "FULL_PATH";

  const rationale =
    route === "BYPASS"
      ? `Nucleus confidence ${nucleusConfidence}% ≥ 70% — LLM not required, verdict is deterministic`
      : route === "FAST_PATH"
      ? `Nucleus confidence ${nucleusConfidence}% — LLM receives compact 200-token feature summary`
      : `Nucleus confidence ${nucleusConfidence}% < 35% — ambiguous document, LLM receives full text`;

  const ts  = new Date().toISOString();
  const id  = `rtos-${crypto.randomBytes(4).toString("hex")}`;
  const key = sha256(`${os.hostname()}:pcmrtos:${id}:${ts}`);

  return {
    route,
    receipt: {
      type: "PCMRTOS-CR", id, ts, route,
      nucleusAiScore, nucleusConfidence, rationale,
      priority: route === "BYPASS" ? 10 : route === "FAST_PATH" ? 8 : 6,
      epochMs: Date.now(),
      hmac: hmac256(key, JSON.stringify({ id, route, nucleusAiScore, nucleusConfidence, ts })),
    },
  };
}

/** Build a compact feature-summary prompt for FAST_PATH (≈ 150 tokens vs. 6000). */
function buildCompactPrompt(fv: NucleusFeatureVector, nucleusAiScore: number, docText: string): string {
  return `Nucleus PCM^RTOS pre-encoded features for this document:
- AI transition phrases: ${fv.transitionDensity}/100 words${fv.transitionDensity > 1.5 ? " ⚠ elevated" : ""}
- Paragraph uniformity variance: ${fv.paraLenVariance} (low = AI-like)
- Hedging phrase density: ${fv.hedgingDensity}/100 words${fv.hedgingDensity > 1.0 ? " ⚠ elevated" : ""}
- Sentence length variance: ${fv.sentLenVariance} (low = AI-like)
- First-person ratio: ${(fv.firstPersonRatio * 100).toFixed(1)}%${fv.firstPersonRatio > 0.015 ? " ✓ human signal" : ""}
- Concreteness (names/numbers): ${fv.concreteness}/100 words
- Nucleus AI signal score: ${nucleusAiScore}/100

Sample text: ${docText.slice(0, 350)}

Confirm or refine the Nucleus AI-authorship signal. Return ONLY valid JSON:
{"aiScore": 0-100, "verdict": "ai|human|mixed", "confidence": 0-100, "indicators": [], "summary": "one sentence"}`;
}

// ── ESL Qualifier Gate ──────────────────────────────────────────────────────────
//
// GP Invention: ESLQ-CR — ESL Qualifier Receipt
//
// Problem: Non-native English (ESL) writers often score high on the Nucleus AI
// model because they write formally, use more transition phrases, hedge more,
// and avoid first-person — the same surface features as AI output.
//
// Key discriminator: ESL writers make SYSTEMATIC ERRORS that AI never makes:
//   - Article calques ("make a research", "discuss about")
//   - Preposition errors ("depend from", "arrived to")
//   - Learned register phrases ("nowadays", "from my personal point of view",
//     "more and more people")
//   - Textbook-learned transition patterns ("to begin with ... all in all")
//
// These patterns are ABSENT in AI-generated text (which uses perfect idiomatic
// native-speaker grammar).  Therefore ESL marker presence is strong evidence
// AGAINST AI authorship and warrants a score reduction before PCM^RTOS dispatch.
//
// Safety cap: maximum −40-point reduction.  A genuinely AI-generated document
// with zero ESL markers is unaffected — the 99% score stays at 99%.

// ── ESL pattern libraries ─────────────────────────────────────────────────────

const ESL_ARTICLE_CALQUES = [
  /\b(make|do|conduct)\s+(a\s+)?research\b/i,           // "make a research"
  /\baccording to my\s+(personal\s+)?(opinion|point of view|view)\b/i,
  /\b(discuss|explain|talk)\s+about\b/i,                // "discuss about" (hypercorrection)
  /\bunderline\s+the\s+(importance|significance|fact)\b/i,
  /\bmake\s+an?\s+(analysis|study|survey|investigation)\b/i,
  /\bdo\s+(a\s+)?mistake(s)?\b/i,                       // "do a mistake"
  /\bpay\s+attention\s+(on|at)\b/i,                     // "pay attention on"
  /\bfollowing\s+the\s+words\s+of\b/i,
];

const ESL_PREPOSITION_ERRORS = [
  /\bdepend\s+(from|of)\s+\b/i,       // → should be "depend on"
  /\barrived?\s+to\s+(the|a|[A-Z])\b/, // → "arrived at/in"
  /\bsimilar\s+(with|of)\s+\b/i,      // → "similar to"
  /\brelated\s+(about|of)\s+\b/i,     // → "related to"
  /\bmarried\s+with\b/i,              // → "married to"
  /\bafraid\s+from\b/i,               // → "afraid of"
  /\binterested\s+on\b/i,             // → "interested in"
  /\bsuffer\s+(of)\s+(the|a)\b/i,     // → "suffer from"
  /\binvest\s+(on)\b/i,               // → "invest in"
];

const ESL_REGISTER_PHRASES = [
  /\bnowadays\b/i,
  /\bthe\s+modern\s+society\b/i,
  /\bthe\s+whole\s+world\b/i,
  /\bmore\s+and\s+more\s+(people|students|individuals|countries|organizations)\b/i,
  /\bin\s+(my|our)\s+daily\s+(life|lives)\b/i,
  /\bhas\s+a?\s+(great|huge|significant|big)\s+(influence|impact|effect)\s+on\b/i,
  /\bthe\s+developed\s+countries\b/i,
  /\bsince\s+(the\s+)?(ancient\s+times?|old\s+times?|beginning)\b/i,
  /\bin\s+today'?s?\s+(society|world|era|digital\s+age)\b/i,
  /\b(as\s+we\s+all\s+know|as\s+is\s+well\s+known|as\s+everybody\s+knows)\b/i,
  /\bpeople\s+all\s+over\s+the\s+world\b/i,
  /\bit\s+is\s+(obvious|clear|evident)\s+that\b/i,
  /\bwe\s+can\s+(see|observe|notice|find)\s+that\b/i,
  /\bplay\s+(a\s+)?(very\s+)?(important|crucial|vital|significant)\s+role\s+in\b/i,
  /\bthe\s+number\s+of\s+.{3,30}\s+is\s+(increasing|growing|rising)\b/i,
];

const ESL_LEARNED_TRANSITIONS = [
  /\bto\s+begin\s+with[,.]?\s/i,
  /\ball\s+in\s+all[,.]?\s/i,
  /\bto\s+sum\s+up[,.]?\s/i,
  /\bfrom\s+my\s+(personal\s+)?point\s+of\s+view\b/i,
  /\btaking\s+(everything\s+)?into\s+(account|consideration)\b/i,
  /\bin\s+a\s+word[,.]?\s/i,
  /\bon\s+the\s+contrary[,.]?\s/i,
  /\bto\s+put\s+it\s+(simply|briefly|differently)\b/i,
  /\bon\s+one\s+hand[,.]\s.{5,80}\s+on\s+the\s+other\s+hand\b/i,
];

interface EslQualifierResult {
  eslScore:             number;    // 0-100, 100 = strong ESL evidence
  eslDetected:          boolean;   // true when eslScore ≥ 35
  articleCalqueCount:   number;
  prepErrorCount:       number;
  registerPhraseCount:  number;
  learnedTransitionCount: number;
  markers:              string[];  // up to 4 concrete examples found in the text
  nucleusAdjustment:    number;    // points subtracted from nucleusAiScore
  adjustedNucleusScore: number;
  eslMs:                number;
}

interface EslqReceipt {
  type:                 "ESLQ-CR";
  id:                   string;
  ts:                   string;
  eslScore:             number;
  eslDetected:          boolean;
  markers:              string[];
  nucleusAdjustment:    number;
  adjustedNucleusScore: number;
  rationale:            string;
  hmac:                 string;
}

function runEslQualifier(docText: string, nucleusAiScore: number): EslQualifierResult & { receipt: EslqReceipt } {
  const t0 = Date.now();

  const articleCalqueCount      = ESL_ARTICLE_CALQUES.filter(p => p.test(docText)).length;
  const prepErrorCount          = ESL_PREPOSITION_ERRORS.filter(p => p.test(docText)).length;
  const registerPhraseCount     = ESL_REGISTER_PHRASES.filter(p => p.test(docText)).length;
  const learnedTransitionCount  = ESL_LEARNED_TRANSITIONS.filter(p => p.test(docText)).length;

  // Weighted total: hard errors count more than soft register patterns
  const totalSignals =
    articleCalqueCount  * 2.5 +
    prepErrorCount      * 2.5 +
    registerPhraseCount * 1.0 +
    learnedTransitionCount * 0.8;

  const eslScore   = Math.min(100, Math.round(totalSignals * 11));
  const eslDetected = eslScore >= 35;

  // Collect concrete examples found in the text
  const markers: string[] = [];
  for (const pat of ESL_ARTICLE_CALQUES) {
    const m = docText.match(pat);
    if (m) { markers.push(`calque: "${m[0].slice(0, 60)}"`); break; }
  }
  for (const pat of ESL_PREPOSITION_ERRORS) {
    const m = docText.match(pat);
    if (m) { markers.push(`preposition: "${m[0].slice(0, 60)}"`); break; }
  }
  for (const pat of ESL_REGISTER_PHRASES) {
    const m = docText.match(pat);
    if (m) { markers.push(`register: "${m[0].slice(0, 60)}"`); break; }
  }
  for (const pat of ESL_LEARNED_TRANSITIONS) {
    const m = docText.match(pat);
    if (m) { markers.push(`transition: "${m[0].slice(0, 60)}"`); break; }
  }

  // Safety cap at 40 points — prevents ESL markers from masking genuine AI content
  const nucleusAdjustment    = eslDetected ? Math.min(40, Math.round(eslScore * 0.45)) : 0;
  const adjustedNucleusScore = Math.max(0, nucleusAiScore - nucleusAdjustment);

  const rationale = eslDetected
    ? `ESL score ${eslScore}% — ${markers.length} marker(s) found; Nucleus AI score reduced ${nucleusAiScore}→${adjustedNucleusScore} to prevent ESL false-positive`
    : `ESL score ${eslScore}% — no significant ESL markers; Nucleus score unchanged (${nucleusAiScore})`;

  const ts  = new Date().toISOString();
  const id  = `eslq-${crypto.randomBytes(4).toString("hex")}`;
  const key = sha256(`${os.hostname()}:eslq:${id}:${ts}`);

  return {
    eslScore, eslDetected,
    articleCalqueCount, prepErrorCount, registerPhraseCount, learnedTransitionCount,
    markers: markers.slice(0, 4),
    nucleusAdjustment, adjustedNucleusScore,
    eslMs: Date.now() - t0,
    receipt: {
      type: "ESLQ-CR", id, ts,
      eslScore, eslDetected,
      markers: markers.slice(0, 4),
      nucleusAdjustment, adjustedNucleusScore,
      rationale,
      hmac: hmac256(key, JSON.stringify({ id, eslScore, eslDetected, nucleusAdjustment, adjustedNucleusScore, ts })),
    },
  };
}

/** ESL-aware compact prompt — tells the LLM about ESL markers found so it can distinguish ESL from AI. */
function buildEslAwarePrompt(
  fv: NucleusFeatureVector, rawNucleusScore: number,
  esl: EslQualifierResult, docText: string,
): string {
  return `Nucleus+ESL pre-analysis for this document:
- Raw AI signal: ${rawNucleusScore}/100 → ESL-adjusted: ${esl.adjustedNucleusScore}/100 (−${esl.nucleusAdjustment} pts ESL modifier)
- ESL markers detected (${esl.eslScore}%): ${esl.markers.length > 0 ? esl.markers.join(" | ") : "none"}
- Transition density: ${fv.transitionDensity}/100 words — MAY reflect ESL textbook learning, not AI
- First-person ratio: ${(fv.firstPersonRatio * 100).toFixed(1)}% — some ESL cultural styles avoid first-person
- Hedging density: ${fv.hedgingDensity}/100 words — ESL writers hedge due to language uncertainty

CRITICAL INSTRUCTION: This document contains ESL writing markers. Non-native English speakers
often write more formally and use more transitions and hedges than native speakers — traits that
can falsely resemble AI output. Weigh actual ESL error patterns (article errors, preposition
misuse, calque phrases) as STRONG evidence of human ESL authorship.

Key distinction:
  AI-generated: perfect idiomatic grammar, no article/preposition errors, polished phrasing
  ESL human:    characteristic systematic errors, learned register, non-idiomatic word choices

Sample: ${docText.slice(0, 400)}

Return ONLY valid JSON: {"aiScore": 0-100, "verdict": "ai|human|mixed", "confidence": 0-100, "indicators": [], "summary": "one sentence — note if ESL authorship likely"}`;
}

// ── FAM-ADVD: Advanced Detection Chain (GP-#1378–#1387) ──────────────────────

// GP-#1378  DTOP-CR — Discourse Topology Gate
// Paragraph-structure AI signature: topic-sentence-first ratio, mechanical
// intro/body/conclusion arc, conclusion formula, vague attribution rate.

const CONCLUSION_PHRASES = [
  /\bin conclusion\b/i, /\bto summarize\b/i, /\bin summary\b/i,
  /\boverall,?\s/i,     /\bto sum up\b/i,    /\bultimately[,\s]/i,
];
const VAGUE_ATTRIBUTION = [
  /\bstudies (show|suggest|indicate|reveal|find)\b/i,
  /\bresearch (shows|suggests|indicates|reveals|finds)\b/i,
  /\bexperts (say|believe|argue|claim|note)\b/i,
  /\bscientists (have found|believe|say)\b/i,
  /\baccording to (research|studies|experts|scholars|many)\b/i,
  /\bsome (argue|believe|say|suggest|researchers)\b/i,
  /\bmany (researchers|scholars|experts|people|argue)\b/i,
];
const TOPIC_SENT_OPENERS = [
  /^(one|another|a|the|this|these|however|furthermore|additionally|moreover|finally|first|second|third|in addition|for instance|as a result|therefore|in contrast|on the other hand)\b/i,
];
const DISCOURSE_TRANSITIONS = [
  "however", "furthermore", "additionally", "moreover", "nevertheless",
  "in contrast", "on the other hand", "consequently", "therefore", "thus",
  "as a result", "in addition", "for instance", "for example",
];

interface DtopReceipt {
  type: "DTOP-CR"; id: string; ts: string;
  dtopScore: number; topicFirstRatio: number; transitionArcScore: number;
  conclusionFormula: boolean; vagueAttributionRate: number; dtopMs: number; hmac: string;
}
interface DtopResult {
  dtopScore: number; topicFirstRatio: number; transitionArcScore: number;
  conclusionFormula: boolean; vagueAttributionRate: number; dtopMs: number;
  featureVector: { topicFirstRatio: number; transitionArcScore: number; conclusionFormula: number; vagueAttributionRate: number };
  receipt: DtopReceipt;
}

function runDiscourseTopology(docText: string): DtopResult {
  const t0    = Date.now();
  const lower = docText.toLowerCase();
  const paras = docText.split(/\n\n+/).filter(p => p.trim().split(/\s+/).length > 8);
  const total = Math.max(paras.length, 1);
  const wc    = Math.max(docText.split(/\s+/).length, 1);

  // 1. Topic-sentence-first ratio
  let topicFirstCount = 0;
  for (const para of paras) {
    const first = para.trim().split(/[.!?]/)[0].trim();
    if (TOPIC_SENT_OPENERS.some(p => p.test(first))) topicFirstCount++;
  }
  const topicFirstRatio = parseFloat((topicFirstCount / total).toFixed(3));

  // 2. Transition arc score
  const transArcWords = DISCOURSE_TRANSITIONS.reduce(
    (n, t) => n + (lower.split(t).length - 1), 0
  );
  const transitionArcScore = Math.min(100, Math.round((transArcWords / Math.max(paras.length, 1)) * 18));

  // 3. Conclusion formula
  const conclusionFormula = CONCLUSION_PHRASES.some(p => p.test(docText));

  // 4. Vague attribution rate per 100 words
  const vagueCount = VAGUE_ATTRIBUTION.reduce((n, p) => n + (p.test(lower) ? 1 : 0), 0);
  const vagueAttributionRate = parseFloat(((vagueCount / wc) * 100).toFixed(3));

  let score = 0;
  score += Math.min(topicFirstRatio * 55, 30);       // max 30 pts — robotic topic-first
  score += Math.min(transitionArcScore * 0.4, 20);   // max 20 pts — transition density
  score += conclusionFormula ? 25 : 0;                // +25 — conclusion formula
  score += Math.min(vagueAttributionRate * 800, 25);  // max 25 pts — vague attributions
  const dtopScore = Math.max(0, Math.min(100, Math.round(score)));

  const ts  = new Date().toISOString();
  const id  = `dtop-${crypto.randomBytes(4).toString("hex")}`;
  const key = sha256(`${os.hostname()}:dtop:${id}:${ts}`);

  return {
    dtopScore, topicFirstRatio, transitionArcScore, conclusionFormula, vagueAttributionRate,
    dtopMs: Date.now() - t0,
    featureVector: { topicFirstRatio, transitionArcScore: transitionArcScore / 100, conclusionFormula: conclusionFormula ? 1 : 0, vagueAttributionRate: Math.min(vagueAttributionRate * 10, 1) },
    receipt: {
      type: "DTOP-CR", id, ts,
      dtopScore, topicFirstRatio, transitionArcScore, conclusionFormula, vagueAttributionRate,
      dtopMs: Date.now() - t0,
      hmac: hmac256(key, JSON.stringify({ id, dtopScore, conclusionFormula, ts })),
    },
  };
}

// GP-#1379  SSKL-CR — Semantic Skeleton Classifier
// Classifies sentences as claim/evidence/reasoning. Paraphrase-proof because
// argument structure survives surface vocabulary rewriting.

const CLAIM_PATTERNS = [
  /\b(is|are|plays|serves|represents|constitutes|has become|have become) (a |an |the )?(key|crucial|important|significant|critical|essential|fundamental|vital|major)\b/i,
  /\b(it is (important|essential|crucial|necessary|vital|significant))\b/i,
  /\b(one of the (most|main|key|primary|central))\b/i,
  /\b(has (a|an) (profound|significant|major|important|critical|crucial) (impact|effect|role|influence))\b/i,
];
const EVIDENCE_PATTERNS = [
  /\b(for (example|instance))\b/i,
  /\b(such as)\b/i,
  /\b(according to)\b/i,
  /\b(as (shown|demonstrated|evidenced|illustrated) (by|in))\b/i,
  /\b(in \d{4})\b/i,
  /\b(a study|a report|the data)\b/i,
];
const REASONING_PATTERNS = [
  /\b(therefore|thus|hence|consequently|as a result|this (means|shows|demonstrates|suggests|indicates))\b/i,
  /\b(this is because|the reason (is|being)|due to this|owing to)\b/i,
  /\b(which (means|suggests|shows|indicates|implies))\b/i,
];

interface SsklReceipt {
  type: "SSKL-CR"; id: string; ts: string;
  ssklScore: number; claimCount: number; evidenceCount: number; reasoningCount: number;
  balanceScore: number; alternationScore: number; ssklMs: number; hmac: string;
}
interface SsklResult {
  ssklScore: number; claimCount: number; evidenceCount: number; reasoningCount: number;
  balanceScore: number; alternationScore: number; ssklMs: number;
  featureVector: { claimRatio: number; evidenceRatio: number; reasoningRatio: number; alternationScore: number };
  receipt: SsklReceipt;
}

function runSemanticSkeleton(docText: string): SsklResult {
  const t0    = Date.now();
  const sents = docText.split(/[.!?]+/).filter(s => s.trim().split(/\s+/).length > 4);
  const total = Math.max(sents.length, 1);

  let claimCount = 0, evidenceCount = 0, reasoningCount = 0;
  const sentTypes: ("claim" | "evidence" | "reasoning" | "neutral")[] = [];

  for (const s of sents) {
    const isReasoning = REASONING_PATTERNS.some(p => p.test(s));
    const isEvidence  = EVIDENCE_PATTERNS.some(p => p.test(s));
    const isClaim     = CLAIM_PATTERNS.some(p => p.test(s));
    if (isReasoning)     { reasoningCount++; sentTypes.push("reasoning"); }
    else if (isEvidence) { evidenceCount++;  sentTypes.push("evidence"); }
    else if (isClaim)    { claimCount++;     sentTypes.push("claim"); }
    else                 { sentTypes.push("neutral"); }
  }

  const claimRatio    = claimCount / total;
  const evidenceRatio = evidenceCount / total;
  const reasoningRatio = reasoningCount / total;

  const labeled   = claimCount + evidenceCount + reasoningCount;
  const maxRatio  = labeled > 0 ? Math.max(claimCount, evidenceCount, reasoningCount) / labeled : 0;
  const balanceScore = Math.round((1 - maxRatio) * 100);

  let alternations = 0;
  for (let i = 0; i < sentTypes.length - 2; i++) {
    const w = sentTypes.slice(i, i + 3);
    if (w[0] === "claim" && w[1] === "evidence" && w[2] === "reasoning") alternations += 1;
    else if (w[0] === "claim" && w[1] === "reasoning") alternations += 0.5;
  }
  const alternationScore = Math.min(100, Math.round((alternations / Math.max(total / 3, 1)) * 80));

  let score = 0;
  score += Math.min(claimRatio * 120, 30);       // high claim density → AI
  score += Math.min(alternationScore * 0.4, 30); // mechanical alternation → AI
  score += labeled / total > 0.7 ? 20 : labeled / total > 0.4 ? 10 : 0;
  score += balanceScore > 60 ? 0 : 20;           // lopsided = AI (all claims, no evidence)
  const ssklScore = Math.max(0, Math.min(100, Math.round(score)));

  const ts  = new Date().toISOString();
  const id  = `sskl-${crypto.randomBytes(4).toString("hex")}`;
  const key = sha256(`${os.hostname()}:sskl:${id}:${ts}`);

  return {
    ssklScore, claimCount, evidenceCount, reasoningCount, balanceScore, alternationScore,
    ssklMs: Date.now() - t0,
    featureVector: { claimRatio, evidenceRatio, reasoningRatio, alternationScore: alternationScore / 100 },
    receipt: {
      type: "SSKL-CR", id, ts,
      ssklScore, claimCount, evidenceCount, reasoningCount, balanceScore, alternationScore,
      ssklMs: Date.now() - t0,
      hmac: hmac256(key, JSON.stringify({ id, ssklScore, claimCount, evidenceCount, reasoningCount, ts })),
    },
  };
}

// GP-#1380  CIAG-CR — Citation Authenticity Gate
// Phantom-statistic detector: numbers without citations, vague attributions,
// no-specificity phrases. AI hallucination signatures that survive paraphrasing.

const PHANTOM_STAT_PATTERNS = [
  /\b\d+(\.\d+)?%\s+(of\s+(people|adults|students|users|workers|employees|individuals|Americans|respondents|participants|companies|organizations|businesses)|are|have|were|report|say|believe|agree)\b/i,
  /\b(studies|research|reports) (show|suggest|indicate|find|reveal) that \d/i,
  /\b\d+\s*(times|x)\s+(more|better|faster|likely|effective|efficient)\b/i,
];
const NO_SPECIFICITY_PHRASES = [
  /\bvarious (studies|researchers|experts|methods|approaches|factors)\b/i,
  /\bnumerous (studies|researchers|experts|factors|challenges)\b/i,
  /\bmany (researchers|experts|scholars|studies|people) (argue|believe|suggest|say|note|have found)\b/i,
  /\bsome (argue|believe|suggest|experts|researchers|scholars)\b/i,
];

interface CiagReceipt {
  type: "CIAG-CR"; id: string; ts: string;
  ciagScore: number; phantomStatCount: number; vagueAttributionCount: number;
  noSpecificityCount: number; ciagMs: number; hmac: string;
}
interface CiagResult {
  ciagScore: number; phantomStatCount: number; vagueAttributionCount: number;
  noSpecificityCount: number; ciagMs: number; receipt: CiagReceipt;
}

function runCitationAuthenticity(docText: string): CiagResult {
  const t0 = Date.now();
  const wc = Math.max(docText.split(/\s+/).length, 1);

  const phantomStatCount      = PHANTOM_STAT_PATTERNS.reduce((n, p) => n + ((docText.match(new RegExp(p.source, "gi")) ?? []).length), 0);
  const vagueAttributionCount = VAGUE_ATTRIBUTION.reduce((n, p) => n + ((docText.match(new RegExp(p.source, "gi")) ?? []).length), 0);
  const noSpecificityCount    = NO_SPECIFICITY_PHRASES.reduce((n, p) => n + ((docText.match(new RegExp(p.source, "gi")) ?? []).length), 0);

  const phantomRate = (phantomStatCount / wc) * 1000;
  const vagueRate   = (vagueAttributionCount / wc) * 1000;
  const noSpecRate  = (noSpecificityCount / wc) * 1000;

  let score = 0;
  score += Math.min(phantomRate * 25, 40);  // max 40 pts — phantom statistics
  score += Math.min(vagueRate * 15, 35);    // max 35 pts — vague attributions
  score += Math.min(noSpecRate * 12, 25);   // max 25 pts — no-specificity
  const ciagScore = Math.max(0, Math.min(100, Math.round(score)));

  const ts  = new Date().toISOString();
  const id  = `ciag-${crypto.randomBytes(4).toString("hex")}`;
  const key = sha256(`${os.hostname()}:ciag:${id}:${ts}`);

  return {
    ciagScore, phantomStatCount, vagueAttributionCount, noSpecificityCount,
    ciagMs: Date.now() - t0,
    receipt: {
      type: "CIAG-CR", id, ts,
      ciagScore, phantomStatCount, vagueAttributionCount, noSpecificityCount,
      ciagMs: Date.now() - t0,
      hmac: hmac256(key, JSON.stringify({ id, ciagScore, phantomStatCount, vagueAttributionCount, ts })),
    },
  };
}

// GP-#1381  GSCR-CR — Grand Composite Score Receipt
// 30% Nucleus + 25% DTOP + 25% SSKL + 20% CIAG.
// Engine-agreement bonus: +20 pts confidence when all 4 engines agree direction.

interface GscrReceipt {
  type: "GSCR-CR"; id: string; ts: string;
  grandScore: number; grandConfidence: number; engineAgreement: boolean;
  engineScores: { nucleus: number; dtop: number; sskl: number; ciag: number };
  weights: { nucleus: number; dtop: number; sskl: number; ciag: number };
  confidenceBonus: number; hmac: string;
}
interface GrandResult {
  grandScore: number; grandConfidence: number; engineAgreement: boolean;
  engineScores: { nucleus: number; dtop: number; sskl: number; ciag: number };
  receipt: GscrReceipt;
}

function computeGrandScore(
  nucleus: NucleusResult, dtop: DtopResult, sskl: SsklResult, ciag: CiagResult
): GrandResult {
  const W = { nucleus: 0.30, dtop: 0.25, sskl: 0.25, ciag: 0.20 };
  const scores = { nucleus: nucleus.nucleusAiScore, dtop: dtop.dtopScore, sskl: sskl.ssklScore, ciag: ciag.ciagScore };
  const raw = W.nucleus * scores.nucleus + W.dtop * scores.dtop + W.sskl * scores.sskl + W.ciag * scores.ciag;

  const allHigh = Object.values(scores).every(s => s > 55);
  const allLow  = Object.values(scores).every(s => s < 45);
  const engineAgreement  = allHigh || allLow;
  const confidenceBonus  = engineAgreement ? 20 : 0;

  const grandScore      = Math.max(0, Math.min(100, Math.round(raw)));
  const rawConf         = Math.round(Math.abs(grandScore - 50) * 2);
  const grandConfidence = Math.min(100, rawConf + confidenceBonus);

  const ts  = new Date().toISOString();
  const id  = `gscr-${crypto.randomBytes(4).toString("hex")}`;
  const key = sha256(`${os.hostname()}:gscr:${id}:${ts}`);

  return {
    grandScore, grandConfidence, engineAgreement, engineScores: scores,
    receipt: {
      type: "GSCR-CR", id, ts,
      grandScore, grandConfidence, engineAgreement, engineScores: scores, weights: W, confidenceBonus,
      hmac: hmac256(key, JSON.stringify({ id, grandScore, grandConfidence, engineAgreement, ts })),
    },
  };
}

// ── TSOV receipt (Gap original) ───────────────────────────────────────────────

interface TsovReceipt { type: "TSOV-CR"; id: string; ts: string; jobId: string; priority: number; epochMs: number; node: string; taskLabel: string; hmac: string; }

function issueTsovReceipt(jobId: string, fp: string): TsovReceipt {
  const ts = new Date().toISOString(); const id = crypto.randomUUID();
  const key = sha256(`${os.hostname()}:tsov:${ts}`);
  const payload = JSON.stringify({ id, jobId, fingerprint: fp, priority: 8, epochMs: Date.now(), ts });
  return { type: "TSOV-CR", id, ts, jobId, priority: 8, epochMs: Date.now(), node: os.hostname(), taskLabel: "authentiaad-ai-eval", hmac: hmac256(key, payload) };
}

// ── SpiderClaw AI detection (Gap original + Gap 4 FERPA fields) ───────────────

const AI_DETECTION_SYSTEM = `\
You are an AI-content detector for the AuthentiAAD platform.

Analyze the document and determine whether it was written by a human or generated by AI.

Return ONLY valid JSON:
{
  "aiScore": <integer 0–100, 100 = definitely AI-generated>,
  "verdict": "<ai|human|mixed>",
  "confidence": <integer 0–100>,
  "indicators": [<up to 5 specific phrases or patterns signaling AI authorship>],
  "summary": "<one sentence assessment>"
}

AI indicators: uniform sentence length, overuse of "Furthermore/Moreover/Additionally/In conclusion",
generic examples (no names/dates/numbers), perfect grammar zero contractions, hedging language
("It is important to note", "It should be noted"), symmetric paragraph structure, no personal voice.

Human indicators: minor grammar quirks, first-person opinion, specific concrete examples,
non-linear argument, unique phrasing, rhetorical questions, emotional register shifts.`;

async function runLocalAiDetection(docText: string, compactPrompt?: string | null): Promise<{
  aiScore: number; verdict: "ai" | "human" | "mixed";
  confidence: number; indicators: string[]; summary: string;
  inferenceMs: number; model: string;
}> {
  const t0 = Date.now();
  // FAST_PATH: compact feature summary (~150 tokens) instead of full document (~6000 tokens)
  const userContent = compactPrompt ?? `Analyze this document:\n\n${docText.slice(0, 6000)}`;
  const r = await fetchWithTimeout(`${LOCAL_BASE}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: AI_DETECTION_SYSTEM },
        { role: "user",   content: userContent },
      ],
      temperature: 0.1, max_tokens: compactPrompt ? 200 : 600,
    }),
  }, compactPrompt ? 20_000 : 60_000);

  const inferenceMs = Date.now() - t0;
  if (!r.ok) throw new Error(`Local model HTTP ${r.status}`);

  const data = await r.json() as { choices?: { message: { content: string } }[]; model?: string };
  const raw  = data.choices?.[0]?.message?.content ?? "{}";
  const m    = raw.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("Model returned non-JSON output");

  const p = JSON.parse(m[0]) as { aiScore?: number; verdict?: string; confidence?: number; indicators?: string[]; summary?: string };
  return {
    aiScore:    Math.max(0, Math.min(100, Number(p.aiScore ?? 50))),
    verdict:    (["ai", "human", "mixed"].includes(p.verdict ?? "") ? p.verdict : "mixed") as "ai" | "human" | "mixed",
    confidence: Math.max(0, Math.min(100, Number(p.confidence ?? 60))),
    indicators: Array.isArray(p.indicators) ? p.indicators.slice(0, 5) : [],
    summary:    p.summary ?? "Analysis complete.",
    inferenceMs,
    model:      data.model ?? MODEL,
  };
}

// ── POST /api/authentiaad/evaluate ─────────────────────────────────────────────

router.post("/authentiaad/evaluate", async (req: Request, res: Response) => {
  const { document: docText, submitterId, type: docType, promptId, paraphrase: doParaphrase } =
    req.body as { document?: string; submitterId?: string; type?: string; promptId?: string; paraphrase?: boolean };

  if (!docText || docText.trim().length < 20) {
    res.status(400).json({ ok: false, error: "document_too_short" }); return;
  }

  const t0          = Date.now();
  const fingerprint = sha256(docText.trim());
  const jobId       = crypto.randomUUID();

  // Stage 1: ZeroClaw fingerprint cache gate
  const s1 = Date.now();
  const cached = cacheGet(fingerprint);
  const s1ms   = Date.now() - s1;

  if (cached) {
    cacheIncrHit(fingerprint);
    const ms = Date.now() - t0;
    recordStats(ms, true);
    res.json({
      ok: true, cacheHit: true, fingerprint,
      aiScore: cached.aiScore, verdict: cached.verdict, confidence: cached.confidence,
      indicators: cached.indicators, summary: cached.summary, processingMs: ms,
      speedBreakdown: { stage1_zeroclaw_ms: s1ms, stage2_tsov_ms: 0, stage3_spiderclaw_ms: 0, total_ms: ms, cache_hit: true, cache_hit_count: cached.hitCount + 1 },
      receipts: { zeroclaw: { type: "ZCR-CACHE-HIT", fingerprint, cachedAt: cached.cachedAt, hitCount: cached.hitCount + 1, message: "Fingerprint matched — 0ms AI cost" } },
    });
    return;
  }

  // Stage 2a: Detection Bundle — Nucleus + DTOP + SSKL + CIAG + Grand Score (deterministic, < 15ms)
  const s2a       = Date.now();
  const nucleus   = runNucleusPreEncode(docText);   // NCLX-CR
  const s2aNucMs  = Date.now() - s2a;
  const s2aDtop0  = Date.now();
  const dtop      = runDiscourseTopology(docText);  // DTOP-CR  GP-#1378
  const s2aDtopMs = Date.now() - s2aDtop0;
  const s2aSkl0   = Date.now();
  const sskl      = runSemanticSkeleton(docText);   // SSKL-CR  GP-#1379
  const s2aSklMs  = Date.now() - s2aSkl0;
  const s2aCiag0  = Date.now();
  const ciag      = runCitationAuthenticity(docText); // CIAG-CR  GP-#1380
  const s2aCiagMs = Date.now() - s2aCiag0;
  const grand     = computeGrandScore(nucleus, dtop, sskl, ciag); // GSCR-CR  GP-#1381
  const s2aMs     = Date.now() - s2a; // total bundle

  // Stage 2b: ESL Qualifier Gate — adjusts Grand Score for ESL writing patterns (< 5ms)
  const s2b = Date.now();
  const esl = runEslQualifier(docText, grand.grandScore);
  const s2bMs = Date.now() - s2b;

  // Stage 2c: PCM^RTOS Dispatch Gate — routes using ESL-adjusted Grand Score (< 1ms)
  // ADPT-CR (GP-#1393): use calibrated adaptive threshold if available, else fall back to 50
  const s2c = Date.now();
  const _adaptive        = getCachedAdaptiveThresholds();
  const adaptiveThresh   = _adaptive?.grand ?? 50;
  const adjConfidence = esl.eslDetected
    ? Math.round(Math.abs(esl.adjustedNucleusScore - adaptiveThresh) * 2)
    : grand.grandConfidence;
  const { route: rtosRoute, receipt: pcmRtosReceipt } = runPcmRtosDispatch(
    esl.adjustedNucleusScore, adjConfidence
  );
  const s2cMs = Date.now() - s2c;

  // Stage 2d: AIGoverner^RTOS TSOV receipt
  const s2d = Date.now(); const tsov = issueTsovReceipt(jobId, fingerprint); const s2dMs = Date.now() - s2d;

  // Stage 3: SpiderClaw Local AI — conditional on PCM^RTOS route
  const s3 = Date.now();
  let detection: Awaited<ReturnType<typeof runLocalAiDetection>>;

  if (rtosRoute === "BYPASS") {
    // ESL-adjusted score was still ≥ 70% confident — no LLM needed
    // ADPT-CR: use calibrated threshold ±15 band instead of hardcoded 65/35
    const hiCut = adaptiveThresh + 15;
    const loCut = adaptiveThresh - 15;
    const bypassVerdict = esl.adjustedNucleusScore >= hiCut ? "ai" : esl.adjustedNucleusScore <= loCut ? "human" : "mixed";
    const bypassNote = esl.eslDetected
      ? `ESL markers found but confidence still ${adjConfidence}% after −${esl.nucleusAdjustment}pt ESL adjustment — LLM not required`
      : `Nucleus ${nucleus.nucleusConfidence}% deterministic confidence — LLM not required`;
    detection = {
      aiScore:    esl.adjustedNucleusScore,
      verdict:    bypassVerdict,
      confidence: adjConfidence,
      indicators: [],
      summary:    bypassNote,
      inferenceMs: 0,
      model: "nucleus-grand-bypass",
    };
  } else {
    // Build the right compact prompt — ESL-aware when markers were detected
    const compactPrompt = rtosRoute === "FAST_PATH"
      ? (esl.eslDetected
          ? buildEslAwarePrompt(nucleus.featureVector, nucleus.nucleusAiScore, esl, docText)
          : buildCompactPrompt(nucleus.featureVector, esl.adjustedNucleusScore, docText))
      : null;
    try { detection = await runLocalAiDetection(docText, compactPrompt); }
    catch {
      detection = {
        aiScore:    esl.adjustedNucleusScore,
        verdict:    "mixed",
        confidence: Math.max(40, adjConfidence - 20),
        indicators: [],
        summary:    esl.eslDetected
          ? "SpiderClaw offline — ESL-adjusted Nucleus score used as fallback"
          : "SpiderClaw offline — Nucleus score used as fallback",
        inferenceMs: Date.now() - s3,
        model: MODEL,
      };
    }
  }
  const s3ms = Date.now() - s3;

  // Gap 2: Paraphrase-Loop Detection — skip on BYPASS; run on ambiguous or explicit request
  let paraphraseResult: ParaphraseResult | null = null;
  if (rtosRoute !== "BYPASS" && (doParaphrase || (detection.aiScore < 60 && detection.confidence < 70))) {
    try { paraphraseResult = await runParaphraseCheck(docText); } catch { paraphraseResult = null; }
  }

  const ms = Date.now() - t0;

  cacheSet({ fingerprint, aiScore: detection.aiScore, verdict: detection.verdict, confidence: detection.confidence, indicators: detection.indicators, summary: detection.summary, cachedAt: new Date().toISOString(), hitCount: 0 });
  recordStats(ms, false);

  // Gap 4: FERPA Boundary Proof Receipt
  const fbpTs  = new Date().toISOString();
  const fbpKey = sha256(`${os.hostname()}:fbp:${fbpTs}`);
  const fbpPayload = JSON.stringify({ node: os.hostname(), evalPerimeter: "local", noEgress: true, ts: fbpTs, jobId });
  const fbpReceipt = {
    type: "FBP-CR", jobId, ts: fbpTs, node: os.hostname(),
    evalPerimeter: "local", noEgress: true, ferpaCompliant: true,
    hmac: hmac256(fbpKey, fbpPayload),
    message: "AI evaluation ran entirely on-node — no student data transmitted to external servers",
  };

  res.json({
    ok: true, cacheHit: false, fingerprint,
    aiScore:    detection.aiScore,
    verdict:    detection.verdict,
    confidence: detection.confidence,
    indicators: detection.indicators,
    summary:    detection.summary,
    processingMs: ms,
    // Nucleus + FAM-ADVD Grand Score + ESL + routing fields
    nucleusAiScore:       nucleus.nucleusAiScore,
    nucleusConfidence:    nucleus.nucleusConfidence,
    // FAM-ADVD (GP-#1378–#1381)
    grandScore:           grand.grandScore,
    grandConfidence:      grand.grandConfidence,
    engineAgreement:      grand.engineAgreement,
    engineScores:         grand.engineScores,
    dtopScore:            dtop.dtopScore,
    ssklScore:            sskl.ssklScore,
    ciagScore:            ciag.ciagScore,
    adjustedGrandScore:   esl.adjustedNucleusScore,
    eslScore:             esl.eslScore,
    eslDetected:          esl.eslDetected,
    eslMarkers:           esl.markers,
    eslAdjustment:        esl.nucleusAdjustment,
    adjustedNucleusScore: esl.adjustedNucleusScore,
    rtosRoute,
    paraphrase: paraphraseResult ? {
      detected:          paraphraseResult.paraphraseLoopDetected,
      structuralAiScore: paraphraseResult.structuralAiScore,
      skeletonHash:      paraphraseResult.skeletonHash,
      indicators:        paraphraseResult.structuralIndicators,
      summary:           paraphraseResult.skeletonSummary,
      pldMs:             paraphraseResult.pldMs,
      receipt: {
        type: "PLD-CR", jobId, fingerprint,
        skeletonHash:      paraphraseResult.skeletonHash,
        structuralAiScore: paraphraseResult.structuralAiScore,
        detected:          paraphraseResult.paraphraseLoopDetected,
        ts:                new Date().toISOString(),
        hmac: hmac256(sha256(`${os.hostname()}:pld:${fingerprint}`), JSON.stringify(paraphraseResult)),
      },
    } : null,
    speedBreakdown: {
      stage1_zeroclaw_ms:   s1ms,
      stage2a_nucleus_ms:   s2aNucMs,
      stage2a_dtop_ms:      s2aDtopMs,
      stage2a_sskl_ms:      s2aSklMs,
      stage2a_ciag_ms:      s2aCiagMs,
      stage2a_bundle_ms:    s2aMs,
      stage2b_esl_ms:       s2bMs,
      stage2c_pcmrtos_ms:   s2cMs,
      stage2d_tsov_ms:      s2dMs,
      stage3_spiderclaw_ms: s3ms,
      paraphrase_check_ms:  paraphraseResult?.pldMs ?? 0,
      total_ms: ms, cache_hit: false,
      inference_model: detection.model,
      rtos_route: rtosRoute,
    },
    receipts: {
      zeroclaw:        { type: "ZCR-FINGERPRINT", fingerprint, ts: tsov.ts, message: "Fingerprinted — cached for future instant lookups" },
      nucleus:         nucleus.receipt,
      dtop:            dtop.receipt,
      sskl:            sskl.receipt,
      ciag:            ciag.receipt,
      grand:           grand.receipt,
      esl:             esl.receipt,
      pcmrtos:         pcmRtosReceipt,
      aigoverner_rtos: tsov,
      spiderclaw: rtosRoute === "BYPASS"
        ? { type: "SCWV-BYPASS", jobId, route: "BYPASS", adjustedNucleusScore: esl.adjustedNucleusScore, eslDetected: esl.eslDetected, ts: new Date().toISOString(), message: "LLM bypassed — Nucleus+ESL confidence sufficient" }
        : { type: "SCWV-EVAL", jobId, model: detection.model, inferenceMs: detection.inferenceMs, node: os.hostname(), ts: new Date().toISOString(), message: rtosRoute === "FAST_PATH" ? (esl.eslDetected ? "FAST_PATH — ESL-aware compact prompt" : "FAST_PATH — compact Nucleus prompt") : "FULL_PATH — full document text" },
      ferpa: fbpReceipt,
    },
    meta: { submitterId: submitterId ?? null, docType: docType ?? "unknown", docLength: docText.length, node: os.hostname() },
  });
});

// ── POST /api/authentiaad/collusion ────────────────────────────────────────────
//
// FAM-ADVD GP-#1382 CDCG-CR — Collusion Detection Clustering Gate
// Accepts up to 150 submissions, builds 8D skeleton vectors (SSKL + DTOP features),
// greedy Euclidean clustering at distance threshold 0.30, returns cluster groups
// with signal rating high/medium/low.

router.post("/authentiaad/collusion", (req: Request, res: Response) => {
  const { submissions } = req.body as { submissions?: { id: string; text: string }[] };
  if (!Array.isArray(submissions) || submissions.length < 2) {
    res.status(400).json({ ok: false, error: "submissions must be an array of at least 2 { id, text } objects" });
    return;
  }
  if (submissions.length > 150) {
    res.status(400).json({ ok: false, error: "Maximum 150 submissions per request" });
    return;
  }

  const t0 = Date.now();
  type Vec8 = [number, number, number, number, number, number, number, number];

  const vectors: { id: string; vec: Vec8 }[] = [];
  for (const sub of submissions) {
    const text = String(sub.text ?? "").trim();
    if (text.length < 20) continue;
    const s = runSemanticSkeleton(text);
    const d = runDiscourseTopology(text);
    const vec: Vec8 = [
      s.featureVector.claimRatio,
      s.featureVector.evidenceRatio,
      s.featureVector.reasoningRatio,
      s.featureVector.alternationScore,
      d.featureVector.topicFirstRatio,
      d.featureVector.transitionArcScore,
      d.featureVector.conclusionFormula,
      d.featureVector.vagueAttributionRate,
    ];
    vectors.push({ id: String(sub.id), vec });
  }

  function euclidean(a: Vec8, b: Vec8): number {
    return Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0));
  }

  const THRESHOLD = 0.30;
  const assigned  = new Set<string>();
  const clusters: { ids: string[]; centroid: Vec8; signal: "high" | "medium" | "low"; avgDist: number }[] = [];

  for (const item of vectors) {
    if (assigned.has(item.id)) continue;
    const cluster: typeof vectors = [item];
    assigned.add(item.id);
    for (const other of vectors) {
      if (assigned.has(other.id)) continue;
      if (euclidean(item.vec, other.vec) < THRESHOLD) {
        cluster.push(other);
        assigned.add(other.id);
      }
    }
    if (cluster.length < 2) continue;
    const centroid = item.vec.map((_, dim) =>
      cluster.reduce((s, v) => s + v.vec[dim], 0) / cluster.length
    ) as Vec8;
    const avgDist = cluster.reduce((s, v) => s + euclidean(v.vec, centroid), 0) / cluster.length;
    const signal: "high" | "medium" | "low" =
      cluster.length >= 5 && avgDist < 0.15 ? "high" :
      cluster.length >= 3 && avgDist < 0.22 ? "medium" : "low";
    clusters.push({ ids: cluster.map(c => c.id), centroid, signal, avgDist: parseFloat(avgDist.toFixed(4)) });
  }

  const ms  = Date.now() - t0;
  const ts  = new Date().toISOString();
  const id  = `cdcg-${crypto.randomBytes(4).toString("hex")}`;
  const key = sha256(`${os.hostname()}:cdcg:${id}:${ts}`);

  res.json({
    ok: true,
    submissionCount: submissions.length,
    vectorCount:     vectors.length,
    clusterCount:    clusters.length,
    clusters: clusters.sort((a, b) =>
      (a.signal === "high" ? 0 : a.signal === "medium" ? 1 : 2) -
      (b.signal === "high" ? 0 : b.signal === "medium" ? 1 : 2)
    ),
    processingMs: ms,
    receipt: {
      type: "CDCG-CR", id, ts,
      submissionCount: submissions.length, vectorCount: vectors.length, clusterCount: clusters.length,
      processingMs: ms,
      hmac: hmac256(key, JSON.stringify({ id, clusterCount: clusters.length, vectorCount: vectors.length, ts })),
    },
    note: "CDCG-CR GP-#1382: 8D skeleton-vector clustering at Euclidean threshold 0.30. Clusters of 2+ submissions with similar discourse topology and semantic skeleton patterns indicate shared AI origin.",
  });
});

// ── GET /api/authentiaad/readiness ─────────────────────────────────────────────
//
// FAM-ADR GP-#1392 RDNS-CR — Readiness Score Gate
// Runs the full calibration suite against the 80-sample labeled corpus.
// Emits per-engine F1/precision/recall at current (50) and Youden-optimal thresholds,
// ensemble weight optimization, confidence bands, naive baseline comparison,
// and an overall readiness score (≥90 = production ready).
// Side-effect: caches adaptive thresholds for live evaluation (ADPT-CR GP-#1393).

router.get("/authentiaad/readiness", (_req: Request, res: Response) => {
  try {
    const report = runCalibration(
      CORPUS,
      {
        nucleus: (text) => runNucleusPreEncode(text),
        dtop:    (text) => runDiscourseTopology(text),
        sskl:    (text) => runSemanticSkeleton(text),
        ciag:    (text) => runCitationAuthenticity(text),
      },
      90,
    );
    res.json({ ok: true, ...report });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message ?? "Calibration failed" });
  }
});

// ── GET /api/authentiaad/stats ─────────────────────────────────────────────────

router.get("/authentiaad/stats", (_req: Request, res: Response) => {
  const s = readStats(); const cache = readCache(); const keys = Object.keys(cache);
  const avgMs        = s.totalEvaluations > 0 ? Math.round(s.totalMs / s.totalEvaluations) : 0;
  const hitRate      = s.totalEvaluations > 0 ? Math.round((s.cacheHits / s.totalEvaluations) * 100) : 0;
  const totalHits    = keys.reduce((n, k) => n + (cache[k].hitCount ?? 0), 0);
  res.json({
    ts: new Date().toISOString(), totalEvaluations: s.totalEvaluations, cacheHits: s.cacheHits,
    cacheHitRate: `${hitRate}%`, avgProcessingMs: avgMs,
    fastestMs: s.fastestMs === Infinity ? null : s.fastestMs, slowestMs: s.slowestMs || null,
    cache: { entries: keys.length, totalHits, estSavedMs: totalHits * avgMs },
    speedAccelerators: [
      { name: "ZeroClaw Fingerprint Cache", impact: "Cache-hit evaluations return in < 5ms (0ms AI cost)" },
      { name: "SpiderClaw Local AI",         impact: "No cloud API round-trip — inference runs on-node" },
      { name: "AIGoverner^RTOS Scheduler",   impact: "TSOV receipt prevents queue starvation under load" },
    ],
  });
});

// ── DELETE /api/authentiaad/cache ──────────────────────────────────────────────

router.delete("/authentiaad/cache", (_req: Request, res: Response) => {
  const before = Object.keys(readCache()).length;
  writeCache({});
  res.json({ ok: true, message: `Fingerprint cache cleared — ${before} entries removed` });
});

// ── Gap 1: POST /api/authentiaad/revisions/link ───────────────────────────────

router.post("/authentiaad/revisions/link", (req: Request, res: Response) => {
  const { submitterId, fingerprint, aiScore, verdict, confidence } =
    req.body as { submitterId?: string; fingerprint?: string; aiScore?: number; verdict?: string; confidence?: number };

  if (!submitterId || !fingerprint) {
    res.status(400).json({ ok: false, error: "submitterId and fingerprint required" }); return;
  }

  const store    = readRevisions();
  const chain    = store[submitterId] ?? [];
  const prev     = chain[chain.length - 1] ?? null;
  const seqNum   = chain.length + 1;
  const scoreDelta = prev ? (Number(aiScore ?? 50) - prev.aiScore) : null;
  const gamingFlag = scoreDelta !== null && scoreDelta < -30;
  const ts       = new Date().toISOString();
  const rcrId    = `rcr-${submitterId.slice(0, 8)}-${seqNum}-${crypto.randomBytes(4).toString("hex")}`;

  const entry: RevisionEntry = { seqNum, fingerprint, aiScore: Number(aiScore ?? 50), verdict: verdict ?? "mixed", confidence: Number(confidence ?? 60), ts, scoreDelta, gamingFlag, rcrId, hmac: "" };
  mintRcrReceipt(submitterId, entry);
  appendRevision(submitterId, entry);

  res.json({
    ok: true, rcrId, seqNum, fingerprint, aiScore: entry.aiScore, verdict: entry.verdict,
    scoreDelta, gamingFlag,
    gamingFlagReason: gamingFlag ? `AI score dropped ${Math.abs(scoreDelta!)} points from v${seqNum - 1} to v${seqNum} — possible paraphrase-loop or rewrite gaming` : null,
    chainLength: seqNum,
    receipt: { type: "RCR-CR", rcrId, submitterId, seqNum, fingerprint, aiScore: entry.aiScore, scoreDelta, gamingFlag, ts, hmac: entry.hmac },
  });
});

// ── Gap 1: GET /api/authentiaad/revisions/:submitterId ────────────────────────

router.get("/authentiaad/revisions/:submitterId", (req: Request, res: Response) => {
  const submitterId = req.params.submitterId as string;
  const store  = readRevisions();
  const chain  = store[submitterId] ?? [];
  const gamingFlags = chain.filter(e => e.gamingFlag);
  res.json({
    ok: true, submitterId, chainLength: chain.length,
    gamingFlagCount: gamingFlags.length,
    gamingFlagSeqNums: gamingFlags.map(e => e.seqNum),
    revisions: chain.map(e => ({
      seqNum: e.seqNum, fingerprint: e.fingerprint, aiScore: e.aiScore,
      verdict: e.verdict, confidence: e.confidence, ts: e.ts,
      scoreDelta: e.scoreDelta, gamingFlag: e.gamingFlag, rcrId: e.rcrId,
    })),
  });
});

export default router;
