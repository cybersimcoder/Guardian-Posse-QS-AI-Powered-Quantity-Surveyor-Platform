/**
 * Whop Paywall Routes
 * ─────────────────────────────────────────────────────────────────────────────
 * POST /api/whop/checkout        — create checkout config, return purchase_url
 * GET  /api/whop/access          — check subscription or trial status
 * POST /api/whop/activate        — verify payment, store membership
 * POST /api/whop/trial/use       — increment trial usage counter
 *
 * Auth: uses Clerk userId (getAuth) or falls back to verifiedEmail (custom JWT).
 * Both Talent Scout and Verified Legal AI share these endpoints.
 */

import { Router } from "express";
import { clerkClient } from "@clerk/express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { z } from "zod/v4";
import crypto from "node:crypto";
import { pool } from "@workspace/db";
import { whopFetch } from "../services/whopClient.js";
import { isAdminEmail } from "@workspace/admin-emails";
import { resolveClerkEmailIdentity } from "../services/clerkEmailIdentity.js";
import { optionalAuth } from "../middleware/security.js";

const router = Router();
router.use(optionalAuth);

const COMPANY_ID = process.env.WHOP_COMPANY_ID ?? "biz_zZRPw0dOeSuWYS";

const PRODUCTS = {
  "talent-scout": {
    productId: process.env.WHOP_PRODUCT_TALENT_SCOUT ?? "prod_cSTbjkYxnNAou",
    planId:    process.env.WHOP_PLAN_TALENT_SCOUT    ?? "plan_LYNghcysjSh9S",
    name:  "Kojie Talent Scout",
    price: 49,
  },
  "legal-ai": {
    productId: process.env.WHOP_PRODUCT_LEGAL_AI ?? "prod_2jDPFuj0k9mSJ",
    planId:    process.env.WHOP_PLAN_LEGAL_AI    ?? "plan_lwNz80U7lNHce",
    name:  "Verified Legal AI",
    price: 39,
  },
  "bundle": {
    productId: process.env.WHOP_PRODUCT_BUNDLE ?? "prod_MFh9bNtfZ5RMV",
    planId:    process.env.WHOP_PLAN_BUNDLE    ?? "plan_HUz0zy6a7jFTC",
    name:  "Talent Scout + Legal AI Bundle",
    price: 69,
  },
  "guardian-qs": {
    productId: process.env.WHOP_PRODUCT_GUARDIAN_QS ?? "prod_mxlcskBnf1o1S",
    planId:    process.env.WHOP_PLAN_GUARDIAN_QS    ?? "plan_gpjuNUnxjyKSF",
    name:  "Guardian Posse QS",
    price: 99,
  },
  "ai-governance": {
    productId: process.env.WHOP_PRODUCT_AI_GOVERNANCE ?? "prod_mf4Ic0zoUhGwb",
    planId:    process.env.WHOP_PLAN_AI_GOVERNANCE    ?? "plan_0FNBNpaPkLJFe",
    name:  "AI Governance Bundle",
    price: 249,
  },
  "cybersecurity": {
    productId: process.env.WHOP_PRODUCT_CYBERSECURITY ?? "prod_DJMSmIjPYR3Cf",
    planId:    process.env.WHOP_PLAN_CYBERSECURITY    ?? "plan_ArChbEgBnLxN9",
    name:  "Cybersecurity Bundle",
    price: 199,
  },
  "spiderclaw": {
    productId: process.env.WHOP_PRODUCT_CYBERSECURITY ?? "prod_DJMSmIjPYR3Cf",
    planId:    process.env.WHOP_PLAN_CYBERSECURITY    ?? "plan_ArChbEgBnLxN9",
    name:  "SpiderClaw — Local Compliance Agent",
    price: 199,
  },
} as const;

type ProductKey = keyof typeof PRODUCTS;

const FREE_TRIAL_USES = 5;

