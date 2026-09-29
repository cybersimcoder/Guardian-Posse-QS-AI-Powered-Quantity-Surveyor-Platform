/**
 * VeriGate² — Subscription checkout + API key management
 *
 * POST /verigate2/checkout        — Stripe subscription ($299/mo, Standard tier)
 * POST /verigate2/keys            — Issue API key  (authenticated account)
 * GET  /verigate2/keys            — List user keys (authenticated account)
 * DELETE /verigate2/keys/:keyId   — Revoke key     (authenticated account)
 *
 * GP-#1272–#1279 (FAM-VG2)
 */
import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import { getUncachableStripeClient } from "../stripeClient.js";
import { stripeStorage } from "../stripeStorage.js";
import { isAdminEmail } from "@workspace/admin-emails";
import { requireAuth } from "../middleware/security.js";
import crypto from "node:crypto";

const router = Router();

// ── DB bootstrap ───────────────────────────────────────────────────────────────
async function ensureKeyTable(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS vg2_api_keys (
      id                     SERIAL PRIMARY KEY,
      key_id                 TEXT NOT NULL UNIQUE,
      key_hash               TEXT NOT NULL,
      user_email             TEXT NOT NULL,
      tier                   TEXT NOT NULL DEFAULT 'evaluate',
      label                  TEXT NOT NULL DEFAULT 'API Key',
      stripe_subscription_id TEXT,
      active                 BOOLEAN NOT NULL DEFAULT true,
      records_today          INT NOT NULL DEFAULT 0,
      records_today_reset    DATE NOT NULL DEFAULT CURRENT_DATE,
      created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_used_at           TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_vg2k_email ON vg2_api_keys(user_email);
    CREATE INDEX IF NOT EXISTS idx_vg2k_keyid ON vg2_api_keys(key_id);
  `);
}

// ── Key generation ─────────────────────────────────────────────────────────────
function generateVg2Key(): { keyId: string; secret: string; keyHash: string } {
  const nonce      = crypto.randomBytes(4).toString("hex");   // 8 hex
  const secretPart = crypto.randomBytes(16).toString("hex");  // 32 hex
  const keyId      = `vg2k_${nonce}`;
  const secret     = `vg2s_${nonce}_${secretPart}`;
  const keyHash    = crypto.createHash("sha256").update(secret, "utf8").digest("hex");
  return { keyId, secret, keyHash };
}

function hashSecret(s: string): string {
  return crypto.createHash("sha256").update(s, "utf8").digest("hex");
}

// ── Tier resolution ────────────────────────────────────────────────────────────
type Tier = "evaluate" | "standard" | "enterprise";
// This must be configured to match product.metadata.product_family on the
// VeriGate² Stripe product. The checkout session's `type` metadata is not
// product metadata, so do not infer or default this value from it.
function getVg2ProductFamily(): string | null {
  return process.env.VERIGATE2_STRIPE_PRODUCT_FAMILY?.trim() || null;
}

function getVerifiedEmail(req: Request): string {
  return String((req as Request & { verifiedEmail?: string }).verifiedEmail ?? "")
    .trim()
    .toLowerCase();
}

async function resolvedTier(email: string): Promise<Tier> {
  if (isAdminEmail(email)) return "enterprise";
  const productFamily = getVg2ProductFamily();
  if (!productFamily) return "evaluate";
  try {
    const entitlement = await stripeStorage.getProductEntitlementStatus(email, productFamily);
    if (entitlement.entitled === true) return "standard";
  } catch { /* fall through */ }
  return "evaluate";
}

// ── POST /verigate2/checkout ───────────────────────────────────────────────────
router.post("/verigate2/checkout", requireAuth, async (req: Request, res: Response) => {
  const email = getVerifiedEmail(req);
  if (!email) return res.status(401).json({ error: "Authenticated account email unavailable." });
  const productFamily = getVg2ProductFamily();
  if (!productFamily) {
    return res.status(503).json({
      error: "verigate2_checkout_unavailable",
      message:
        "VeriGate² checkout is unavailable until VERIGATE2_STRIPE_PRODUCT_FAMILY is configured " +
        "to match the Stripe product metadata. No payment session was created.",
    });
  }

  try {
    const stripe = await getUncachableStripeClient();
    const domains = process.env.REPLIT_DOMAINS?.split(",")[0];
    const base = domains ? `https://${domains}` : "http://localhost:80";

    // Ensure customer exists
    let customerId = await stripeStorage.findCustomerByEmail(email);
    if (!customerId) {
      const customer = await stripe.customers.create({ email });
      customerId = customer.id;
    }
    const user = await stripeStorage.getOrCreateUser(email);
    if (!user.stripeCustomerId) {
      await stripeStorage.updateUserStripe(email, { stripeCustomerId: customerId });
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ["card"],
      line_items: [{
        price_data: {
          currency: "usd",
          product_data: {
            name: "VeriGate² Standard — Dual Gate Live Analysis",
            description:
              "Up to 50,000 records per run · hash-bound receipts (not signatures) · API key access · " +
              "admin-access JSON audit export · GP-#1272–#1279",
            metadata: { product_family: productFamily },
          },
          unit_amount: 29900,   // $299.00
          recurring: { interval: "month" },
        },
        quantity: 1,
      }],
      mode: "subscription",
      success_url: `${base}/verigate-squared?checkout=success`,
      cancel_url: `${base}/verigate-squared?checkout=cancel`,
      metadata: { type: "vg2_standard", email },
    });

    return res.json({ url: session.url });
  } catch (err: any) {
    console.error("[vg2] checkout error:", err?.message ?? err);
    return res.status(500).json({ error: "Failed to create checkout session" });
  }
});

