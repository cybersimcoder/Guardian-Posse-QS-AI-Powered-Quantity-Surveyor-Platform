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
import { desc } from "drizzle-orm";
import { deepCheck } from "../services/verigateCore.js";
import { submitEvidence, relayState } from "../lib/guardianPosseRelay.js";
import { hashSecret, keyIdFromSecret } from "../lib/verigateKeyProvisioner.js";

const router: IRouter = Router();

const MAX_RUNS = 200;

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
    // DB unavailable — fail-open (treat as anonymous)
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
// POST /verigate/receipts is public (the browser edge demo posts here with no
// secret it could hold). When the relay is live, each accepted receipt triggers
// an authenticated outbound push to Guardian Posse — so an unthrottled public
// endpoint is an egress-amplification vector. A fixed-window per-IP cap bounds
// it. (GP additionally authenticates THIS relay via X-Relay-ID/Key and re-derives
// every verdict from the payload, so a relayed receipt cannot poison GP's truth;
// the cap is about volume, not trust.)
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

router.get("/verigate/runs", (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, MAX_RUNS);
  res.json({ runs: runs.slice(0, limit), total: runs.length });
});

router.get("/verigate/runs/:id", (req, res) => {
  const found = runs.find((r) => r.receiptId === req.params.id);
  if (!found) return res.status(404).json({ error: "not found" });
  res.json(found);
});

// ── Durable receipt ledger + Guardian Posse evidence relay ───────────────────
// Accepts a single AttestationReceipt (raw, or wrapped as { receipt }). Persists
// it, then relays EVERY receipt to GP (no-op until the relay is registered).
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
  if (authHeader?.startsWith("Bearer vgs_")) {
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
    const relay = await submitEvidence({
      receiptId:       r.receiptId,
      contractVersion: r.contractVersion,
      inputHash:       r.inputHash,
      codebookVersion: r.codebookVersion,
      verdict:         r.verdict,
      confidence:      r.confidence,
      checksRun:       r.checksRun,
      latencyMicros:   r.latencyMicros,
      issuedAt:        r.issuedAt,
      digest:          r.digest,
    });

    await db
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
        relayStatus:     relay.status,
        relayedAt:       relay.relayed ? new Date() : null,
        gpAck:           (relay.ack as object | undefined) ?? null,
      })
      .onConflictDoNothing({ target: verigateReceiptsTable.receiptId });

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

router.get("/verigate/receipts", async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, MAX_RUNS);
    const rows = await db
      .select()
      .from(verigateReceiptsTable)
      .orderBy(desc(verigateReceiptsTable.createdAt))
      .limit(limit);
    res.json({ receipts: rows, count: rows.length });
  } catch (err: any) {
    console.error("[VeriGate] receipt list error:", err?.message ?? err);
    res.status(500).json({ error: "internal error" });
  }
});

router.get("/verigate/relay-status", (_req, res) => {
  // "live" must mean we actually hold a usable session (id AND a credential
  // usable for authenticated result/checkin calls) — the same condition
  // register()/submitResult() gate on (jwtSecret from static config or api_key
  // from dynamic registration) — so the reported mode can never claim live
  // while the evidence path is in fact dormant.
  const live = !!(relayState.relayId && (relayState.jwtSecret || relayState.relayApiKey));
  res.json({
    platform:           "gpcybersecurity.com",
    endpoint:           "proposed: /local-agent/api/relay/evidence",
    registered:         live,
    online:             relayState.online,
    mode:               live
      ? "live"
      : "local-only (no-op until GP ingest endpoint is configured & confirmed)",
    evidencePushed:     relayState.evidencePushed,
    evidenceFailed:     relayState.evidenceFailed,
    lastEvidenceAt:     relayState.lastEvidenceAt?.toISOString() ?? null,
    lastEvidenceDigest: relayState.lastEvidenceDigest ?? null,
  });
});

export default router;