function getUserKey(req: any): string | null {
  const auth = getAuth(req as any);
  const clerkUserId = auth?.userId;
  if (typeof clerkUserId === "string" && clerkUserId) return clerkUserId;

  const sessionClaimUserId = auth?.sessionClaims?.userId;
  if (typeof sessionClaimUserId === "string" && sessionClaimUserId) return sessionClaimUserId;

  // The API auth bridge sets this only after verifying a server-signed JWT with
  // source:"clerk" and a clerkUserId. Do not infer an account key from
  // caller-supplied email/custom fields.
  const verifiedClerkUserId = req.verifiedClerkUserId as string | undefined;
  if (typeof verifiedClerkUserId === "string" && verifiedClerkUserId) return verifiedClerkUserId;

  const email = (req as any).verifiedEmail as string | undefined;
  return typeof email === "string" && email ? email : null;
}

/**
 * Resolve whether the current request belongs to a platform admin.
 * Handles both auth paths:
 *   - OTP custom JWT: verifiedIsAdmin is set by the requireAuth/optionalAuth middleware.
 *   - Clerk session: we check verified admin email addresses on the account.
 */
async function resolveIsAdmin(req: any, userKey: string | null): Promise<boolean> {
  // OTP path — middleware already decoded the token and set verifiedIsAdmin.
  if ((req as any).verifiedIsAdmin === true) return true;

  // Also check verifiedEmail directly (OTP users whose key is their email).
  const verifiedEmail = (req as any).verifiedEmail as string | undefined;
  if (verifiedEmail && isAdminEmail(verifiedEmail)) return true;

  // Clerk path — userKey is the Clerk userId (starts with "user_").
  if (userKey && userKey.startsWith("user_")) {
    try {
      const user = await clerkClient.users.getUser(userKey);
      return resolveClerkEmailIdentity(user).isAdmin;
    } catch {
      return false;
    }
  }

  return false;
}

function hasAccessToProduct(membershipProductKey: ProductKey, requestedKey: ProductKey): boolean {
  if (membershipProductKey === requestedKey) return true;
  if (membershipProductKey === "bundle" && (requestedKey === "talent-scout" || requestedKey === "legal-ai")) return true;
  if ((membershipProductKey === "cybersecurity" || membershipProductKey === "ai-governance") && requestedKey === "spiderclaw") return true;
  if (membershipProductKey === "spiderclaw" && (requestedKey === "cybersecurity" || requestedKey === "ai-governance")) return true;
  return false;
}

// ── GET /api/whop/access ────────────────────────────────────────────────────
router.get("/access", async (req, res) => {
  try {
    const userKey = getUserKey(req);
    if (!userKey) return res.status(401).json({ error: "auth_required" });

    const rawKey = (req.query.productKey ?? "") as string;
    if (!rawKey || !(rawKey in PRODUCTS)) {
      return res.status(400).json({ error: "invalid_product_key" });
    }
    const productKey = rawKey as ProductKey;

    // ── Admin bypass ────────────────────────────────────────────────────────
    // Platform admins and everyone on the ADMIN_EMAILS list get full,
    // unlimited access without touching the Whop trial/membership tables.
    const adminUser = await resolveIsAdmin(req, userKey);
    if (adminUser) {
      return res.json({
        hasAccess: true,
        isSubscribed: true,
        trialUsesRemaining: null,
        plans: [],
      });
    }

    const db = await pool.connect();
    try {
      const memResult = await db.query<{ product_key: string }>(
        `SELECT product_key FROM whop_memberships WHERE user_key = $1 AND active = TRUE`,
        [userKey]
      );

      const activeProducts = new Set(memResult.rows.map((r: { product_key: string }) => r.product_key));
      const isSubscribed = [...activeProducts].some(pk =>
        hasAccessToProduct(pk as ProductKey, productKey)
      );

      let trialUsesRemaining = FREE_TRIAL_USES;
      if (!isSubscribed) {
        const trialResult = await db.query<{ usage_count: number }>(
          `SELECT usage_count FROM whop_trial_usage WHERE user_key = $1 AND product_key = $2`,
          [userKey, productKey]
        );
        const used = trialResult.rows[0]?.usage_count ?? 0;
        trialUsesRemaining = Math.max(0, FREE_TRIAL_USES - used);
      }

      const BUNDLE_KEYS = new Set(["bundle", "ai-governance", "cybersecurity"]);
      const plans = Object.entries(PRODUCTS).map(([key, p]) => ({
        productKey: key,
        planId: p.planId,
        name: p.name,
        price: p.price,
        isBundle: BUNDLE_KEYS.has(key),
        purchaseUrl: `https://whop.com/checkout/${p.planId}`,
      }));

      return res.json({
        hasAccess: isSubscribed || trialUsesRemaining > 0,
        isSubscribed,
        trialUsesRemaining: isSubscribed ? null : trialUsesRemaining,
        plans,
      });
    } finally {
      db.release();
    }
  } catch (err) {
    console.error("[whop] /access error:", err);
    return res.status(500).json({ error: "server_error" });
  }
});

