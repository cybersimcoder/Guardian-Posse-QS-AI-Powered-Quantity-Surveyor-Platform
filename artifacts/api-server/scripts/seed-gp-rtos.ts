import { getUncachableStripeClient } from "../src/stripeClient.js";

const PRODUCT_FAMILY = "gp_rtos_sovereign_compliance";
const PRODUCT_NAME = "GP_RTOS Edge";
const PRODUCT_DESCRIPTION =
  "Production entitlement for one governed GP_RTOS edge node, including release access, PCM policy enforcement, signed command lifecycle, and evidence verification.";

const PRICE_DEFINITIONS = [
  { plan: "monthly", amount: 99_000, interval: "month" as const },
  { plan: "yearly", amount: 990_000, interval: "year" as const },
];

async function seedGpRtos(): Promise<void> {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) throw new Error("STRIPE_SECRET_KEY is not set");
  const isTestMode = secretKey.startsWith("sk_test_");
  if (!isTestMode && process.env.ALLOW_LIVE_STRIPE_SEED !== "1") {
    throw new Error(
      "Refusing live Stripe catalog mutation. Set ALLOW_LIVE_STRIPE_SEED=1 for an explicit, idempotent live seed.",
    );
  }

  const stripe = await getUncachableStripeClient();
  const products = await stripe.products.search({
    query: `metadata['product_family']:'${PRODUCT_FAMILY}'`,
    limit: 100,
  });
  let product = products.data.find((candidate) => candidate.active);
  if (!product) {
    product = products.data[0]
      ? await stripe.products.update(products.data[0].id, { active: true })
      : await stripe.products.create({
          name: PRODUCT_NAME,
          description: PRODUCT_DESCRIPTION,
          metadata: { product_family: PRODUCT_FAMILY, catalog: "guardianposse-grid", sku: "gp-rtos-edge" },
        });
  }

  console.log(`GP_RTOS Edge ${isTestMode ? "test" : "live"} product: ${product.id}`);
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

seedGpRtos().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});