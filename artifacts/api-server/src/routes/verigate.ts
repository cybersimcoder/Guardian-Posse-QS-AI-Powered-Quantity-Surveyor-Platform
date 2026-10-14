/**
 * verigate-core routes.
 *
 *   POST /api/verigate/deep-check    — run the deferred multi-agent consensus on
 *                                      an uplinked receipt (+ optional payload).
 *   GET  /api/verigate/runs          — list recent deep-check results.
 *   GET  /api/verigate/runs/:id      — fetch one deep-check result by receiptId.
 *
 *   POST /api/verigate/receipts      — ingest an edge attestation receipt into the
 *                                      durable ledger and relay it to Guardian Posse.
 *   GET  /api/verigate/receipts      — list recent receipts from the ledger.
 *   GET  /api/verigate/relay-status  — evidence-relay health (push counters, mode).
 *
 * The edge tier (lib/verigate-edge) is the hot path. Deep-check runs off the hot
 * path on flagged/sampled traffic (in-memory ring buffer — a prototype). Receipt
 * ingest is the durable side: every receipt is persisted to `verigate_receipts`
 * and a best-effort push carries it to gpcybersecurity.com. That push is a no-op
 * (status "local-only") until a live GP relay session is configured.
 */
import { Router, type IRouter } from "express";
import {
  UplinkMessageSchema,
  AttestationReceiptSchema,
  digestReceipt,
  type DeepCheckResult,
} from "@workspace/verigate-contract";
import { db, pool } from "@workspace/db";
import { verigateReceiptsTable } from "@workspace/db/schema";
import { desc, eq } from "drizzle-orm";
import { deepCheck } from "../services/verigateCore.js";
import { submitEvidence, relayState, isRelayTransportConnected } from "../lib/guardianPosseRelay.js";
import { hashSecret, keyIdFromSecret } from "../lib/verigateKeyProvisioner.js";
import { classifyEvidenceAck } from "../lib/verigateAckClassification.js";
import { buildVerigateOperationalEvidence, type OperationalReceiptRow } from "../services/verigateOperationalEvidence.js";
import { GetVerigateOperationalEvidenceResponse } from "@workspace/api-zod";
import {
  requireAuth,
  requireAdmin,
  requirePlatformAuth,
  requirePlatformAdmin,
  verifyToken,
  verifyPlatformToken,
} from "../middleware/security.js";
import type { NextFunction, Request, Response } from "express";

const router: IRouter = Router();

const MAX_RUNS = 200;

/**
 * Global receipt history is admin-only, but this app has two verified admin
 * session formats: legacy JWTs and Platform Login JWTs. Select the matching
 * existing auth + role middleware; never infer identity from caller headers.
 */
function requireVerigateHistoryAdmin(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers["authorization"] as string | undefined;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }

  const token = authHeader.slice(7);
  if (verifyToken(token)) {
    requireAuth(req, res, () => requireAdmin(req, res, next));
    return;
  }
  if (verifyPlatformToken(token)) {
    requirePlatformAuth(req, res, () => requirePlatformAdmin(req, res, next));
    return;
  }

  res.status(401).json({ error: "Session expired. Please sign in again." });
}

// ── Device key authentication ─────────────────────────────────────────────────
// Optional: if the request carries "Authorization: Bearer vgs_...", validate
// against verigate_device_keys and return the device identity. Returns null for
// anonymous (no-token) requests; throws for invalid/revoked tokens.

interface DeviceKeyInfo {
  keyId: string;
  sourceNode: string;
  label: string;
}

async function authenticateDeviceKey(
  authHeader: string | undefined,
): Promise<DeviceKeyInfo | null> {
  if (!authHeader?.startsWith("Bearer vgs_")) return null;

  const secret = authHeader.slice(7); // strip "Bearer "
  const keyId  = keyIdFromSecret(secret);
  if (!keyId) return null;

  const h = hashSecret(secret);
  let rows: { key_id: string; source_node: string; label: string }[];
  try {
    const result = await pool.query(
      `SELECT key_id, source_node, label
       FROM verigate_device_keys
       WHERE key_id = $1 AND key_hash = $2 AND revoked_at IS NULL
       LIMIT 1`,
      [keyId, h],
    );
    rows = result.rows;
  } catch {
    // DB unavailable — return null; the bearer path rejects it with 401.
    return null;
  }

  if (!rows[0]) return null;

  // Update last_seen_at + receipt_count asynchronously (never block the hot path).
  pool
    .query(
      `UPDATE verigate_device_keys
       SET last_seen_at = NOW(), receipt_count = receipt_count + 1
       WHERE key_id = $1`,
      [keyId],
    )
    .catch(() => {});

  return {
    keyId:      rows[0].key_id      as string,
    sourceNode: rows[0].source_node as string,
    label:      rows[0].label       as string,
  };
}
const runs: DeepCheckResult[] = [];

