/**
 * GP Writing Platform Bridge — FAM-GPWB · GP-NP-112
 *
 * Inventions:
 *   GPWB-CR  GP Writing Bridge Core Receipt           (GP-#2005)
 *   CGOV-CR  Creative Content Governance Receipt      (GP-#2006)
 *   GPWS-CR  GP Writing SpiderClaw V2 Node            (GP-#2007)
 *   CPRV-CR  Content Provenance Receipt (CRTA chain)  (GP-#2008)
 *   GPWAI-CR GP Writing AI Governance Overlay         (GP-#2009)
 *
 * Platform: gpwriting.replit.app — Guardian Posse Creative Platform
 * Studios:  Comic Studio · Book Studio · Writing Studio · Library
 *
 * Bidirectional relay between gpwriting.replit.app and the GP sovereign
 * governance platform. Brings SpiderClaw V2 compliance posture, CRTA-anchored
 * content provenance receipts, and 3-agent creative content governance to the
 * GP Writing creative pipeline.
 *
 * Auth: VCG govern gate — x-api-key header against KOJIE_API_KEY.
 *       Every sync/receipt/governance call is sealed with a GPWB-CR receipt.
 *
 * Flow:
 *   GPWriting → POST /api/gpwriting/platform-sync   Platform heartbeat inbound
 *   GPWriting ← GET  /api/gpwriting/posture         Governance posture outbound
 *   GPWriting → POST /api/gpwriting/content-receipt CRTA provenance seal
 *   GPWriting → POST /api/gpwriting/content-governance  3-agent AI review
 *   Both      ← GET  /api/gpwriting/receipts        Sealed GPWB-CR log
 *   Both      ← GET  /api/gpwriting/status          Bridge health
 *   Public    ← GET  /api/gpwriting/sdk             Connection SDK instructions
 */

import { Router } from "express";
import { createHash, createHmac, randomBytes } from "crypto";
import { pool } from "@workspace/db";

const router = Router();

const GPWB_VERSION = "2.0.0";
const GPWB_BOOT = Date.now();
const GPWB_PLATFORM = "gpwriting.replit.app";
const GPWB_NODE_ID = "GPWB-NODE-" + createHash("sha256").update(GPWB_PLATFORM).digest("hex").slice(0, 8).toUpperCase();

// ── In-memory stores (ring buffer) ────────────────────────────────────────────

type PlatformSync = {
  syncId: string;
  version: string;
  health: "healthy" | "degraded" | "down";
  activeSessions: number;
  totalWorks: number;
  proSubscribers: number;
  studiosActive: string[];
  spiderclawNodeId?: string;
  gpwbReceipt: string;
  syncedAt: string;
};

type ContentReceipt = {
  receiptId: string;
  inventionRef: "CPRV-CR";
  workId: string;
  authorId: string;
  studioKind: "comic" | "book" | "writing" | "library" | "other";
  contentHash: string;
  wordCount?: number;
  crtaTag: string;
  prevRoot: string;
  newRoot: string;
  issuedAt: string;
};

type GovernanceReview = {
  reviewId: string;
  inventionRef: "CGOV-CR";
  workId: string;
  authorId: string;
  analystVerdict: string;   // OriginalityAnalyst (GPT-4o)
  analystScore: number;
  qualityVerdict: string;   // QualityGuardian (Gemini)
  qualityScore: number;
  witnessVerdict: string;   // GovernanceWitness (Claude)
  witnessScore: number;
  finalScore: number;
  finalRating: "APPROVED" | "ACCEPTABLE" | "CAUTION" | "FLAGGED";
  agentAgreement: "STRONG" | "PARTIAL" | "CONFLICT";
  governanceHash: string;
  completedAt: string;
};

const syncStore: PlatformSync[] = [];
const receiptLog: ContentReceipt[] = [];
const governanceLog: GovernanceReview[] = [];

let latestSync: PlatformSync | null = null;
// Running CRTA chain root
let chainRoot = createHmac("sha256", "gp-gpwb-genesis").update(GPWB_PLATFORM + GPWB_BOOT).digest("hex").slice(0, 32).toUpperCase();

// ── Helpers ───────────────────────────────────────────────────────────────────

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function pushRing<T>(arr: T[], item: T, max = 500): void {
  arr.push(item);
  if (arr.length > max) arr.shift();
}

function sha256(data: string): string {
  return createHash("sha256").update(data).digest("hex").toUpperCase();
}

