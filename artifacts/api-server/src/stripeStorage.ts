import { db } from '@workspace/db';
import { sql, eq } from 'drizzle-orm';
import { usersTable } from '@workspace/db';

function norm(email: string) {
  return email.toLowerCase().trim();
}

export class StripeStorage {
  async getOrCreateUser(email: string) {
    const e = norm(email);
    const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, e));
    if (existing) return existing;
    const [created] = await db.insert(usersTable).values({ id: e, email: e }).returning();
    return created;
  }

  async updateUserStripe(email: string, data: { stripeCustomerId?: string; stripeSubscriptionId?: string }) {
    const [user] = await db.update(usersTable).set(data).where(eq(usersTable.email, norm(email))).returning();
    return user;
  }

  async getUser(email: string) {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.email, norm(email)));
    return user ?? null;
  }

  async getSubscriptionStatus(email: string): Promise<{ active: boolean; plan: string | null; currentPeriodEnd: string | null }> {
    const user = await this.getUser(email);
    if (!user?.stripeSubscriptionId) return { active: false, plan: null, currentPeriodEnd: null };

    try {
      const result = await db.execute(sql`
        SELECT s.id, s.status, s.current_period_end, p.interval
        FROM stripe.subscriptions s
        LEFT JOIN stripe.subscription_items si ON si.subscription = s.id
        LEFT JOIN stripe.prices pr ON pr.id = si.price
        LEFT JOIN stripe.plans p ON p.id = pr.id
        WHERE s.id = ${user.stripeSubscriptionId}
        LIMIT 1
      `);
      const row = result.rows[0] as any;
      if (!row) return { active: false, plan: null, currentPeriodEnd: null };
      const active = row.status === 'active' || row.status === 'trialing';
      return {
        active,
        plan: row.interval ?? null,
        currentPeriodEnd: row.current_period_end ? new Date(Number(row.current_period_end) * 1000).toISOString() : null,
      };
    } catch {
      return { active: false, plan: null, currentPeriodEnd: null };
    }
  }

  /**
   * Resolve entitlement from the synchronized Stripe schema rather than from
   * request data. A user can have subscriptions for more than one product, so
   * the generic subscription status above is intentionally not sufficient for
   * product access decisions.
   */
  async getProductEntitlementStatus(
    email: string,
    productFamily: string,
  ): Promise<{
    active: boolean;
    entitled: boolean;
    plan: string | null;
    currentPeriodEnd: string | null;
  }> {
    const inactive = { active: false, entitled: false, plan: null, currentPeriodEnd: null };
    try {
      const user = await this.getUser(email);
      const customerId = user?.stripeCustomerId ?? await this.findCustomerByEmail(norm(email));
      if (!customerId) return inactive;

      const result = await db.execute(sql`
        SELECT
          s.status,
          s.current_period_end,
          pr.recurring ->> 'interval' AS interval
        FROM stripe.subscriptions s
        INNER JOIN stripe.subscription_items si ON si.subscription = s.id
        INNER JOIN stripe.prices pr ON pr.id = si.price
        INNER JOIN stripe.products p ON p.id = pr.product
        WHERE s.customer = ${customerId}
          AND s.status IN ('active', 'trialing')
          AND pr.active IS TRUE
          AND pr.type = 'recurring'
          AND p.active IS TRUE
          AND p.metadata ->> 'product_family' = ${productFamily}
        ORDER BY s.current_period_end DESC NULLS LAST
        LIMIT 1
      `);
      const row = result.rows[0] as { status?: string; current_period_end?: number | string; interval?: string } | undefined;
      if (!row) return inactive;
      const active = row.status === "active" || row.status === "trialing";
      return {
        active,
        entitled: active,
        plan: row.interval ?? null,
        currentPeriodEnd: row.current_period_end
          ? new Date(Number(row.current_period_end) * 1000).toISOString()
          : null,
      };
    } catch {
      // Stripe synchronization can briefly lag schema initialization. Treat
      // that as no entitlement rather than granting access optimistically.
      return inactive;
    }
  }

  async findCustomerByEmail(email: string): Promise<string | null> {
    try {
      const result = await db.execute(sql`
        SELECT id FROM stripe.customers WHERE email = ${email} AND deleted IS NOT TRUE LIMIT 1
      `);
      return (result.rows[0] as any)?.id ?? null;
    } catch {
      return null;
    }
  }

  async listActiveSubscriptions() {
    const result = await db.execute(sql`
      SELECT s.id, s.status, s.current_period_end, c.email, c.name
      FROM stripe.subscriptions s
      LEFT JOIN stripe.customers c ON c.id = s.customer
      WHERE s.status IN ('active', 'trialing')
      ORDER BY s.current_period_end DESC
    `);
    return result.rows;
  }
}

export const stripeStorage = new StripeStorage();
