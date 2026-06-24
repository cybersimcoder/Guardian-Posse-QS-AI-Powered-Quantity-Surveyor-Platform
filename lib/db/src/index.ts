import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

// We do NOT throw at module-evaluation time when DATABASE_URL is missing.
//
// This module is imported at the top of the api-server entrypoint, so a throw
// here crashes the process during ESM module evaluation — BEFORE app.listen()
// ever runs. In a deployment that means the HTTP port never opens and the
// startup health check fails with "the required port was never opened"
// (detected=0), with no application logs to explain why. The "listen-first"
// boot structure cannot help, because the crash happens above main().
//
// pg also accepts the discrete PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE
// environment variables, so even when DATABASE_URL is absent the pool can still
// connect via those. We therefore log loudly and let pg resolve the connection
// from whichever of DATABASE_URL / PG* is present. If NOTHING is configured,
// connection attempts fail per-operation (surfaced in logs and as errors on
// DB-backed routes) while the server still binds its port so health checks and
// non-DB routes work — a visible, isolated failure instead of a silent outage.
const hasConnInfo = Boolean(process.env.DATABASE_URL || process.env.PGHOST);
if (!hasConnInfo) {
  console.error(
    "[DB] No DATABASE_URL or PGHOST configured — database operations will fail " +
      "until a database connection is provided. The server will still start so " +
      "health checks and non-database routes keep working.",
  );
}

// ── Connection pool — tuned for Replit's managed Postgres ────────────────────
// Replit Postgres allows ~20 connections; leave headroom for migrations/admin.
// `connectionString` may be undefined; pg then falls back to the discrete PG*
// environment variables (PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE).
export const pool = new Pool({
  connectionString:  process.env.DATABASE_URL,
  max:               10,          // max concurrent DB connections
  idleTimeoutMillis: 30_000,      // release idle connections after 30 s
  connectionTimeoutMillis: 5_000, // fail fast if DB is unreachable
  allowExitOnIdle:   false,       // keep pool alive between requests
});

// Log connection errors so they surface in workflow logs
pool.on("error", (err) => {
  console.error("[DB Pool] unexpected error on idle client:", err.message);
});

export const db = drizzle(pool, { schema });

export * from "./schema";
export * from "./regulations";