function record(result: DeepCheckResult) {
  runs.unshift(result);
  if (runs.length > MAX_RUNS) runs.length = MAX_RUNS;
}

// ── Ingest rate limiter ──────────────────────────────────────────────────────
// POST /verigate/receipts is public for the browser demo. Anonymous receipts are
// stored locally but NEVER handed to GP: a non-keyed digest is not source identity.
// Rate limits bound local DB volume; keyed requests are also rate limited.
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_PER_IP = 120;
// Header-independent ceiling on the WHOLE endpoint. The per-IP cap below keys on
// x-forwarded-for, which a direct client can forge to rotate identities; this
// global window is the backstop that bounds worst-case outbound relay volume
// regardless of header spoofing.
const RATE_MAX_GLOBAL = 600;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
let globalWindow = { count: 0, resetAt: 0 };

function rateLimited(ip: string): boolean {
  const now = Date.now();

  // Global backstop — cannot be evaded by forging request headers.
  if (now > globalWindow.resetAt) {
    globalWindow = { count: 0, resetAt: now + RATE_WINDOW_MS };
  }
  globalWindow.count += 1;
  if (globalWindow.count > RATE_MAX_GLOBAL) return true;

  // Per-IP cap — best-effort fairness when XFF is trustworthy.
  if (rateBuckets.size > 5_000) {
    for (const [k, v] of rateBuckets) if (now > v.resetAt) rateBuckets.delete(k);
  }
  const b = rateBuckets.get(ip);
  if (!b || now > b.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  b.count += 1;
  return b.count > RATE_MAX_PER_IP;
}

// ── Freshness / replay window ────────────────────────────────────────────────
// The digest check (below) proves a receipt is internally consistent, but a
// digest is replayable forever — an attacker, or a buggy client, can resubmit an
// old receipt indefinitely. A freshness window bounds that: receipts whose
// issuedAt is older than MAX_RECEIPT_AGE_MS, or implausibly far in the future
// (clock skew beyond MAX_CLOCK_SKEW_MS), are rejected before we persist or relay.
//
// Honesty boundary: this is staleness bounding + clock sanity, NOT cryptographic
// anti-replay. WITHIN the window a receipt can still be re-sent; the ledger's
// receiptId primary key (onConflictDoNothing) makes that idempotent rather than
// duplicative. A dedicated nonce ledger is future work. issuedAt is the issuer's
// own clock, so this assumes issuer and server clocks roughly agree.
const MAX_RECEIPT_AGE_MS = 10 * 60_000; // 10 min into the past
const MAX_CLOCK_SKEW_MS = 2 * 60_000; // 2 min into the future

function receiptFreshness(
  issuedAt: string,
): { ok: true } | { ok: false; code: number; error: string } {
  const t = Date.parse(issuedAt);
  if (Number.isNaN(t)) {
    return { ok: false, code: 400, error: "invalid issuedAt timestamp" };
  }
  const skew = t - Date.now();
  if (skew > MAX_CLOCK_SKEW_MS) {
    return { ok: false, code: 422, error: "receipt issuedAt is in the future" };
  }
  if (-skew > MAX_RECEIPT_AGE_MS) {
    return {
      ok: false,
      code: 422,
      error: "stale receipt (issuedAt outside freshness window)",
    };
  }
  return { ok: true };
}

router.post("/verigate/deep-check", (req, res) => {
  const parsed = UplinkMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid uplink message", issues: parsed.error.issues });
  }
  const result = deepCheck(parsed.data);
  record(result);
  res.json(result);
});

router.get("/verigate/runs", requireVerigateHistoryAdmin, (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, MAX_RUNS);
  res.json({ runs: runs.slice(0, limit), total: runs.length });
});

router.get("/verigate/runs/:id", requireVerigateHistoryAdmin, (req, res) => {
  const found = runs.find((r) => r.receiptId === req.params.id);
  if (!found) return res.status(404).json({ error: "not found" });
  res.json(found);
});

