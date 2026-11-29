import { Router, type Request, type Response } from "express";
import type Stripe from "stripe";
import { getUncachableStripeClient } from "../stripeClient.js";
import { stripeStorage } from "../stripeStorage.js";
import { requireAuth } from "../middleware/security.js";
import { fileURLToPath } from "node:url";
import { assertReleaseContent as verifyReleaseContent } from "../lib/releaseContentGate.js";

export const GP_RTOS_PRODUCT_FAMILY = "gp_rtos_sovereign_compliance";
const GP_RTOS_PATH = "/guardianposse-grid/gp-rtos";
const DEVELOPER_PACKAGE = fileURLToPath(new URL(
  "../../../../releases/sovereign-components/gp-rtos-posix-proof-runtime-1.0.0-linux.tar.gz",
  import.meta.url,
));
const EDGE_PACKAGE = fileURLToPath(new URL(
  "../../../../releases/sovereign-components/gp-rtos-pcm-premium-1.0.0-linux.tar.gz",
  import.meta.url,
));

type ExpandedProduct = Stripe.Product & { metadata?: Record<string, string> };

export function isApprovedGpRtosPrice(price: Stripe.Price): boolean {
  const product = price.product;
  return Boolean(
    price.active &&
    price.type === "recurring" &&
    price.recurring?.interval &&
    typeof product !== "string" &&
    product &&
    "active" in product &&
    product.active &&
    (product as ExpandedProduct).metadata?.product_family === GP_RTOS_PRODUCT_FAMILY,
  );
}

function currentUserEmail(req: Request): string {
  return String((req as Request & { verifiedEmail?: string }).verifiedEmail ?? "")
    .trim()
    .toLowerCase();
}

function appReturnUrl(): string {
  const production = process.env.NODE_ENV === "production" || process.env.REPLIT_DEPLOYMENT === "1";
  const configured = production
    ? process.env.GP_RTOS_PRODUCTION_URL
    : process.env.GP_RTOS_PREVIEW_URL;
  if (configured) return new URL(GP_RTOS_PATH, configured).toString().replace(/\/$/, "");
  if (production) throw new Error("GP_RTOS_PRODUCTION_URL is required for production Stripe return URLs");
  const host = process.env.REPLIT_DEV_DOMAIN ?? process.env.REPLIT_DOMAINS?.split(",")[0] ?? "localhost:3000";
  const origin = /^https?:\/\//.test(host) ? host : `${host === "localhost:3000" ? "http" : "https"}://${host}`;
  return `${origin.replace(/\/$/, "")}${GP_RTOS_PATH}`;
}

function planFromPrice(price: Stripe.Price) {
  const product = price.product as ExpandedProduct;
  return {
    product_id: product.id,
    product_name: product.name,
    description: product.description,
    price_id: price.id,
    unit_amount: price.unit_amount,
    currency: price.currency,
    recurring: price.recurring,
  };
}

async function findOrCreateCustomer(email: string, stripe: Stripe): Promise<string> {
  const user = await stripeStorage.getUser(email);
  let customerId = user?.stripeCustomerId ?? await stripeStorage.findCustomerByEmail(email);
  if (!customerId) customerId = (await stripe.customers.create({ email })).id;
  if (!user || user.stripeCustomerId !== customerId) {
    if (!user) await stripeStorage.getOrCreateUser(email);
    await stripeStorage.updateUserStripe(email, { stripeCustomerId: customerId });
  }
  return customerId;
}

const router = Router();

router.get("/stripe/gp-rtos/plans", requireAuth, async (_req: Request, res: Response) => {
  try {
    const stripe = await getUncachableStripeClient();
    const prices = await stripe.prices.list({ active: true, expand: ["data.product"], limit: 100 });
    const plans = prices.data
      .filter(isApprovedGpRtosPrice)
      .map(planFromPrice)
      .sort((a, b) => (a.unit_amount ?? 0) - (b.unit_amount ?? 0));
    return res.json({ plans });
  } catch (error) {
    console.error("[Stripe] GP_RTOS plans error:", error);
    return res.status(500).json({ error: "Failed to fetch GP_RTOS plans" });
  }
});

async function entitlement(req: Request, res: Response) {
  try {
    const status = await stripeStorage.getProductEntitlementStatus(
      currentUserEmail(req),
      GP_RTOS_PRODUCT_FAMILY,
    );
    return res.json({
      ...status,
      status: status.active ? "active" : "inactive",
      plan: status.plan === "year" ? "annual" : status.plan === "month" ? "monthly" : status.plan,
    });
  } catch (error) {
    console.error("[Stripe] GP_RTOS entitlement error:", error);
    return res.status(500).json({ error: "Failed to fetch GP_RTOS entitlement" });
  }
}