// ── POST /api/whop/checkout ─────────────────────────────────────────────────
const CheckoutSchema = z.object({
  planId:      z.string(),
  productKey:  z.enum(["talent-scout", "legal-ai", "bundle", "guardian-qs", "ai-governance", "cybersecurity", "spiderclaw"]),
  redirectUrl: z.string().url().optional(),
});

router.post("/checkout", async (req, res) => {
  try {
    const userKey = getUserKey(req);
    if (!userKey) return res.status(401).json({ error: "auth_required" });

    const parsed = CheckoutSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "invalid_body" });
    const { planId, productKey, redirectUrl } = parsed.data;

    const origin = (req.headers.origin as string | undefined) ??
      (process.env.NODE_ENV === "production"
        ? "https://guardianposse.com"
        : `https://${process.env.REPLIT_DEV_DOMAIN}`);

    const redirectMap: Record<ProductKey, string> = {
      "talent-scout":  `${origin}/talent-scout/app?whop_activated=1&productKey=${productKey}`,
      "legal-ai":      `${origin}/verified-legal-ai/?whop_activated=1&productKey=${productKey}`,
      "bundle":        `${origin}/talent-scout/app?whop_activated=1&productKey=${productKey}`,
      "guardian-qs":   `${origin}/guardian-qs/?whop_activated=1&productKey=${productKey}`,
      "ai-governance": `${origin}/guardianposse-grid/?whop_activated=1&productKey=${productKey}`,
      "cybersecurity": `${origin}/guardianposse-grid/?whop_activated=1&productKey=${productKey}`,
      "spiderclaw":    `${origin}/guardianposse-grid/get-spiderclaw?whop_activated=1&productKey=${productKey}`,
    };
    const defaultRedirect = redirectMap[productKey];

    const redirectTarget = redirectUrl ?? defaultRedirect;

    const config = await whopFetch<{ id: string; purchase_url: string }>(
      "/api/v1/checkout_configurations",
      "POST",
      {
        plan_id: planId,
        company_id: COMPANY_ID,
        redirect_url: redirectTarget,
        metadata: { user_key: userKey, product_key: productKey },
      }
    );

    return res.json({
      purchaseUrl: config.purchase_url,
      checkoutConfigId: config.id,
    });
  } catch (err) {
    console.error("[whop] /checkout error:", err);
    return res.status(500).json({ error: "server_error", detail: String(err) });
  }
});

// ── POST /api/whop/activate ─────────────────────────────────────────────────
const ActivateSchema = z.object({
  checkoutConfigId: z.string(),
  productKey:       z.enum(["talent-scout", "legal-ai", "bundle", "guardian-qs", "ai-governance", "cybersecurity", "spiderclaw"]),
});

