/**
 * AI Governer — Governance Layer access feed
 *
 * GET /ai-governer/governance-feed
 *
 * Aggregates live governance data for the AI Governer Governance Layer console:
 *   • Evidence Feed   — recent qs_audit_logs events (SHA-384 HMAC chain)
 *   • Platform Chain  — zc_platforms + recent zc_receipts (ZeroClaw PCM)
 *   • Training Cover  — per-vertical coverage from zc_training_coverage
 *   • Legal Chain     — recent legal_verify_runs bundle heads
 */

import { Router } from "express";
import { Pool }   from "pg";

type EvidenceRow  = { id: number; created_at: string; event_type: string; path: string | null; method: string | null; status_code: number | null; metadata: unknown };
type PlatformRow  = { id: string; name: string; slug: string; status: string; event_count: number; chain_head: string; last_seen: string | null };
type ReceiptRow   = { platform_id: string; receipt_id: string; event_type: string; payload_hash: string; chain_head: string; created_at: string };
type CoverageRow  = { vertical: string; cnt: string };
type LegalRunRow  = { run_id: string; created_at: string; bundle_root: string | null; bundle_chained_head: string | null };

async function qrows<T>(sql: string): Promise<T[]> {
  const r = await pool.query(sql);
  return r.rows as T[];
}

const router = Router();
const pool   = new Pool({ connectionString: process.env.DATABASE_URL });

// ── Event classification helper ───────────────────────────────────────────────

function classifyEvent(eventType: string): string {
  if (eventType.startsWith("compliance")) return "compliance";
  if (eventType.startsWith("legal"))      return "legal";
  if (eventType.startsWith("zeroclaw"))   return "training";
  if (eventType.startsWith("verigate"))   return "seal";
  if (eventType.startsWith("audit"))      return "chain";
  if (eventType === "nav")                return "navigation";
  return "system";
}

// ── GET /ai-governer/governance-feed ─────────────────────────────────────────

router.get("/ai-governer/governance-feed", async (_req, res) => {
  try {
    const [evidenceRows, platformRows, receiptRows, coverageRows, legalRows] =
      await Promise.all([
        // 1. Recent audit events (evidence feed)
        qrows<EvidenceRow>(
          `SELECT id, created_at, event_type, path, method, status_code, metadata
             FROM qs_audit_logs
             ORDER BY created_at DESC LIMIT 30`,
        ),

        // 2. ZeroClaw enrolled platforms
        qrows<PlatformRow>(
          `SELECT id, name, slug, status, event_count, chain_head, last_seen
             FROM zc_platforms ORDER BY enrolled_at ASC`,
        ).catch(() => [] as PlatformRow[]),

        // 3. Recent ZeroClaw receipts (all platforms)
        qrows<ReceiptRow>(
          `SELECT platform_id, receipt_id, event_type, payload_hash, chain_head, created_at
             FROM zc_receipts ORDER BY created_at DESC LIMIT 20`,
        ).catch(() => [] as ReceiptRow[]),

        // 4. Training coverage per vertical
        qrows<CoverageRow>(
          `SELECT vertical, COUNT(*) AS cnt
             FROM zc_training_coverage GROUP BY vertical ORDER BY vertical`,
        ).catch(() => [] as CoverageRow[]),

        // 5. Legal verify chain — recent run heads
        qrows<LegalRunRow>(
          `SELECT run_id, created_at, bundle_root, bundle_chained_head
             FROM legal_verify_runs
             ORDER BY created_at DESC LIMIT 5`,
        ).catch(() => [] as LegalRunRow[]),
      ]);

    const evidenceFeed = evidenceRows.map((r: EvidenceRow) => {
      const meta = (r.metadata as Record<string, unknown> | null) ?? {};
      const alg  = (meta.integrity as Record<string,string> | undefined)?.alg ?? null;
      return {
        id:        r.id,
        ts:        r.created_at,
        eventType: r.event_type,
        category:  classifyEvent(r.event_type),
        path:      r.path,
        method:    r.method,
        status:    r.status_code,
        alg,
      };
    });
    const quadradisicDecisions = evidenceRows.flatMap((r: EvidenceRow) => {
      const meta = (r.metadata as Record<string, unknown> | null) ?? {};
      const governance = meta.governance as Record<string, unknown> | undefined;
      if (governance?.actionType !== "quadradisic.execution.declaration"
        || governance.phase !== "authorization") return [];
      const context = governance.context as Record<string, unknown> | undefined;
      const decision = context?.quadradisic as Record<string, unknown> | undefined;
      const integrity = meta.integrity as Record<string, unknown> | undefined;
      return [{
        recordedAt: r.created_at,
        authorized: decision?.authorized === true,
        quorum: typeof decision?.quorum === "number" ? decision.quorum : 0,
        requiredQuorum: typeof decision?.requiredQuorum === "number" ? decision.requiredQuorum : 4,
        keyed: integrity?.keyed === true,
      }];
    });

    const platforms = platformRows.map((p: PlatformRow) => ({
      id:         p.id,
      name:       p.name,
      slug:       p.slug,
      status:     p.status,
      eventCount: p.event_count,
      chainHead:  p.chain_head,
      lastSeen:   p.last_seen,
    }));

    const receipts = receiptRows.map((r: ReceiptRow) => ({
      platformId:  r.platform_id,
      receiptId:   r.receipt_id,
      eventType:   r.event_type,
      payloadHash: r.payload_hash,
      chainHead:   r.chain_head,
      ts:          r.created_at,
    }));

    const trainingCoverage = Object.fromEntries(
      coverageRows.map((r: CoverageRow) => [r.vertical, Number(r.cnt)]),
    );

    const legalChain = {
      recentRuns: legalRows.map((r: LegalRunRow) => ({
        runId:       r.run_id,
        ts:          r.created_at,
        bundleRoot:  r.bundle_root,
        chainedHead: r.bundle_chained_head,
      })),
    };

    const activePlatforms = platforms.filter((p) => p.status === "active").length;
    const totalReceipts   = platforms.reduce((s, p) => s + (p.eventCount ?? 0), 0);

    return res.json({
      ok: true,
      evidenceFeed,
      quadradisicDecisions,
      platforms,
      receipts,
      trainingCoverage,
      legalChain,
      chainHealth: {
        platforms:       platforms.length,
        activePlatforms,
        totalReceipts,
        trainingVerticals: coverageRows.length,
      },
      ts: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[ai-governer/governance-feed]", err);
    return res.status(500).json({ ok: false, error: "governance feed unavailable" });
  }
});

export default router;
