import { Router } from 'express';
import { stripeStorage } from '../stripeStorage';
import { getUncachableStripeClient } from '../stripeClient';
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';

import { isAdminEmail } from '@workspace/admin-emails';

const router = Router();

router.get('/stripe/subscription-status', async (req, res) => {
  const { email } = req.query as { email: string };
  if (!email) return res.status(400).json({ error: 'email required' });
  if (isAdminEmail(email)) {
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

// ── Donation one-time checkout ────────────────────────────────────────────────
router.post('/stripe/donate', async (req, res) => {
  const { amount, email, name, returnBase } = req.body as {
    amount: number; email?: string; name?: string; returnBase?: string;
  };
  if (!amount || typeof amount !== 'number' || amount < 100) {
    return res.status(400).json({ error: 'amount must be a positive integer (cents), minimum 100' });
  }
  try {
    const stripe   = await getUncachableStripeClient();
    const domains  = process.env.REPLIT_DOMAINS?.split(',')[0];
    const base     = returnBase ?? (domains ? `https://${domains}` : 'http://localhost:80');

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: {
            name: 'Support Guardian Posse™ — PCM^RTOS Development Fund',
            description:
              'Help fund the next generation of RTOS-speed AI governance, VeriGate evidence chains, and verified telemetry. ' +
              'Guardian Posse is built for national security and public safety. Every dollar accelerates deployment.',
          },
          unit_amount: amount,
        },
        quantity: 1,
      }],
      mode: 'payment',
      ...(email ? { customer_email: email } : {}),
      success_url: `${base}/?donation=success`,
      cancel_url:  `${base}/?donation=cancel`,
      metadata: {
        type:   'donation',
        name:   name ?? 'Anonymous',
        amount: String(amount),
      },
    });

    return res.json({ url: session.url });
  } catch (err: any) {
    console.error('[Stripe] donate error:', err?.message ?? err);
    return res.status(500).json({ error: 'Failed to create donation session' });
  }
});

// ── White-Label Partner checkout (one-time deposit) ──────────────────────────
const WHITELABEL_TIERS: Record<string, { name: string; amount: number; description: string }> = {
  pilot: {
    name: "Guardian Posse™ White-Label Pilot Partner — 6-Month License Deposit",
    amount: 1500000,
    description: "Pilot Partnership deposit: up to 3 nuclear / defense facility deployments, 6-month SpiderClaw + AIGoverner™ RTOS white-label license, VeriGate audit trail included. Signed Partner Agreement delivered within 2 business days.",
  },
  professional: {
    name: "Guardian Posse™ White-Label Professional Partner — 12-Month License Deposit",
    amount: 2500000,
    description: "Professional Partnership deposit: up to 15 facility deployments, 12-month license, priority support, OTComply SDK Bridge, PCM^RTOS governance chain. Signed Partner Agreement delivered within 2 business days.",
  },
};

router.post('/stripe/whitelabel-checkout', async (req, res) => {
  const { email, tier } = req.body as { email: string; tier: string };
  if (!email || !tier) return res.status(400).json({ error: 'email and tier required' });

  const tierConfig = WHITELABEL_TIERS[tier];
  if (!tierConfig) return res.status(400).json({ error: 'invalid tier — must be "pilot" or "professional"' });

  try {
    const stripe = await getUncachableStripeClient();
    const domains = process.env.REPLIT_DOMAINS?.split(',')[0];
    const base = domains ? `https://${domains}/guardian-qs` : 'http://localhost:80/guardian-qs';

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: {
            name: tierConfig.name,
            description: tierConfig.description,
          },
          unit_amount: tierConfig.amount,
        },
        quantity: 1,
      }],
      mode: 'payment',
      customer_email: email,
      success_url: `${base}/whitelabel-program?checkout=success&email=${encodeURIComponent(email)}&tier=${tier}`,
      cancel_url:  `${base}/whitelabel-program?checkout=cancel`,
      metadata: { type: 'whitelabel_partner', email, tier },
    });

    return res.json({ url: session.url });
  } catch (err: any) {
    console.error('[Stripe] whitelabel-checkout error:', err?.message ?? err);
    return res.status(500).json({ error: 'Failed to create checkout session' });
  }
});

// One-shot repair for a half-built stripe schema in production.
// Symptom: `relation "stripe.accounts" does not exist` after runMigrations
// reports success. Cause: stripe-replit-sync's reset path was interrupted, or
// _migrations table was populated without all migrations actually running.
//
// This drops the whole stripe schema (CASCADE) so the next process restart
// rebuilds it from scratch via runMigrations.
//
// Auth: requires ?email=<admin> matching ADMIN_EMAILS. No-op safety: returns
// the current state (table_exists, dropped) so you can verify before restart.
router.post('/stripe/admin/reset-schema', async (req, res) => {
  const email = String((req.query.email ?? req.body?.email ?? '') as string).toLowerCase();
  if (!isAdminEmail(email)) {
    return res.status(403).json({ error: 'admin_only' });
  }
  try {
    const before = await db.execute(
      sql`SELECT to_regclass('stripe.accounts') IS NOT NULL AS exists`
    );
    const existedBefore = Boolean((before.rows[0] as { exists?: boolean } | undefined)?.exists);

    await db.execute(sql`DROP SCHEMA IF EXISTS "stripe" CASCADE`);

    return res.json({
      ok: true,
      accountsTableExistedBefore: existedBefore,
      schemaDropped: true,
      nextStep: 'Restart the api-server (or redeploy). On boot, runMigrations will rebuild the schema from scratch.',
    });
  } catch (err: any) {
    console.error('[Stripe] reset-schema failed:', err?.message ?? err);
    return res.status(500).json({ error: 'reset_failed', message: err?.message ?? String(err) });
  }
});

export default router;