router.post("/activate", async (req, res) => {
  try {
    const userKey = getUserKey(req);
    if (!userKey) return res.status(401).json({ error: "auth_required" });

    const parsed = ActivateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "invalid_body" });
    const { checkoutConfigId, productKey } = parsed.data;

    const product = PRODUCTS[productKey];

    // Checkout IDs are caller-provided references only. Resolve the Whop record
    // first and require the metadata written by our authenticated /checkout
    // route to bind it to this exact account and product.
    const checkout = await whopFetch<{
      id?: unknown;
      company_id?: unknown;
      metadata?: unknown;
      plan?: { id?: unknown } | null;
    }>(
      `/api/v1/checkout_configurations/${encodeURIComponent(checkoutConfigId)}`,
      "GET"
    );

    if (
      !checkout ||
      checkout.id !== checkoutConfigId ||
      checkout.company_id !== COMPANY_ID ||
      !checkout.metadata ||
      typeof checkout.metadata !== "object" ||
      Array.isArray(checkout.metadata)
    ) {
      return res.status(403).json({ error: "invalid_checkout" });
    }

    const metadata = checkout.metadata as Record<string, unknown>;
    // Older checkouts used camelCase. Accept that complete, unambiguous
    // server-created binding too; casing alone must not strand a paid buyer.
    const hasSnakeBinding = metadata.user_key !== undefined || metadata.product_key !== undefined;
    const hasCamelBinding = metadata.userKey !== undefined || metadata.productKey !== undefined;
    const ownerKey = hasSnakeBinding ? metadata.user_key : metadata.userKey;
    const checkoutProduct = hasSnakeBinding ? metadata.product_key : metadata.productKey;
    if (
      hasSnakeBinding === hasCamelBinding ||
      ownerKey !== userKey ||
      checkoutProduct !== productKey
    ) {
      return res.status(403).json({ error: "checkout_not_owned" });
    }

    if (checkout.plan?.id !== product.planId) {
      return res.status(403).json({ error: "checkout_plan_mismatch" });
    }

    const paymentsResp = await whopFetch<{
      data?: Array<{
        status?: unknown;
        checkout_configuration_id?: unknown;
        plan?: { id?: unknown } | null;
        product?: { id?: unknown } | null;
        auto_refunded?: unknown;
        refunded_at?: unknown;
        refunded_amount?: unknown;
      }>;
    }>(
      `/api/v1/payments?company_id=${encodeURIComponent(COMPANY_ID)}&checkout_configuration_ids[]=${encodeURIComponent(checkoutConfigId)}&first=100`,
      "GET"
    );

    if (!Array.isArray(paymentsResp?.data)) {
      return res.status(502).json({ error: "invalid_payment_response" });
    }

    const checkoutPayments = paymentsResp.data.filter(
      payment => payment?.checkout_configuration_id === checkoutConfigId
    );
    const paidPayments = checkoutPayments.filter(payment => payment.status === "paid");
    if (!paidPayments.length) {
      return res.status(402).json({ error: "payment_not_found", detail: "No completed payment for this checkout" });
    }

    // Checkout configurations are reusable. Every paid payment returned for
    // this checkout must still match the configured plan/product and be
    // unrefunded; never select a convenient record from an ambiguous response.
    const hasInvalidPaidPayment = paidPayments.some(payment =>
      payment.plan?.id !== product.planId ||
      payment.product?.id !== product.productId ||
      payment.auto_refunded !== false ||
      payment.refunded_at !== null ||
      (payment.refunded_amount !== null && payment.refunded_amount !== 0)
    );
    if (hasInvalidPaidPayment) {
      return res.status(403).json({ error: "paid_plan_mismatch" });
    }

    const db = await pool.connect();
    try {
      await db.query(
        `INSERT INTO whop_memberships
           (user_key, product_key, whop_checkout_config_id, whop_plan_id, active)
         VALUES ($1, $2, $3, $4, TRUE)
         ON CONFLICT (user_key, product_key)
         WHERE active = TRUE
         DO UPDATE SET
           whop_checkout_config_id = EXCLUDED.whop_checkout_config_id,
           updated_at = NOW()`,
        [userKey, productKey, checkoutConfigId, product.planId]
      );
    } finally {
      db.release();
    }

    return res.json({ success: true, productKey });
  } catch (err) {
    console.error("[whop] /activate error:", err);
    return res.status(500).json({ error: "server_error", detail: String(err) });
  }
});

// ── POST /api/whop/trial/use ────────────────────────────────────────────────
const TrialUseSchema = z.object({
  productKey: z.enum(["talent-scout", "legal-ai", "guardian-qs", "spiderclaw"]),
});