function crtaChain(inputs: string[]): string {
  return createHmac("sha256", "gp-crta-gpwb-chain")
    .update(inputs.join("|"))
    .digest("hex").slice(0, 16).toUpperCase();
}

function governanceRating(score: number): GovernanceReview["finalRating"] {
  if (score >= 75) return "APPROVED";
  if (score >= 51) return "ACCEPTABLE";
  if (score >= 26) return "CAUTION";
  return "FLAGGED";
}

function agentAgreement(a: number, b: number, c: number): GovernanceReview["agentAgreement"] {
  const max = Math.max(a, b, c);
  const min = Math.min(a, b, c);
  if (max - min <= 15) return "STRONG";
  if (max - min <= 35) return "PARTIAL";
  return "CONFLICT";
}

/** VCG govern gate — validates KOJIE_API_KEY */
function requireVcg(req: any, res: any, next: any): void {
  const key = (req.headers["x-api-key"] as string | undefined) ||
    (req.query["key"] as string | undefined) || "";
  const expected = process.env["KOJIE_API_KEY"] ?? "";
  if (!expected || key !== expected) {
    res.status(401).json({
      error: "VCG govern gate rejected — x-api-key required",
      inventionRef: "GPWB-CR",
      hint: "Pass KOJIE_API_KEY in the x-api-key header",
    });
    return;
  }
  next();
}

// ── GET /api/gpwriting/status — public bridge health ─────────────────────────

router.get("/gpwriting/status", (_req, res) => {
  const uptime = Date.now() - GPWB_BOOT;
  res.json({
    ok: true,
    bridge: "GP Writing Platform Bridge",
    inventionRef: "GPWB-CR",
    version: GPWB_VERSION,
    platform: GPWB_PLATFORM,
    nodeId: GPWB_NODE_ID,
    uptimeMs: uptime,
    uptimeHuman: `${Math.floor(uptime / 3600000)}h ${Math.floor((uptime % 3600000) / 60000)}m`,
    chainRoot,
    receiptsSealed: receiptLog.length,
    governanceReviews: governanceLog.length,
    latestSync: latestSync ? {
      syncedAt: latestSync.syncedAt,
      health: latestSync.health,
      activeSessions: latestSync.activeSessions,
    } : null,
    spiderclaw: {
      version: "v2",
      nodeId: GPWB_NODE_ID,
      posture: "REGISTERED",
      governanceGate: "VCG",
    },
    endpoints: [
      "POST /api/gpwriting/platform-sync",
      "GET  /api/gpwriting/posture",
      "POST /api/gpwriting/content-receipt",
      "POST /api/gpwriting/content-governance",
      "GET  /api/gpwriting/receipts",
      "GET  /api/gpwriting/sdk",
    ],
  });
});

// ── POST /api/gpwriting/platform-sync — GPWriting heartbeat ──────────────────

