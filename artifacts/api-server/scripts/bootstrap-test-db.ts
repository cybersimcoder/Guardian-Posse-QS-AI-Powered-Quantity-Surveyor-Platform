// ─── Disposable test DB schema bootstrap ─────────────────────────────────────
//
// Run against a freshly-provisioned, throwaway Postgres (see
// scripts/test-with-ephemeral-db.sh) to create the tables/indexes the
// integration suite needs. It reuses the SAME idempotent DDL the server runs at
// boot (createIndexes), so the test schema is production-faithful rather than a
// hand-maintained copy. DATABASE_URL must already point at the disposable DB.

import { createIndexes } from "../src/lib/createIndexes.js";
import { pool } from "@workspace/db";

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("bootstrap-test-db: DATABASE_URL is not set");
  }
  // strict: true — in the disposable CI DB, any DDL failure must fail loudly
  // (non-zero exit) instead of being swallowed as a console.warn. Production
  // boot (server startup) still calls createIndexes() with the tolerant
  // default so one bad DDL never aborts startup.
  await createIndexes({ strict: true });
  await pool.end();
  console.log("[bootstrap-test-db] schema ready");
}

main().catch((err) => {
  console.error("[bootstrap-test-db] failed:", err);
  process.exit(1);
});
