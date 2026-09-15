import { getUncachableStripeClient } from "../src/stripeClient.js";

const PRODUCT_FAMILY = "nuclear_calculator_suite";
const PRODUCT_NAME = "Kojie Nuclear Calculator Suite";
const PRODUCT_DESCRIPTION =
  "Kojie Tools nuclear calculator suite for nuclear decommissioning, MARSSIM, radiation protection, and project controls.";

const PRICE_DEFINITIONS = [
  { plan: "monthly", amount: 4_900, interval: "month" as const },
  { plan: "yearly", amount: 49_900, interval: "year" as const },
];

/**
 * Create the fixed Nuclear Calculator Suite catalog in Stripe.
 *
 * This guard is intentional: seeding creates billable catalog objects and
 * must never be accidentally pointed at a live Stripe connection.
 */
async function seedNuclearSuite(): Promise<void> {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) throw new Error("STRIPE_SECRET_KEY is not set");
  const isTestMode = secretKey.startsWith("sk_test_");
  if (!isTestMode && process.env.ALLOW_LIVE_STRIPE_SEED !== "1") {
    throw new Error(
      "Refusing live Stripe catalog mutation. Set ALLOW_LIVE_STRIPE_SEED=1 for an explicit, idempotent live product/price seed.",
    );
  }

  const stripe = await getUncachableStripeClient();
  const products = await stripe.products.search({
    query: `metadata['product_family']:'${PRODUCT_FAMILY}'`,
    limit: 100,
  });
  let product = products.data.find((candidate) => candidate.active);
  if (!product) {
    const inactive = products.data[0];
    if (inactive) {
      product = await stripe.products.update(inactive.id, { active: true });
    } else {
      product = await stripe.products.create({
        name: PRODUCT_NAME,
        description: PRODUCT_DESCRIPTION,
        metadata: {
          product_family: PRODUCT_FAMILY,
          catalog: "kojie-tools",
        },
      });
    }
  }

  console.log(`Nuclear Calculator Suite ${isTestMode ? "test" : "live"} product: ${product.id}`);
  const prices = await stripe.prices.list({ product: product.id, active: true, limit: 100 });

  for (const definition of PRICE_DEFINITIONS) {
    const existing = prices.data.find((price) =>
      price.active &&
      price.type === "recurring" &&
      price.currency === "usd" &&
      price.unit_amount === definition.amount &&
      price.recurring?.interval === definition.interval &&
      price.recurring?.interval_count === 1,
    );

    if (existing) {
      console.log(`${definition.plan}: ${existing.id} (already present)`);
      if (existing.metadata?.plan !== definition.plan || existing.metadata?.product_family !== PRODUCT_FAMILY) {
        await stripe.prices.update(existing.id, {
          metadata: { ...existing.metadata, plan: definition.plan, product_family: PRODUCT_FAMILY },
        });
      }
      continue;
    }

    const created = await stripe.prices.create({
      product: product.id,
      unit_amount: definition.amount,
      currency: "usd",
      recurring: { interval: definition.interval, interval_count: 1 },
      metadata: { plan: definition.plan, product_family: PRODUCT_FAMILY },
    });
    console.log(`${definition.plan}: ${created.id} (created)`);
  }
}

seedNuclearSuite().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
