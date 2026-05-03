import { Router } from 'express';
import { stripeStorage } from '../stripeStorage';
import { getUncachableStripeClient } from '../stripeClient';
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';

const router = Router();

const ADMIN_EMAILS = ['racollins@nls.solutions', 'kojie@kojie.works', 'cpweaeo@gmail.com'];

router.get('/stripe/subscription-status', async (req, res) => {
  const { email } = req.query as { email: string };
  if (!email) return res.status(400).json({ error: 'email required' });
  if (ADMIN_EMAILS.includes(email.toLowerCase())) {
    return res.json({ active: true, plan: 'admin', currentPeriodEnd: null, isAdmin: true });
  }
  const status = await stripeStorage.getSubscriptionStatus(email);
  return res.json(status);
});

router.post('/stripe/checkout', async (req, res) => {
  const { email, priceId } = req.body;
  if (!email || !priceId) return res.status(400).json({ error: 'email and priceId required' });

  const stripe = await getUncachableStripeClient();

  let customerId = await stripeStorage.findCustomerByEmail(email);
  if (!customerId) {
    const customer = await stripe.customers.create({ email });
    customerId = customer.id;
  }

  const user = await stripeStorage.getOrCreateUser(email);
  if (!user.stripeCustomerId) {
    await stripeStorage.updateUserStripe(email, { stripeCustomerId: customerId });
  }

  const domains = process.env.REPLIT_DOMAINS?.split(',')[0];
  const base = domains ? `https://${domains}/guardian-qs` : 'http://localhost:3000/guardian-qs';

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    payment_method_types: ['card'],
    line_items: [{ price: priceId, quantity: 1 }],
    mode: 'subscription',
    success_url: `${base}/?checkout=success&email=${encodeURIComponent(email)}`,
    cancel_url: `${base}/?checkout=cancel`,
    metadata: { email },
  });

  return res.json({ url: session.url });
});

const PORTAL_DIRECT_LINK = 'https://billing.stripe.com/p/login/cNi9ATcfO4hd0rU7boasg00';
const PORTAL_CONFIG_ID   = 'bpc_1RS0QhFNNJel1BIpPSWyb0cp';

router.post('/stripe/customer-portal', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'email required' });

  const stripe = await getUncachableStripeClient();
  const customerId = await stripeStorage.findCustomerByEmail(email);

  if (!customerId) {
    return res.json({ url: PORTAL_DIRECT_LINK });
  }

  const domains = process.env.REPLIT_DOMAINS?.split(',')[0];
  const base = domains ? `https://${domains}/guardian-qs` : 'http://localhost:3000/guardian-qs';

  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: base,
      configuration: PORTAL_CONFIG_ID,
    });
    return res.json({ url: session.url });
  } catch {
    return res.json({ url: PORTAL_DIRECT_LINK });
  }
});

router.get('/stripe/plans', async (_req, res) => {
  try {
    const stripe = await getUncachableStripeClient();
    const prices = await stripe.prices.list({ active: true, expand: ['data.product'], limit: 20 });
    const plans = prices.data
      .filter(pr =>
        pr.type === 'recurring' &&
        typeof pr.product !== 'string' &&
        (pr.product as any).active &&
        ((pr.product as any).name as string ?? '').toLowerCase().includes('kojie')
      )
      .map(pr => {
        const product = pr.product as any;
        return {
          product_id: product.id,
          product_name: product.name,
          description: product.description,
          price_id: pr.id,
          unit_amount: pr.unit_amount,
          currency: pr.currency,
          recurring: pr.recurring,
        };
      })
      .sort((a, b) => (a.unit_amount ?? 0) - (b.unit_amount ?? 0));
    return res.json({ plans });
  } catch (err) {
    console.error('Plans fetch error:', err);
    return res.status(500).json({ error: 'Failed to fetch plans' });
  }
});

router.get('/stripe/subscribers', async (_req, res) => {
  try {
    const subs = await stripeStorage.listActiveSubscriptions();
    return res.json({ subscribers: subs });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch subscribers' });
  }
});

export default router;
