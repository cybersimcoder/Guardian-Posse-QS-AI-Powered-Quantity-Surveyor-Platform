import { Router, type Request, type Response } from "express";
import type Stripe from "stripe";
import { getUncachableStripeClient } from "../stripeClient.js";
import { stripeStorage } from "../stripeStorage.js";
import { requireAuth } from "../middleware/security.js";

export const NUCLEAR_SUITE_PRODUCT_FAMILY = "nuclear_calculator_suite";
const NUCLEAR_SUITE_PATH = "/kojie-tools/nuclear-suite";

type ExpandedProduct = Stripe.Product & { metadata?: Record<string, string> };

/**
 * The browser may choose a displayed price, but it may not choose an
 * arbitrary Stripe price. Always re-read and validate the price server-side
 * before creating a subscription session.
 */
export function isApprovedNuclearSuitePrice(price: Stripe.Price): boolean {
  const product = price.product;
  return Boolean(
    price.active &&
    price.type === "recurring" &&
    price.recurring?.interval &&
    typeof product !== "string" &&
    product &&
    "active" in product &&
    product.active &&
    (product as ExpandedProduct).metadata?.product_family === NUCLEAR_SUITE_PRODUCT_FAMILY,
  );
}

function currentUserEmail(req: Request): string {
  // requireAuth is deliberately the only identity boundary for this router.
  // Never read email from query parameters, body, or caller-controlled headers.
  return String((req as Request & { verifiedEmail?: string }).verifiedEmail ?? "")
    .trim()
    .toLowerCase();
}

function appReturnUrl(): string {
  const production = process.env.NODE_ENV === "production" || process.env.REPLIT_DEPLOYMENT === "1";
  const configured = production
    ? process.env.KOJIE_TOOLS_PRODUCTION_URL
    : process.env.KOJIE_TOOLS_PREVIEW_URL;
  if (configured) {
    return new URL(NUCLEAR_SUITE_PATH, configured).toString().replace(/\/$/, "");
  }

  // Replit production serves the frontend and API at the same origin. In
  // preview, the frontend's API client uses /api-server/api while production
  // uses /api; the return URL itself remains the Kojie Tools frontend route.
  if (production) {
    throw new Error("KOJIE_TOOLS_PRODUCTION_URL is required for production Stripe return URLs");
  }
  const host = process.env.REPLIT_DEV_DOMAIN ?? process.env.REPLIT_DOMAINS?.split(",")[0] ?? "localhost:3000";
  const origin = /^https?:\/\//.test(host) ? host : `${host === "localhost:3000" ? "http" : "https"}://${host}`;
  return `${origin.replace(/\/$/, "")}${NUCLEAR_SUITE_PATH}`;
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
  if (!customerId) {
    const customer = await stripe.customers.create({ email });
    customerId = customer.id;
  }

  if (!user || user.stripeCustomerId !== customerId) {
    if (!user) await stripeStorage.getOrCreateUser(email);
    await stripeStorage.updateUserStripe(email, { stripeCustomerId: customerId });
  }
  return customerId;
}

const router = Router();

router.get(["/stripe/nuclear-suite/plans", "/stripe/nuclear/plans"], requireAuth, async (_req: Request, res: Response) => {
  try {
    const stripe = await getUncachableStripeClient();
    const prices = await stripe.prices.list({
      active: true,
      expand: ["data.product"],
      limit: 100,
    });
    const plans = prices.data
      .filter(isApprovedNuclearSuitePrice)
      .map(planFromPrice)
      .sort((a, b) => (a.unit_amount ?? 0) - (b.unit_amount ?? 0));
    return res.json({ plans });
  } catch (error) {
    console.error("[Stripe] nuclear-suite plans error:", error);
    return res.status(500).json({ error: "Failed to fetch Nuclear Calculator Suite plans" });
  }
});

async function entitlement(req: Request, res: Response) {
  try {
    const status = await stripeStorage.getProductEntitlementStatus(
      currentUserEmail(req),
      NUCLEAR_SUITE_PRODUCT_FAMILY,
    );
    return res.json({
      ...status,
      status: status.active ? (status.plan === "year" ? "active" : "active") : "inactive",
      plan: status.plan === "year" ? "annual" : status.plan,
    });
  } catch (error) {
    console.error("[Stripe] nuclear-suite entitlement error:", error);
    return res.status(500).json({ error: "Failed to fetch Nuclear Calculator Suite entitlement" });
  }
}

router.get(["/stripe/nuclear-suite/entitlement", "/stripe/nuclear/status"], requireAuth, entitlement);
// Keep a concise status spelling for clients while retaining entitlement as
// the canonical resource name.
router.get("/stripe/nuclear-suite/status", requireAuth, entitlement);

router.post(["/stripe/nuclear-suite/checkout", "/stripe/nuclear/checkout"], requireAuth, async (req: Request, res: Response) => {
  const email = currentUserEmail(req);
  const priceId = typeof req.body?.priceId === "string" ? req.body.priceId.trim() : "";
  const requestedPlan =
    req.body?.plan === "annual" || req.body?.plan === "yearly"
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
      const matching = prices.data
        .filter(isApprovedNuclearSuitePrice)
        .filter((candidate) => candidate.recurring?.interval === requestedPlan)
        .sort((a, b) => (a.unit_amount ?? 0) - (b.unit_amount ?? 0));
      price = matching[0];
      if (!price) return res.status(400).json({ error: "price_not_approved_for_nuclear_suite" });
    }
    if (!isApprovedNuclearSuitePrice(price)) {
      return res.status(400).json({ error: "price_not_approved_for_nuclear_suite" });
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
      metadata: { product_family: NUCLEAR_SUITE_PRODUCT_FAMILY },
    });
    return res.json({ url: session.url });
  } catch (error: any) {
    console.error("[Stripe] nuclear-suite checkout error:", error?.message ?? error);
    return res.status(500).json({ error: "Failed to create Nuclear Calculator Suite checkout session" });
  }
});

router.post(["/stripe/nuclear-suite/customer-portal", "/stripe/nuclear/portal"], requireAuth, async (req: Request, res: Response) => {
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
    console.error("[Stripe] nuclear-suite customer portal error:", error?.message ?? error);
    return res.status(500).json({ error: "Failed to create customer portal session" });
  }
});

export default router;