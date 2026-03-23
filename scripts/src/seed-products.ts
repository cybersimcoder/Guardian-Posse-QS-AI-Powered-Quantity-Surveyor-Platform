import Stripe from 'stripe';

async function createProducts() {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) throw new Error('STRIPE_SECRET_KEY not set');

  const stripe = new Stripe(secretKey, { apiVersion: '2024-06-20' as any });

  console.log('Checking for existing Kojie.works products...');

  const existing = await stripe.products.search({ query: "name:'Kojie.works — Nuclear Decommissioning Platform' AND active:'true'" });
  if (existing.data.length > 0) {
    console.log('Product already exists:', existing.data[0].id);
    const prices = await stripe.prices.list({ product: existing.data[0].id, active: true });
    prices.data.forEach(p => {
      const interval = (p.recurring as any)?.interval;
      console.log(`  Price: $${((p.unit_amount ?? 0) / 100).toFixed(2)} / ${interval} → ${p.id}`);
    });
    return;
  }

  const product = await stripe.products.create({
    name: 'Kojie.works — Nuclear Decommissioning Platform',
    description: 'AI-powered Quantity Surveyor platform for nuclear decommissioning. MARSSIM FSS management, 4-agent AI consensus, photo library, progress claims, legal hub, document intelligence, Monte Carlo simulation, and white label rights.',
    metadata: {
      features: 'MARSSIM surveys,4-agent AI,photo library,progress claims,legal hub,document intelligence,Monte Carlo,white label',
      support: 'Community support + 1-on-1 expert onboarding + ongoing specialist access',
    },
  });
  console.log('Created product:', product.id);

  const monthly = await stripe.prices.create({
    product: product.id,
    unit_amount: 29700,
    currency: 'usd',
    recurring: { interval: 'month' },
    metadata: { plan: 'monthly' },
  });
  console.log(`Monthly price: $297.00/month → ${monthly.id}`);

  const yearly = await stripe.prices.create({
    product: product.id,
    unit_amount: 249700,
    currency: 'usd',
    recurring: { interval: 'year' },
    metadata: { plan: 'yearly' },
  });
  console.log(`Yearly price: $2,497.00/year → ${yearly.id}`);

  console.log('\nProducts created. Webhooks will sync to DB automatically.');
  console.log('Run the API server to trigger syncBackfill.');
}

createProducts().catch(err => {
  console.error(err.message);
  process.exit(1);
});
