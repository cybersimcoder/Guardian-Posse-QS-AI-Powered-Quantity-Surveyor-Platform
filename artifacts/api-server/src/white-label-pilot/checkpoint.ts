import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { authoritySchema, evidenceHead } from "./authority.js";
import { postgresPilotStore } from "./store.js";

const authorityFile = process.env.WL_PILOT_AUTHORITY_FILE;
const databaseUrl = process.env.WL_PILOT_DATABASE_URL;
if (!authorityFile || !databaseUrl) throw new Error("Pilot checkpoint requires a dedicated database and authority file");
const authority = authoritySchema.parse(JSON.parse(readFileSync(authorityFile, "utf8")));
const pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 3000, statement_timeout: 5000 });
try {
  const { records } = await postgresPilotStore(pool).snapshot(authority);
  process.stdout.write(JSON.stringify({ count: records.length, head: evidenceHead(records, records.length) }) + "\n");
} finally {
  await pool.end();
}
