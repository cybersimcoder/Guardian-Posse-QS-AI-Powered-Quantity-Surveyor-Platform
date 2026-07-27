/**
 * VeriGate² — Subscription checkout + API key management
 *
 * POST /verigate2/checkout        — Stripe subscription ($299/mo, Standard tier)
 * POST /verigate2/keys            — Issue API key  (Clerk auth, email in body)
 * GET  /verigate2/keys            — List user keys (email in query)
 * DELETE /verigate2/keys/:keyId   — Revoke key     (email in query)
 *
 * GP-#1272–#1279 (FAM-VG2)
 */
import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import { getUncachableStripeClient } from "../stripeClient.js";
import { stripeStorage } from "../stripeStorage.js";
import { isAdminEmail } from "@workspace/admin-emails";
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

async function resolvedTier(email: string): Promise<Tier> {
  if (isAdminEmail(email)) return "enterprise";
  try {
    const status = await stripeStorage.getSubscriptionStatus(email);
    if (status?.active) return "standard";
  } catch { /* fall through */ }
  return "evaluate";
}

// ── POST /verigate2/checkout ───────────────────────────────────────────────────
router.post("/verigate2/checkout", async (req: Request, res: Response) => {
  const { email } = req.body as { email?: string };
  if (!email) return res.status(400).json({ error: "email required" });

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
              "Unlimited records per run · Full cryptographic receipts · API key access · " +
              "JSON audit package export · SLA 99.9% · GP-#1272–#1279",
          },
          unit_amount: 29900,   // $299.00
          recurring: { interval: "month" },
        },
        quantity: 1,
      }],
      mode: "subscription",
      success_url: `${base}/verigate-squared?checkout=success&email=${encodeURIComponent(email)}`,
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
router.post("/verigate2/keys", async (req: Request, res: Response) => {
  const { email, label = "API Key" } = req.body as { email?: string; label?: string };
  if (!email) return res.status(400).json({ error: "email required" });

  try {
    await ensureKeyTable();

    const tier = await resolvedTier(email);
    const { keyId, secret, keyHash } = generateVg2Key();

    await pool.query(
      `INSERT INTO vg2_api_keys (key_id, key_hash, user_email, tier, label)
       VALUES ($1, $2, $3, $4, $5)`,
      [keyId, keyHash, email.toLowerCase(), tier, label.slice(0, 80)],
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
router.get("/verigate2/keys", async (req: Request, res: Response) => {
  const email = String(req.query.email ?? "").toLowerCase();
  if (!email) return res.status(400).json({ error: "email required" });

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
router.delete("/verigate2/keys/:keyId", async (req: Request, res: Response) => {
  const email = String(req.query.email ?? "").toLowerCase();
  const { keyId } = req.params;
  if (!email || !keyId) return res.status(400).json({ error: "email and keyId required" });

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
  if (!authHeader?.startsWith("Bearer vg2s_")) return null;
  const secret = authHeader.slice(7); // strip "Bearer "
  const keyHash = hashSecret(secret);

  try {
    await ensureKeyTable();

    // Reset daily counter if date rolled over
    await pool.query(
      `UPDATE vg2_api_keys SET records_today = 0, records_today_reset = CURRENT_DATE
       WHERE records_today_reset < CURRENT_DATE`,
    );

    const { rows } = await pool.query<{
      key_id: string; tier: string; user_email: string;
      active: boolean; records_today: number;
    }>(
      `SELECT key_id, tier, user_email, active, records_today
       FROM vg2_api_keys WHERE key_hash = $1 LIMIT 1`,
      [keyHash],
    );

    const key = rows[0];
    if (!key || !key.active) return null;

    // Evaluate tier: enforce 500 records/day
    if (key.tier === "evaluate") {
      const after = key.records_today + recordCount;
      if (after > 500) return null; // caller will respond with 429
    }

    // Update last_used_at + records counter
    await pool.query(
      `UPDATE vg2_api_keys
       SET last_used_at = NOW(), records_today = records_today + $2
       WHERE key_id = $1`,
      [key.key_id, recordCount],
    );

    return { tier: key.tier as Tier, keyId: key.key_id, email: key.user_email };
  } catch {
    return null;
  }
}

export default router;
