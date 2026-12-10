import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { initialState } from "./model.js";
import { documentAuthority, required } from "./config.js";

// Explicit operator-run preparation; never imported by the web entry.
// Refuse an occupied schema, and never touch existing wl_pilot_* records.
const authority = documentAuthority()();
if (!authority.suspended) throw new Error("Preparation requires suspended deployment authority");
const pool = new Pool({ connectionString: required("WL_DOCUMENTS_DATABASE_URL"), max: 1 });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  await client.query("INSERT INTO wl_document_workspace(deployment_id,workspace,metadata) VALUES($1,$2,$3::jsonb)",
    [authority.deploymentId, authority.workspace, JSON.stringify(initialState(required("WL_DOCUMENTS_NAME"), authority.owner))]);
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK"); throw error;
} finally { client.release(); await pool.end(); }
