import Stripe from 'stripe';
import { StripeSync } from 'stripe-replit-sync';

export async function getUncachableStripeClient(): Promise<Stripe> {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) throw new Error('STRIPE_SECRET_KEY environment variable is not set');
  return new Stripe(secretKey, { apiVersion: '2024-06-20' as any });
}

let syncInstance: StripeSync | null = null;

export async function getStripeSync(): Promise<StripeSync> {
  if (!syncInstance) {
    const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeSecretKey) throw new Error('STRIPE_SECRET_KEY environment variable is not set');
    syncInstance = new StripeSync({
      stripeSecretKey,
      poolConfig: { connectionString: process.env.DATABASE_URL ?? "" },
    });
  }
  return syncInstance;
}
