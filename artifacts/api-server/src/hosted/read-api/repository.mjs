import { validPrincipal } from "./app.mjs";

const inactive = () => ({ active: false, plan: null, currentPeriodEnd: null, isAdmin: false });

/** Injected query executor. No driver import, schema creation, provisioning,
 * Stripe API calls or mutation. These are the EXISTING full-interface tables,
 * not gp_customer.*. SQL predicates require later disposable-PostgreSQL tests.
 */
export function createReadApiRepository(query, now = Date.now) {
  return {
    async getAccess(principal) {
      if (!validPrincipal(principal)) throw Error("verified_principal_required");
      // Preserve the existing server-verified admin policy; no new allowlist.
      if (principal.isAdmin) return { active: true, plan: "admin", currentPeriodEnd: null, isAdmin: true };
      const result = await query(`
        SELECT s.status, s.current_period_end, p.interval
        FROM public.users u
        INNER JOIN stripe.subscriptions s ON s.id = u.stripe_subscription_id
        LEFT JOIN stripe.subscription_items si ON si.subscription = s.id
        LEFT JOIN stripe.prices pr ON pr.id = si.price
        LEFT JOIN stripe.plans p ON p.id = pr.id
        WHERE u.email = $1
        LIMIT 1`, [principal.email]);
      const row = result.rows[0];
      if (!row) return inactive();
      // Status alone cannot grant access: a known billing period must still be
      // strictly in the future when this access check completes. No grace period.
      // Missing periods deny; corrupt periods/clock errors are unavailable rather
      // than an optimistic grant or a misleading unpaid-subscription result.
      if (row.current_period_end == null) {
        return { active: false, plan: row.interval ?? null, currentPeriodEnd: null, isAdmin: false };
      }
      const raw = row.current_period_end;
      const seconds = typeof raw === "number" ? raw :
        typeof raw === "string" && /^(?:0|[1-9]\d{0,12})$/.test(raw) ? Number(raw) : NaN;
      if (!Number.isSafeInteger(seconds) || seconds < 0 || seconds > 8_640_000_000_000) {
        throw Error("invalid_subscription_period");
      }
      const checkedAt = now();
      if (!Number.isSafeInteger(checkedAt) || checkedAt < 0 || checkedAt > 8_640_000_000_000_000) {
        throw Error("billing_clock_unavailable");
      }
      const endMillis = seconds * 1000;
      return { active: ["active", "trialing"].includes(row.status) && endMillis > checkedAt,
        plan: row.interval ?? null, currentPeriodEnd: new Date(endMillis).toISOString(), isAdmin: false };
    },
    async listProjects(principal) {
      if (!validPrincipal(principal)) throw Error("verified_principal_required");
      const result = await query(`
        SELECT p.id, p.name, p.address, p.client_name AS "clientName",
          p.status, p.owner_email AS "ownerEmail", p.created_at AS "createdAt",
          p.overall_completion AS "overallCompletion",
          (SELECT count(*) FROM public.qs_photos ph WHERE ph.project_id = p.id) AS "photoCount",
          (SELECT avg(b.completion_pct) FROM public.qs_boq_items b WHERE b.project_id = p.id) AS "boqCompletion"
        FROM public.qs_projects p
        WHERE ($2::boolean IS TRUE OR p.owner_email = $1)
        ORDER BY p.created_at, p.id
        LIMIT 501`, [principal.email, principal.isAdmin]);
      // No silently truncated complete-list response. Pagination is future work.
      if (result.rows.length > 500) throw Error("project_list_capacity_exceeded");
      return result.rows.map(row => {
        if (!principal.isAdmin && row.ownerEmail !== principal.email) throw Error("project_owner_mismatch");
        const photoCount = Number(row.photoCount ?? 0);
        const completion = Number(row.overallCompletion ?? 0);
        const overallCompletion = completion > 0 ? completion : Math.round(Number(row.boqCompletion ?? 0));
        if (!Number.isSafeInteger(row.id) || row.id <= 0 ||
            !Number.isSafeInteger(photoCount) || photoCount < 0 ||
            !Number.isFinite(overallCompletion)) throw Error("invalid_project_result");
        const createdAt = new Date(row.createdAt).toISOString();
        // Match the normal /api/projects response; never leak owner identity.
        return { id: row.id, name: row.name, address: row.address ?? null,
          clientName: row.clientName ?? null, status: row.status, photoCount,
          lastUpdateDate: createdAt, overallCompletion, createdAt };
      });
    },
  };
}
