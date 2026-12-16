import { randomUUID } from "node:crypto";

// Read-only access derivation. Bindings must be separately provisioned by an
// authorized operator; there is deliberately no provisioning route/upsert.
// Match an existing product entitlement; never infer access from an input email,
// a generic subscription to another product or an administrator email list.
const ELIGIBLE = `
  b.enabled IS TRUE
  AND b.issuer = $2 AND b.subject = $3
  AND b.access_email = ANY($4::text[])
  AND EXISTS (
    SELECT 1 FROM public.users u
    JOIN stripe.subscriptions s ON s.customer = u.stripe_customer_id
    JOIN stripe.subscription_items si ON si.subscription = s.id
    JOIN stripe.prices pr ON pr.id = si.price
    JOIN stripe.products product ON product.id = pr.product
    WHERE lower(trim(u.email)) = b.access_email
      AND s.status IN ('active', 'trialing')
      AND s.current_period_end > extract(epoch FROM CURRENT_TIMESTAMP)
      AND pr.active IS TRUE AND pr.type = 'recurring'
      AND product.active IS TRUE
      AND product.metadata ->> 'product_family' = $5
  )`;

function project(row) {
  return { id: row.id, name: row.name, address: row.address, clientName: row.client_name,
    createdAt: new Date(row.created_at).toISOString() };
}

/** query(text, parameters) must use the driver's parameter protocol, never string
 * interpolation. Importing this module does not load pg or create a pool.
 */
export function createCustomerRepository(query) {
  if (typeof query !== "function") throw new Error("customer_repository_missing");
  function parameters(principal) {
    return [principal.id, principal.issuer, principal.subject,
      principal.verifiedEmails, principal.productFamily];
  }
  return {
    async ready() {
      const result = await query(
        "SELECT version FROM gp_customer.schema_version WHERE profile = $1 AND version = 1",
        ["customer-workspace"],
      );
      if (result.rows.length !== 1) return false;
      // Validate expected columns without reading customer rows.
      await query(`SELECT b.id, b.issuer, b.subject, b.access_email, b.enabled,
        p.id, p.owner_id, p.name, p.address, p.client_name, p.created_at
        FROM gp_customer.principals b LEFT JOIN gp_customer.projects p ON p.owner_id=b.id
        WHERE FALSE`, []);
      return true;
    },
    async resolvePrincipal(identity, productFamily) {
      const emails = [...new Set(identity.verifiedEmails.map(email => email.trim().toLowerCase()))];
      const result = await query(`SELECT b.id FROM gp_customer.principals b
        WHERE ($1::uuid IS NULL) AND ${ELIGIBLE} LIMIT 1`,
      [null, identity.issuer, identity.subject, emails, productFamily]);
      if (result.rows.length !== 1) return null;
      return Object.freeze({ id: result.rows[0].id, issuer: identity.issuer,
        subject: identity.subject, verifiedEmails: emails, productFamily });
    },
    async list(principal) {
      const result = await query(`SELECT p.id, p.name, p.address, p.client_name, p.created_at
        FROM gp_customer.projects p JOIN gp_customer.principals b ON b.id=p.owner_id
        WHERE b.id=$1 AND ${ELIGIBLE}
        ORDER BY p.created_at DESC, p.id LIMIT 100`, parameters(principal));
      return result.rows.map(project);
    },
    async get(principal, id) {
      const result = await query(`SELECT p.id, p.name, p.address, p.client_name, p.created_at
        FROM gp_customer.projects p JOIN gp_customer.principals b ON b.id=p.owner_id
        WHERE b.id=$1 AND ${ELIGIBLE} AND p.id=$6 LIMIT 1`, [...parameters(principal), id]);
      return result.rows[0] ? project(result.rows[0]) : null;
    },
    async create(principal, input) {
      const result = await query(`INSERT INTO gp_customer.projects
        (id, owner_id, name, address, client_name)
        SELECT $6::uuid, b.id, $7, $8, $9 FROM gp_customer.principals b
        WHERE b.id=$1 AND ${ELIGIBLE}
        RETURNING id, name, address, client_name, created_at`,
      [...parameters(principal), randomUUID(), input.name, input.address, input.clientName]);
      return result.rows[0] ? project(result.rows[0]) : null;
    },
  };
}
