import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// ── Connection pool — tuned for Replit's managed Postgres ────────────────────
// Replit Postgres allows ~20 connections; leave headroom for migrations/admin.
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
