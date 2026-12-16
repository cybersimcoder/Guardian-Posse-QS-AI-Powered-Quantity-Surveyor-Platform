/**
 * Preview and production may share a Stripe account. The sync library's managed
 * webhook reconciliation can delete an endpoint for a different origin.
 * Only the production service may reconcile it automatically; preview keeps
 * existing webhook configuration, schema migrations and read backfill intact.
 */
export function mayReconcileStripeWebhookOnBoot(environment: string | undefined): boolean {
  return environment === "production";
}