// ── Durable receipt ledger + Guardian Posse evidence relay ───────────────────
// Accepts a single AttestationReceipt (raw, or wrapped as { receipt }). Persists
// it first, then attempts GP delivery only when a valid device key is present.
router.post("/verigate/receipts", async (req, res) => {
  const ip =
    ((req.headers["x-forwarded-for"] as string) ?? "").split(",")[0].trim() ||
    req.socket?.remoteAddress ||
    "unknown";

  // Authenticate device key if the request carries "Authorization: Bearer vgs_...".
  // Anonymous (no-token) requests continue as before. Invalid/revoked tokens are
  // rejected with 401 rather than falling back to anonymous.
  let deviceKey: DeviceKeyInfo | null = null;
  const authHeader = req.headers["authorization"] as string | undefined;
  if (authHeader && !authHeader.startsWith("Bearer vgs_")) {
    return res.status(401).json({ error: "invalid verigate key" });
  }
  if (authHeader) {
    deviceKey = await authenticateDeviceKey(authHeader);
    if (deviceKey === null) {
      return res.status(401).json({ error: "invalid or revoked verigate key" });
    }
  }

  // Rate limit: anonymous → per-IP bucket; keyed → per-keyId bucket.
  // Both paths share the same global cap (RATE_MAX_GLOBAL). Using keyId instead
  // of IP for authenticated requests avoids cross-device interference while
  // still bounding per-key volume.
  if (rateLimited(deviceKey ? deviceKey.keyId : ip)) {
    return res.status(429).json({ error: "rate limited" });
  }

  const parsed = AttestationReceiptSchema.safeParse(req.body?.receipt ?? req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid attestation receipt", issues: parsed.error.issues });
  }
  const r = parsed.data;

  // Verify the receipt is internally consistent before we persist or relay it.
  // The digest is a NON-KEYED SHA-256 over the canonicalized body — this catches
  // corruption / accidental tampering, NOT forgery (anyone can recompute it).
  // Forgery resistance comes from GP re-deriving the verdict from the payload.
  const { digest, ...body } = r;
  if (digestReceipt(body) !== digest) {
    return res.status(400).json({ error: "receipt digest mismatch" });
  }

  // Reject stale / clock-implausible receipts before they reach the relay/ledger.
  const fresh = receiptFreshness(r.issuedAt);
  if (!fresh.ok) {
    return res.status(fresh.code).json({ error: fresh.error });
  }

  try {
    const inserted = await db
      .insert(verigateReceiptsTable)
      .values({
        receiptId:       r.receiptId,
        contractVersion: r.contractVersion,
        inputHash:       r.inputHash,
        codebookVersion: r.codebookVersion,
        verdict:         r.verdict,
        confidence:      r.confidence,
        checksRun:       r.checksRun,
        latencyMicros:   r.latencyMicros,
        digest:          r.digest,
        issuedAt:        r.issuedAt,
        relayStatus:     deviceKey ? "pending" : "local-only",
      })
      .onConflictDoNothing({ target: verigateReceiptsTable.receiptId })
      .returning({ receiptId: verigateReceiptsTable.receiptId });

    if (!inserted.length) {
      const [existing] = await db.select({
        digest: verigateReceiptsTable.digest,
        relayStatus: verigateReceiptsTable.relayStatus,
      }).from(verigateReceiptsTable).where(eq(verigateReceiptsTable.receiptId, r.receiptId)).limit(1);
      if (!existing || existing.digest !== r.digest)
        return res.status(409).json({ error: "receipt ID already used for different content" });
      return res.json({
        ok: true, receiptId: r.receiptId, deduplicated: true,
        relay: deviceKey
          ? { relayed: existing.relayStatus === "relayed", status: existing.relayStatus }
          : { relayed: false, status: "local-only" },
      });
    }

    const relay = deviceKey
      ? await submitEvidence({
          receiptId: r.receiptId,
          contractVersion: r.contractVersion,
          inputHash: r.inputHash,
          codebookVersion: r.codebookVersion,
          verdict: r.verdict,
          confidence: r.confidence,
          checksRun: r.checksRun,
          latencyMicros: r.latencyMicros,
          issuedAt: r.issuedAt,
          digest: r.digest,
        })
      : { relayed: false, status: "local-only" as const };
    if (deviceKey) {
      await db.update(verigateReceiptsTable).set({
        relayStatus: relay.status,
        relayedAt: relay.relayed ? new Date() : null,
        gpAck: ("ack" in relay ? relay.ack as object : null),
      }).where(eq(verigateReceiptsTable.receiptId, r.receiptId));
    }

    res.json({
      ok: true,
      receiptId: r.receiptId,
      relay: { relayed: relay.relayed, status: relay.status },
      ...(deviceKey
        ? { authenticated: true, sourceNode: deviceKey.sourceNode, label: deviceKey.label }
        : {}),
    });
  } catch (err: any) {
    console.error("[VeriGate] receipt ingest error:", err?.message ?? err);
    res.status(500).json({ error: "internal error" });
  }
});