// ── POST /verigate2/keys — issue a new API key ─────────────────────────────────
router.post("/verigate2/keys", requireAuth, async (req: Request, res: Response) => {
  const email = getVerifiedEmail(req);
  if (!email) return res.status(401).json({ error: "Authenticated account email unavailable." });
  const requestedLabel = (req.body as { label?: unknown } | undefined)?.label;
  const label = typeof requestedLabel === "string" && requestedLabel.trim()
    ? requestedLabel.trim().slice(0, 80)
    : "API Key";

  try {
    await ensureKeyTable();

    const tier = await resolvedTier(email);
    const { keyId, secret, keyHash } = generateVg2Key();

    await pool.query(
      `INSERT INTO vg2_api_keys (key_id, key_hash, user_email, tier, label)
       VALUES ($1, $2, $3, $4, $5)`,
      [keyId, keyHash, email, tier, label],
    );

    // Return secret only once — never stored in plaintext
    return res.json({
      ok: true,
      keyId,
      secret,   // ← SHOW ONCE — not retrievable again
      tier,
      label,
      createdAt: new Date().toISOString(),
      notice: "Store this secret immediately — it cannot be retrieved again.",
    });
  } catch (err: any) {
    console.error("[vg2] keys issue error:", err?.message ?? err);
    return res.status(500).json({ error: "Failed to issue key" });
  }
});

// ── GET /verigate2/keys — list user's keys ────────────────────────────────────
router.get("/verigate2/keys", requireAuth, async (req: Request, res: Response) => {
  const email = getVerifiedEmail(req);
  if (!email) return res.status(401).json({ error: "Authenticated account email unavailable." });

  try {
    await ensureKeyTable();
    const { rows } = await pool.query(
      `SELECT key_id, tier, label, active, records_today, created_at, last_used_at
       FROM vg2_api_keys WHERE user_email = $1 ORDER BY created_at DESC`,
      [email],
    );
    return res.json({ keys: rows });
  } catch (err: any) {
    console.error("[vg2] keys list error:", err?.message ?? err);
    return res.status(500).json({ error: "Failed to list keys" });
  }
});

// ── DELETE /verigate2/keys/:keyId — revoke ─────────────────────────────────────
router.delete("/verigate2/keys/:keyId", requireAuth, async (req: Request, res: Response) => {
  const email = getVerifiedEmail(req);
  const { keyId } = req.params;
  if (!email) return res.status(401).json({ error: "Authenticated account email unavailable." });
  if (!keyId) return res.status(400).json({ error: "keyId required" });

  try {
    await ensureKeyTable();
    const result = await pool.query(
      `UPDATE vg2_api_keys SET active = false
       WHERE key_id = $1 AND user_email = $2 AND active = true
       RETURNING key_id`,
      [keyId, email],
    );
    if (result.rows.length === 0)
      return res.status(404).json({ error: "Key not found or already revoked" });
    return res.json({ ok: true, keyId, revoked: true });
  } catch (err: any) {
    console.error("[vg2] keys revoke error:", err?.message ?? err);
    return res.status(500).json({ error: "Failed to revoke key" });
  }
});

// ── Key validation helper (imported by verigate-squared.ts) ───────────────────
/**
 * Validates an API key from an Authorization header.
 * Returns { tier, keyId, email } on success, null on failure.
 * Also enforces the evaluate-tier daily limit and updates last_used_at.
 */
export async function validateVg2ApiKey(
  authHeader: string | undefined,
  recordCount: number,
): Promise<{ tier: Tier; keyId: string; email: string } | null> {
  if (!authHeader?.startsWith("Bearer vg2s_")
    || !Number.isSafeInteger(recordCount) || recordCount < 1 || recordCount > 50_000) return null;
  const secret = authHeader.slice(7); // strip "Bearer "
  const keyHash = hashSecret(secret);

  try {
    await ensureKeyTable();
    const lookup = await pool.query<{
      key_id: string; user_email: string; active: boolean;
    }>(
      `SELECT key_id, user_email, active
       FROM vg2_api_keys WHERE key_hash = $1 LIMIT 1`,
      [keyHash],
    );
    const key = lookup.rows[0];
    if (!key?.active) return null;

    // Re-read the product-specific entitlement at use time so a canceled,
    // expired, or unrelated subscription cannot preserve a stale paid tier.
    // resolvedTier preserves enterprise only for an email on the server-side
    // administrator allowlist and fails paid access closed on Stripe sync errors.
    const tier = await resolvedTier(key.user_email);

    // One conditional UPDATE reserves the daily quota atomically across workers.
    // A failed evaluate-tier quota claim never charges records or updates usage.
    const { rows } = await pool.query<{
      key_id: string; user_email: string; tier: string;
    }>(
      `UPDATE vg2_api_keys
       SET tier = $2,
           last_used_at = NOW(),
           records_today = CASE WHEN records_today_reset < CURRENT_DATE
             THEN $3 ELSE records_today + $3 END,
           records_today_reset = CURRENT_DATE
       WHERE key_id = $1 AND active = TRUE
         AND ($2 <> 'evaluate'
           OR (CASE WHEN records_today_reset < CURRENT_DATE
             THEN 0 ELSE records_today END) + $3 <= 500)
       RETURNING key_id, user_email, tier`,
      [key.key_id, tier, recordCount],
    );
    const updated = rows[0];
    return updated
      ? { tier: updated.tier as Tier, keyId: updated.key_id, email: updated.user_email }
      : null;
  } catch {
    return null;
  }
}

export default router;
