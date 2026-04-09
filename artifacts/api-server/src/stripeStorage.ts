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
