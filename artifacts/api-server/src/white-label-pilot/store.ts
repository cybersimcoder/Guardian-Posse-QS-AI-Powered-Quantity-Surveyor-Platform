import { evidenceHead, type Authority, type Projection } from "./authority.js";

type PoolClient = {
  query<T = unknown>(sql: string, values?: unknown[]): Promise<{ rows: T[] }>;
  release(): void;
};
type Pool = { connect(): Promise<PoolClient> };

export interface PilotStore {
  snapshot(authority: Authority): Promise<{ name: string; records: Projection[] }>;
  append(authority: Authority, row: Projection, stillAuthorized: () => boolean): Promise<boolean>;
  auditSupport(authority: Authority, ticket: string, subject: string): Promise<void>;
}

async function read(client: PoolClient, a: Authority, lock: boolean) {
  await client.query(
    `SELECT ${lock ? "pg_advisory_xact_lock" : "pg_advisory_xact_lock_shared"}(hashtextextended($1,0))`,
    [`gp.white-label-pilot:${a.deploymentId}`],
  );
  const binding = await client.query<{ name: string }>(
    "SELECT name FROM wl_pilot_binding WHERE singleton AND deployment_id=$1 AND workspace=$2",
    [a.deploymentId, a.workspace],
  );
  if (binding.rows.length !== 1) throw new Error("pilot_binding_unavailable");
  const records = (await client.query<Projection>(
    `SELECT id, hub_id AS "hubId", kind, outcome, observed_at AS "observedAt", received_at AS "receivedAt", digest
     FROM wl_pilot_evidence WHERE deployment_id=$1 ORDER BY ordinal LIMIT 501`, [a.deploymentId],
  )).rows;
  if (records.length > 500 || records.length < a.checkpoint.count ||
      evidenceHead(records, a.checkpoint.count) !== a.checkpoint.head) {
    throw new Error("pilot_checkpoint_mismatch");
  }
  return { name: binding.rows[0].name, records };
}

export function postgresPilotStore(pool: Pool): PilotStore {
  async function transaction<T>(fn: (client: PoolClient) => Promise<T>) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  return {
    snapshot: a => transaction(client => read(client, a, false)),
    append: (a, row, stillAuthorized) => transaction(async client => {
      const { records } = await read(client, a, true);
      if (records.some(item => item.id === row.id || item.digest === row.digest)) return false;
      if (records.length >= 500) throw new Error("pilot_evidence_capacity_reached");
      if (!stillAuthorized()) throw new Error("pilot_authority_changed");
      await client.query(
        `INSERT INTO wl_pilot_evidence(deployment_id,id,hub_id,kind,outcome,observed_at,received_at,digest)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [a.deploymentId, row.id, row.hubId, row.kind, row.outcome, row.observedAt, row.receivedAt, row.digest],
      );
      if (!stillAuthorized()) throw new Error("pilot_authority_changed");
      return true;
    }),
    auditSupport: (a, ticket, subject) => transaction(async client => {
      await read(client, a, false);
      await client.query(
        "INSERT INTO wl_pilot_support_audit(deployment_id,ticket,subject) VALUES ($1,$2,$3)",
        [a.deploymentId, ticket, subject],
      );
    }),
  };
}