router.get(["/stripe/gp-rtos/entitlement", "/stripe/gp-rtos/status"], requireAuth, entitlement);

router.get("/gp-rtos/releases/developer", (_req: Request, res: Response) => {
  try { verifyReleaseContent(DEVELOPER_PACKAGE); }
  catch { return res.status(503).json({ error: "release_content_review_required" }); }
  return res.download(DEVELOPER_PACKAGE, "gp-rtos-posix-proof-runtime-1.0.0-linux.tar.gz");
});

router.get("/gp-rtos/releases/edge", requireAuth, async (req: Request, res: Response) => {
  try {
    const status = await stripeStorage.getProductEntitlementStatus(
      currentUserEmail(req),
      GP_RTOS_PRODUCT_FAMILY,
    );
    if (!status.active) {
      return res.status(403).json({ error: "gp_rtos_edge_entitlement_required" });
    }
    try { verifyReleaseContent(EDGE_PACKAGE); }
    catch { return res.status(503).json({ error: "release_content_review_required" }); }
    return res.download(EDGE_PACKAGE, "gp-rtos-pcm-premium-1.0.0-linux.tar.gz");
  } catch (error) {
    console.error("[GP_RTOS] release entitlement error:", error);
    return res.status(500).json({ error: "Failed to verify GP_RTOS release entitlement" });
  }
});

router.post("/stripe/gp-rtos/checkout", requireAuth, async (req: Request, res: Response) => {
  const email = currentUserEmail(req);
  const priceId = typeof req.body?.priceId === "string" ? req.body.priceId.trim() : "";
  const requestedPlan = req.body?.plan === "annual"
    ? "year"
    : req.body?.plan === "monthly"
      ? "month"
      : req.body?.plan;
  if (!priceId && requestedPlan !== "month" && requestedPlan !== "year") {
    return res.status(400).json({ error: "priceId or plan is required" });
  }

  try {
    const stripe = await getUncachableStripeClient();
    let price: Stripe.Price;
    if (priceId) {
      price = await stripe.prices.retrieve(priceId, { expand: ["product"] });
    } else {
      const prices = await stripe.prices.list({ active: true, expand: ["data.product"], limit: 100 });
      price = prices.data
        .filter(isApprovedGpRtosPrice)
        .filter((candidate) => candidate.recurring?.interval === requestedPlan)
        .sort((a, b) => (a.unit_amount ?? 0) - (b.unit_amount ?? 0))[0];
      if (!price) return res.status(400).json({ error: "price_not_approved_for_gp_rtos" });
    }
    if (!isApprovedGpRtosPrice(price)) {
      return res.status(400).json({ error: "price_not_approved_for_gp_rtos" });
    }
    if (requestedPlan && price.recurring?.interval !== requestedPlan) {
      return res.status(400).json({ error: "price_plan_mismatch" });
    }

    const customerId = await findOrCreateCustomer(email, stripe);
    const base = appReturnUrl();
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ["card"],
      line_items: [{ price: price.id, quantity: 1 }],
      mode: "subscription",
      success_url: `${base}?checkout=success`,
      cancel_url: `${base}?checkout=cancel`,
      metadata: { product_family: GP_RTOS_PRODUCT_FAMILY },
    });
    return res.json({ url: session.url });
  } catch (error: any) {
    console.error("[Stripe] GP_RTOS checkout error:", error?.message ?? error);
    return res.status(500).json({ error: "Failed to create GP_RTOS checkout session" });
  }
});

router.post("/stripe/gp-rtos/portal", requireAuth, async (req: Request, res: Response) => {
  try {
    const email = currentUserEmail(req);
    const stripe = await getUncachableStripeClient();
    const user = await stripeStorage.getUser(email);
    const customerId = user?.stripeCustomerId ?? await stripeStorage.findCustomerByEmail(email);
    if (!customerId) return res.status(404).json({ error: "stripe_customer_not_found" });
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: appReturnUrl(),
    });
    return res.json({ url: session.url });
  } catch (error: any) {
    console.error("[Stripe] GP_RTOS portal error:", error?.message ?? error);
    return res.status(500).json({ error: "Failed to create GP_RTOS customer portal session" });
  }
});

export default router;