router.post("/trial/use", async (req, res) => {
  try {
    const userKey = getUserKey(req);
    if (!userKey) return res.status(401).json({ error: "auth_required" });

    const parsed = TrialUseSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "invalid_body" });
    const { productKey } = parsed.data;

    // Admin bypass — never burn a trial slot for platform admins.
    const adminUser = await resolveIsAdmin(req, userKey);
    if (adminUser) {
      return res.json({ hasAccess: true, isSubscribed: true, trialUsesRemaining: null });
    }

    const db = await pool.connect();
    try {
      const memResult = await db.query<{ product_key: string }>(
        `SELECT product_key FROM whop_memberships WHERE user_key = $1 AND active = TRUE`,
        [userKey]
      );
      const activeProducts = new Set(memResult.rows.map((r: { product_key: string }) => r.product_key));
      const isSubscribed = [...activeProducts].some(pk =>
        hasAccessToProduct(pk as ProductKey, productKey)
      );
      if (isSubscribed) {
        return res.json({ isSubscribed: true, trialUsesRemaining: null });
      }

      const result = await db.query<{ usage_count: number }>(
        `INSERT INTO whop_trial_usage (user_key, product_key, usage_count)
         VALUES ($1, $2, 1)
         ON CONFLICT (user_key, product_key)
         DO UPDATE SET usage_count = whop_trial_usage.usage_count + 1, updated_at = NOW()
         RETURNING usage_count`,
        [userKey, productKey]
      );

      const used = result.rows[0]?.usage_count ?? 1;
      const trialUsesRemaining = Math.max(0, FREE_TRIAL_USES - used);

      return res.json({
        isSubscribed: false,
        trialUsesRemaining,
        hasAccess: trialUsesRemaining > 0,
      });
    } finally {
      db.release();
    }
  } catch (err) {
    console.error("[whop] /trial/use error:", err);
    return res.status(500).json({ error: "server_error" });
  }
});

// ── POST /api/whop/webhook ──────────────────────────────────────────────────
// Handles Whop lifecycle events. Verifies HMAC signature, then marks
// memberships inactive and revokes outstanding installer tokens.
router.post("/webhook", async (req, res) => {
  try {
    const rawBody = JSON.stringify(req.body);
    const webhookSecret = process.env.WHOP_WEBHOOK_SECRET;

    // Verify signature when secret is configured
    if (webhookSecret) {
      const sig = req.headers["x-whop-signature"] as string | undefined;
      if (!sig) return res.status(401).json({ error: "missing_signature" });
      const expected = "sha256=" + crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
      if (sig !== expected) return res.status(401).json({ error: "invalid_signature" });
    }

    const { action, data } = req.body as {
      action: string;
      data: { object: { id: string; user_id?: string; plan_id?: string; product_id?: string } };
    };

    const lapseActions = new Set([
      "membership.went_invalid",
      "membership.deleted",
      "membership.cancelled",
      "membership.expired",
    ]);

    if (lapseActions.has(action)) {
      const membership = data?.object;
      const whopUserId = membership?.user_id;
      if (!whopUserId) return res.json({ ok: true, action, handled: false, reason: "no_user_id" });

      const db = await pool.connect();
      try {
        // Deactivate membership by Whop membership id
        const deactivateResult = await db.query(
          `UPDATE whop_memberships SET active = FALSE, updated_at = NOW()
           WHERE whop_membership_id = $1 OR (whop_user_id = $1)
           RETURNING user_key`,
          [membership.id]
        );

        // Revoke all outstanding installer tokens for affected user_keys
        const affectedKeys = deactivateResult.rows.map((r: { user_key: string }) => r.user_key);
        let revokedTokens = 0;
        for (const userKey of affectedKeys) {
          const r = await db.query(
            `UPDATE spiderclaw_installer_tokens
             SET revoked = TRUE, revoke_reason = 'subscription_lapsed'
             WHERE user_key = $1 AND revoked = FALSE
             RETURNING id`,
            [userKey]
          );
          revokedTokens += r.rowCount ?? 0;
        }

        console.log(`[whop-webhook] ${action} — deactivated=${deactivateResult.rowCount} memberships, revoked=${revokedTokens} tokens`);
        return res.json({ ok: true, action, deactivated: deactivateResult.rowCount, revokedTokens });
      } finally {
        db.release();
      }
    }

    // Reactivate on renewal
    if (action === "membership.activated" || action === "membership.renewed") {
      const membership = data?.object;
      if (!membership?.id) return res.json({ ok: true, action, handled: false });

      const db = await pool.connect();
      try {
        await db.query(
          `UPDATE whop_memberships SET active = TRUE, updated_at = NOW()
           WHERE whop_membership_id = $1`,
          [membership.id]
        );
        return res.json({ ok: true, action, reactivated: true });
      } finally {
        db.release();
      }
    }

    return res.json({ ok: true, action, handled: false });
  } catch (err) {
    console.error("[whop-webhook] error:", err);
    return res.status(500).json({ error: "server_error" });
  }
});

export default router;