router.post("/gpwriting/platform-sync", requireVcg, (req, res) => {
  try {
    const body = req.body as {
      version?: string;
      health?: "healthy" | "degraded" | "down";
      activeSessions?: number;
      totalWorks?: number;
      proSubscribers?: number;
      studiosActive?: string[];
      spiderclawNodeId?: string;
    };

    const syncId = newId("SYNC");
    const now = new Date().toISOString();

    const sync: PlatformSync = {
      syncId,
      version: body.version ?? "unknown",
      health: body.health ?? "healthy",
      activeSessions: Number(body.activeSessions ?? 0),
      totalWorks: Number(body.totalWorks ?? 0),
      proSubscribers: Number(body.proSubscribers ?? 0),
      studiosActive: Array.isArray(body.studiosActive) ? body.studiosActive : ["writing-studio"],
      spiderclawNodeId: body.spiderclawNodeId,
      gpwbReceipt: crtaChain([syncId, now, body.version ?? "unknown", String(body.activeSessions ?? 0)]),
      syncedAt: now,
    };

    pushRing(syncStore, sync);
    latestSync = sync;

    // Advance CRTA chain
    const prevRoot = chainRoot;
    chainRoot = sha256(`${prevRoot}|${sync.gpwbReceipt}|${now}`).slice(0, 32);

    res.json({
      ok: true,
      inventionRef: "GPWB-CR",
      syncId,
      gpwbReceipt: sync.gpwbReceipt,
      chainRoot,
      prevRoot,
      acknowledgedAt: now,
      posture: {
        spiderclaw: "REGISTERED",
        governance: "ACTIVE",
        relay: "CONNECTED",
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message, inventionRef: "GPWB-CR" });
  }
});

// ── GET /api/gpwriting/posture — governance posture for GPWriting ─────────────

router.get("/gpwriting/posture", requireVcg, (_req, res) => {
  const recentSyncs = syncStore.slice(-5);
  const lastSync = latestSync;
  const sinceLastSync = lastSync ? Date.now() - new Date(lastSync.syncedAt).getTime() : null;
  const syncFresh = sinceLastSync !== null && sinceLastSync < 300_000; // < 5 min

  // Compute posture score from recent sync data
  const healthScores = { healthy: 100, degraded: 55, down: 10 };
  const recentHealth = recentSyncs.length > 0
    ? recentSyncs.reduce((s, x) => s + healthScores[x.health], 0) / recentSyncs.length
    : 75;

  const postureScore = Math.round(
    (recentHealth * 0.4) +
    (syncFresh ? 30 : 10) +
    (receiptLog.length > 0 ? 20 : 5) +
    (governanceLog.length > 0 ? 10 : 5)
  );

  const rating = postureScore >= 85 ? "STRONG" : postureScore >= 65 ? "ADEQUATE" : "AT_RISK";

  res.json({
    ok: true,
    inventionRef: "GPWS-CR",
    nodeId: GPWB_NODE_ID,
    platform: GPWB_PLATFORM,
    posture: {
      score: postureScore,
      rating,
      syncFresh,
      lastSyncAt: lastSync?.syncedAt ?? null,
      sinceLastSyncMs: sinceLastSync,
      recentSyncsAnalyzed: recentSyncs.length,
    },
    spiderclawV2: {
      version: "v2",
      governanceGate: "VCG",
      chainRoot,
      receiptsSealed: receiptLog.length,
      governanceReviews: governanceLog.length,
      nodeStatus: "REGISTERED",
    },
    cmmc: {
      l1Practices: 12,
      l1Coverage: "BASIC",
      note: "Full CMMC L2 requires on-premise SpiderClaw installation",
    },
    frameworks: ["NIST SP 800-218", "OWASP ASVS", "Creative Platform Content Policy"],
    chainRoot,
    generatedAt: new Date().toISOString(),
  });
});

// ── POST /api/gpwriting/content-receipt — CRTA seal for a creative work ───────
// CPRV-CR: Author calls this after saving/publishing a work.
// Returns a tamper-evident CRTA receipt proving the work existed at this timestamp.

router.post("/gpwriting/content-receipt", requireVcg, (req, res) => {
  try {
    const body = req.body as {
      workId?: string;
      authorId?: string;
      contentHash?: string;          // SHA-256 of the content (client-computed)
      contentSample?: string;        // Optional first 500 chars for server-side hash validation
      studioKind?: ContentReceipt["studioKind"];
      wordCount?: number;
      title?: string;
    };

    if (!body.workId || !body.authorId) {
      return res.status(400).json({
        error: "workId and authorId are required",
        inventionRef: "CPRV-CR",
      });
    }

    const receiptId = newId("CPRV");
    const now = new Date().toISOString();

    // Accept client-provided hash or compute from sample
    const contentHash = body.contentHash ?? (body.contentSample
      ? sha256(body.contentSample)
      : sha256(`${body.workId}:${body.authorId}:${now}`));

    const prevRoot = chainRoot;

    // Advance chain
    const crtaInputs = [receiptId, body.workId, body.authorId, contentHash, now];
    const tag = crtaChain(crtaInputs);
    chainRoot = sha256(`${prevRoot}|${tag}|${contentHash}`).slice(0, 32);

    const receipt: ContentReceipt = {
      receiptId,
      inventionRef: "CPRV-CR",
      workId: body.workId,
      authorId: body.authorId,
      studioKind: body.studioKind ?? "other",
      contentHash,
      wordCount: body.wordCount,
      crtaTag: tag,
      prevRoot,
      newRoot: chainRoot,
      issuedAt: now,
    };

    pushRing(receiptLog, receipt);

    // Persist to DB if available
    pool.query(
      `INSERT INTO gpwriting_content_receipts
         (receipt_id, work_id, author_id, studio_kind, content_hash, word_count, crta_tag, prev_root, new_root, issued_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (receipt_id) DO NOTHING`,
      [receiptId, body.workId, body.authorId, receipt.studioKind, contentHash,
       body.wordCount ?? null, tag, prevRoot, chainRoot, now]
    ).catch(() => {/* in-memory fallback */});

    res.json({
      ok: true,
      inventionRef: "CPRV-CR",
      receiptId,
      crtaTag: tag,
      contentHash,
      prevRoot,
      newRoot: chainRoot,
      workId: body.workId,
      authorId: body.authorId,
      studioKind: receipt.studioKind,
      issuedAt: now,
      verificationInstructions: "Recompute SHA-256 of your content and compare to contentHash. Present receiptId + crtaTag as provenance evidence.",
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message, inventionRef: "CPRV-CR" });
  }
});

// ── POST /api/gpwriting/content-governance — 3-agent AI governance review ─────
// CGOV-CR: GP AI Governance team reviews submitted creative content.
//
// Agent 1 — OriginalityAnalyst (GPT-4o):      Voice consistency, originality, plagiarism signals
// Agent 2 — QualityGuardian  (Gemini 2.5):    Prose quality, AI-generation tells, narrative craft
// Agent 3 — GovernanceWitness (Claude Sonnet): IP/copyright, content policy, binding verdict

router.post("/gpwriting/content-governance", requireVcg, async (req, res) => {
  try {
    const body = req.body as {
      workId?: string;
      authorId?: string;
      content?: string;
      title?: string;
      genre?: string;
      studioKind?: string;
      targetAudience?: string;
    };

    if (!body.workId || !body.authorId || !body.content) {
      return res.status(400).json({
        error: "workId, authorId, and content are required",
        inventionRef: "CGOV-CR",
      });
    }

    if (body.content.length < 50) {
      return res.status(400).json({
        error: "content must be at least 50 characters for meaningful governance review",
        inventionRef: "CGOV-CR",
      });
    }

    // Dynamic import to keep startup fast
    const { runCreativeGovernance } = await import("../lib/gpwritingContentGovernance.js");

    const result = await runCreativeGovernance({
      workId: body.workId,
      authorId: body.authorId,
      content: body.content,
      title: body.title,
      genre: body.genre,
      studioKind: body.studioKind,
      targetAudience: body.targetAudience,
    });

    const reviewId = newId("CGOV");
    const now = new Date().toISOString();

    const finalScore = Math.round(
      result.analyst.score * 0.25 +
      result.quality.score * 0.25 +
      result.witness.score * 0.50
    );

    const agreement = agentAgreement(result.analyst.score, result.quality.score, result.witness.score);

    const governanceHash = sha256(
      `${finalScore}|${result.analyst.score}|${result.quality.score}|${result.witness.score}|${reviewId}`
    ).slice(0, 32);

    const review: GovernanceReview = {
      reviewId,
      inventionRef: "CGOV-CR",
      workId: body.workId,
      authorId: body.authorId,
      analystVerdict: result.analyst.verdict,
      analystScore: result.analyst.score,
      qualityVerdict: result.quality.verdict,
      qualityScore: result.quality.score,
      witnessVerdict: result.witness.verdict,
      witnessScore: result.witness.score,
      finalScore,
      finalRating: governanceRating(finalScore),
      agentAgreement: agreement,
      governanceHash,
      completedAt: now,
    };

    pushRing(governanceLog, review);

    res.json({
      ok: true,
      inventionRef: "CGOV-CR",
      reviewId,
      workId: body.workId,
      finalScore,
      finalRating: review.finalRating,
      agentAgreement: agreement,
      governanceHash,
      agents: {
        originalityAnalyst: {
          name: "OriginalityAnalyst",
          model: "gpt-4o",
          verdict: result.analyst.verdict,
          score: result.analyst.score,
          flags: result.analyst.flags,
          summary: result.analyst.summary,
          weight: "25%",
        },
        qualityGuardian: {
          name: "QualityGuardian",
          model: "gemini-2.5-flash",
          verdict: result.quality.verdict,
          score: result.quality.score,
          flags: result.quality.flags,
          summary: result.quality.summary,
          weight: "25%",
        },
        governanceWitness: {
          name: "GovernanceWitness",
          model: "claude-sonnet-4-5",
          verdict: result.witness.verdict,
          score: result.witness.score,
          flags: result.witness.flags,
          summary: result.witness.summary,
          weight: "50%",
        },
      },
      thresholds: { APPROVED: "75–100", ACCEPTABLE: "51–74", CAUTION: "26–50", FLAGGED: "0–25" },
      completedAt: now,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message, inventionRef: "CGOV-CR" });
  }
});

// ── GET /api/gpwriting/receipts — sealed GPWB-CR log ─────────────────────────

router.get("/gpwriting/receipts", requireVcg, (req, res) => {
  const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
  res.json({
    ok: true,
    inventionRef: "GPWB-CR",
    chainRoot,
    contentReceipts: receiptLog.slice(-limit).reverse(),
    governanceReviews: governanceLog.slice(-limit).reverse(),
    platformSyncs: syncStore.slice(-10).reverse(),
    totals: {
      contentReceipts: receiptLog.length,
      governanceReviews: governanceLog.length,
      platformSyncs: syncStore.length,
    },
    generatedAt: new Date().toISOString(),
  });
});

// ── GET /api/gpwriting/sdk — public SDK connection instructions ────────────────
// Returns everything GPWriting needs to implement the GP relay connection.

router.get("/gpwriting/sdk", (_req, res) => {
  res.json({
    ok: true,
    inventionRef: "GPWB-CR",
    sdkVersion: GPWB_VERSION,
    platform: GPWB_PLATFORM,
    description: "GP Writing Platform Bridge SDK — connect gpwriting.replit.app to the GP sovereign governance relay",
    auth: {
      method: "x-api-key header",
      keyName: "KOJIE_API_KEY",
      note: "Contact Guardian Posse to receive your API key",
    },
    endpoints: {
      base: "https://kojie.works",
      platformSync: {
        method: "POST",
        path: "/api/gpwriting/platform-sync",
        description: "Send platform heartbeat every 5 minutes",
        body: {
          version: "string — app version",
          health: "'healthy' | 'degraded' | 'down'",
          activeSessions: "number",
          totalWorks: "number — total creative works in system",
          proSubscribers: "number",
          studiosActive: "string[] — e.g. ['book', 'comic', 'writing']",
          spiderclawNodeId: "string? — your registered SpiderClaw node ID",
        },
      },
      contentReceipt: {
        method: "POST",
        path: "/api/gpwriting/content-receipt",
        description: "Seal a completed creative work with a CRTA provenance receipt",
        body: {
          workId: "string — unique ID for the work",
          authorId: "string — author user ID",
          contentHash: "string — SHA-256 of the work content (compute client-side)",
          studioKind: "'comic' | 'book' | 'writing' | 'library' | 'other'",
          wordCount: "number?",
          title: "string?",
        },
      },
      contentGovernance: {
        method: "POST",
        path: "/api/gpwriting/content-governance",
        description: "Run 3-agent AI governance review (OriginalityAnalyst + QualityGuardian + GovernanceWitness)",
        body: {
          workId: "string",
          authorId: "string",
          content: "string — the work content (first 4000 chars recommended for cost control)",
          title: "string?",
          genre: "string?",
          studioKind: "string?",
          targetAudience: "string?",
        },
      },
      posture: {
        method: "GET",
        path: "/api/gpwriting/posture",
        description: "Retrieve current SpiderClaw V2 governance posture for the platform",
      },
    },
    quickstart: `
// 1. Install the GP Writing relay adapter in your project:
const GP_API = "https://kojie.works";
const GP_KEY = process.env.KOJIE_API_KEY;

// 2. Send heartbeat every 5 minutes:
async function heartbeat() {
  await fetch(\`\${GP_API}/api/gpwriting/platform-sync\`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": GP_KEY },
    body: JSON.stringify({
      version: process.env.npm_package_version,
      health: "healthy",
      activeSessions: activeUserCount,
      totalWorks: await db.works.count(),
      proSubscribers: await db.subscriptions.countActive(),
      studiosActive: ["book", "comic", "writing"],
    }),
  });
}
setInterval(heartbeat, 5 * 60 * 1000);

// 3. Seal a work on save/publish:
async function sealWork(workId, authorId, content) {
  const contentHash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(content))
    .then(b => Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2,"0")).join("").toUpperCase());
  
  const receipt = await fetch(\`\${GP_API}/api/gpwriting/content-receipt\`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": GP_KEY },
    body: JSON.stringify({ workId, authorId, contentHash, studioKind: "book" }),
  }).then(r => r.json());
  
  // Store receipt.receiptId and receipt.crtaTag with the work for provenance
  return receipt;
}
    `.trim(),
    inventions: [
      { ref: "GPWB-CR", name: "GP Writing Bridge Core Receipt",       gpNum: "GP-#2005" },
      { ref: "CGOV-CR", name: "Creative Content Governance Receipt",  gpNum: "GP-#2006" },
      { ref: "GPWS-CR", name: "GP Writing SpiderClaw V2 Node",        gpNum: "GP-#2007" },
      { ref: "CPRV-CR", name: "Content Provenance Receipt",           gpNum: "GP-#2008" },
      { ref: "GPWAI-CR",name: "GP Writing AI Governance Overlay",     gpNum: "GP-#2009" },
    ],
  });
});

export default router;