// Legacy rows have no owner binding. Until owner scoping is added, restrict the
// global ledger to admins rather than exposing every caller's receipts publicly.
router.get("/verigate/operational-evidence", (_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Authorization");
  next();
}, requireVerigateHistoryAdmin, async (req, res) => {
  try {
    const result = await pool.query<OperationalReceiptRow>({
      text: `SELECT receipt_id AS "receiptId", contract_version AS "contractVersion",
        input_hash AS "inputHash", codebook_version AS "codebookVersion", verdict,
        confidence, checks_run AS "checksRun", latency_micros AS "latencyMicros",
        digest, issued_at AS "issuedAt", created_at AS "createdAt",
        relay_status AS "relayStatus", gp_ack AS "gpAck"
        FROM verigate_receipts ORDER BY created_at DESC, id DESC LIMIT 25`,
      query_timeout: 4000,
    });
    const evidence = buildVerigateOperationalEvidence(result.rows, isRelayTransportConnected());
    res.json(GetVerigateOperationalEvidenceResponse.parse(evidence));
  } catch {
    req.log?.warn?.("VeriGate operational receipt source unavailable");
    res.status(503).json({ error: "verigate_receipt_source_unavailable" });
  }
});

router.get("/verigate/receipts", requireVerigateHistoryAdmin, async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, MAX_RUNS);
    const rows = await db
      .select()
      .from(verigateReceiptsTable)
      .orderBy(desc(verigateReceiptsTable.createdAt))
      .limit(limit);
    const receipts = rows.map((row) => ({
      ...row,
      ...classifyEvidenceAck(row.relayStatus, row.gpAck, row.receiptId, row.digest),
    }));
    res.json({ receipts, count: receipts.length });
  } catch (err: any) {
    console.error("[VeriGate] receipt list error:", err?.message ?? err);
    res.status(500).json({ error: "internal error" });
  }
});

router.get("/verigate/relay-status", async (_req, res) => {
  const configured = !!(relayState.relayId && (relayState.jwtSecret || relayState.relayApiKey));
  const connected = isRelayTransportConnected();
  try {
    const result = await pool.query<{
      receipt_bound_acknowledgements: string;
      legacy_unbound_relayed: string;
      pending_deliveries: string;
      failed_deliveries: string;
    }>(`
      SELECT
        COUNT(*) FILTER (
          WHERE relay_status = 'relayed'
            AND jsonb_typeof(gp_ack) = 'object'
            AND gp_ack->>'status' IN ('accepted', 'already_accepted')
            AND length(trim(COALESCE(gp_ack->>'ack_id', ''))) BETWEEN 1 AND 256
            AND gp_ack->>'receipt_id' = receipt_id
            AND gp_ack->>'digest' = digest
        )::text AS receipt_bound_acknowledgements,
        COUNT(*) FILTER (
          WHERE relay_status = 'relayed'
            AND NOT COALESCE((
              jsonb_typeof(gp_ack) = 'object'
              AND gp_ack->>'status' IN ('accepted', 'already_accepted')
              AND length(trim(COALESCE(gp_ack->>'ack_id', ''))) BETWEEN 1 AND 256
              AND gp_ack->>'receipt_id' = receipt_id
              AND gp_ack->>'digest' = digest
            ), FALSE)
        )::text AS legacy_unbound_relayed,
        COUNT(*) FILTER (WHERE relay_status = 'pending')::text AS pending_deliveries,
        COUNT(*) FILTER (WHERE relay_status = 'failed')::text AS failed_deliveries
      FROM verigate_receipts
    `);
    const counts = result.rows[0];
    res.json({
      platform:             "gpcybersecurity.com",
      endpoint:             "proposed: /local-agent/api/relay/evidence",
      registered:           relayState.registered,
      credentialsAvailable: configured,
      online:               connected,
      mode:                 connected
        ? "transport check-in confirmed (evidence acceptance separate)"
        : configured
          ? "credentials configured (GP check-in not confirmed)"
          : "local-only (no GP session configured)",
      lastSuccessfulCheckin: relayState.lastCheckin?.toISOString() ?? null,
      lastCheckinAttempt:    relayState.lastCheckinAttempt?.toISOString() ?? null,
      evidencePushed:        relayState.evidencePushed,
      evidenceFailed:        relayState.evidenceFailed,
      lastEvidenceAt:        relayState.lastEvidenceAt?.toISOString() ?? null,
      lastEvidenceDigest:    relayState.lastEvidenceDigest ?? null,
      receiptBoundAcknowledgements: Number(counts.receipt_bound_acknowledgements),
      legacyUnboundRelayed:          Number(counts.legacy_unbound_relayed),
      pendingDeliveries:             Number(counts.pending_deliveries),
      failedDeliveries:              Number(counts.failed_deliveries),
      custodyChainEstablished:       false,
      evidenceCountNote:             "A receipt-bound acknowledgement is not independent proof of payload validity or GP-side custody.",
    });
  } catch (err: any) {
    console.error("[VeriGate] relay status query error:", err?.message ?? err);
    res.status(503).json({ error: "durable relay receipt counts unavailable" });
  }
});

export default router;
