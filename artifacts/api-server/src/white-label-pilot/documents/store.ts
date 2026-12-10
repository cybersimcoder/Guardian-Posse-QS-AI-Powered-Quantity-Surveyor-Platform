import { stateSchema, type State } from "./model.js";
type Connection = {
  query(sql: string, values?: unknown[]): Promise<{ rows: { metadata: unknown }[] }>;
  release(): void;
};
type Pool = { connect(): Promise<Connection> };

export interface DocumentStore {
  transaction<T>(fn: (state: State) => Promise<T> | T): Promise<T>;
}
export function postgresDocumentStore(pool: Pool, deploymentId: string, workspace: string): DocumentStore {
  return {
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("SET LOCAL statement_timeout='15000'");
        const rows = await client.query(
          "SELECT metadata FROM wl_document_workspace WHERE deployment_id=$1 AND workspace=$2 FOR UPDATE",
          [deploymentId, workspace],
        );
        if (rows.rows.length !== 1) throw new Error("document_database_binding_unavailable");
        const state = stateSchema.parse(rows.rows[0].metadata);
        const result = await fn(state);
        await client.query("UPDATE wl_document_workspace SET metadata=$2::jsonb WHERE deployment_id=$1 AND workspace=$3",
          [deploymentId, JSON.stringify(stateSchema.parse(state)), workspace]);
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally { client.release(); }
    },
  };
}
