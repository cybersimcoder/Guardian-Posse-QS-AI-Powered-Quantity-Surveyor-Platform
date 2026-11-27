// The same node-postgres driver as the application verifies the exact target.
// URLs/passwords travel through the process environment, never argv or logs.
import { createRequire } from "node:module";
import { statSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

class DatabaseSafetyError extends Error {}

export function databaseTarget(connectionString) {
  let url;
  try { url = new URL(connectionString); } catch { throw Error("Invalid PostgreSQL URL (value withheld)."); }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname ||
      url.hostname === "." || !url.username || url.hash || /[\r\n\0"]/.test(connectionString)) {
    throw Error("Use a PostgreSQL TCP URL with an explicit role and database (value withheld).");
  }
  const database = decodeURIComponent(url.pathname.slice(1));
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(database)) throw Error("Use a simple explicit database name.");
  // A query must not silently override the displayed/confirmed host or database.
  // Only the reviewed transport option below is admitted, and never weakened.
  for (const [key, value] of url.searchParams) {
    if (key !== "sslmode" || value !== "verify-full") {
      throw Error("Unsupported connection query; only sslmode=verify-full is allowed.");
    }
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!local && url.searchParams.get("sslmode") !== "verify-full") {
    throw Error("Remote database connections require sslmode=verify-full and a trusted server certificate.");
  }
  return { url, database, local };
}

export async function checkDatabase({
  connectionString, mode = "verify", confirmation = "", createLocal = false,
  backup = "", backupVerified = false, Client, inspectBackup = statSync,
}) {
  const target = databaseTarget(connectionString);
  if (!["verify", "prepare"].includes(mode)) throw Error("Unknown database operation.");
  if (mode === "prepare" && confirmation !== target.database) {
    throw new DatabaseSafetyError("Schema preparation requires the exact confirmed database name.");
  }
  const makeClient = (url) => new Client({ connectionString: url, connectionTimeoutMillis: 5000,
    query_timeout: 10000, statement_timeout: 10000, application_name: "gp-windows-install-verifier" });
  let client = makeClient(connectionString);
  let created = false;
  try {
    try {
      await client.connect();
    } catch (error) {
      await client.end().catch(() => {});
      if (error.code !== "3D000" || mode !== "prepare" || !createLocal || !target.local) throw error;
      const adminUrl = new URL(target.url);
      adminUrl.pathname = "/postgres";
      const admin = makeClient(adminUrl.toString());
      try {
        await admin.connect();
        // Simple database identifier validated above; never interpolate a URL or password.
        await admin.query(`CREATE DATABASE "${target.database}"`);
        created = true;
      } finally { await admin.end(); }
      client = makeClient(connectionString);
      await client.connect();
    }
    const identity = await client.query("SELECT current_database() AS database, current_user AS role");
    if (identity.rows[0]?.database !== target.database ||
        identity.rows[0]?.role !== decodeURIComponent(target.url.username)) {
      throw new DatabaseSafetyError("Application database identity did not match the configured target and role.");
    }
    if (mode === "prepare" && !created) {
      const tables = await client.query(`SELECT count(*)::int AS count FROM information_schema.tables
        WHERE table_schema NOT IN ('pg_catalog','information_schema') AND table_type='BASE TABLE'`);
      const tableCount = Number(tables.rows[0]?.count);
      if (!Number.isSafeInteger(tableCount) || tableCount < 0) throw new DatabaseSafetyError("Database inventory could not be verified.");
      if (tableCount > 0) {
        let usableBackup = false;
        try { const file = inspectBackup(backup); usableBackup = file.isFile() && file.size > 0; } catch {}
        if (!backupVerified || !usableBackup) {
          throw new DatabaseSafetyError("Populated database: provide a nonempty backup file and attest verified recovery with -BackupVerified before schema application.");
        }
      }
    }
    return { authenticated: true, created, schemaApplied: false };
  } catch (error) {
    // Driver errors may include arbitrary server text or connection details.
    if (error instanceof DatabaseSafetyError) throw error;
    const state = /^[A-Z0-9]{5}$/.test(error.code ?? "") ? error.code : "unavailable";
    throw new DatabaseSafetyError(`Database verification failed (SQLSTATE ${state}; connection details withheld).`);
  } finally { await client.end().catch(() => {}); }
}

async function main() {
  const [mode = "verify", ...args] = process.argv.slice(2);
  const values = {};
  let createLocal = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--create-local") createLocal = true;
    else if (["--confirm-database", "--backup"].includes(args[i]) && args[i + 1]) values[args[i]] = args[++i];
    else throw Error("Unknown or incomplete database verification option.");
  }
  const require = createRequire(new URL("../../lib/db/package.json", import.meta.url));
  const { Client } = require("pg");
  const result = await checkDatabase({ connectionString: process.env.DATABASE_URL, mode,
    confirmation: values["--confirm-database"], createLocal, backup: values["--backup"],
    backupVerified: process.env.GP_WINDOWS_BACKUP_VERIFIED === "1", Client });
  console.log(JSON.stringify(result));
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === pathToFileURL(fileURLToPath(import.meta.url)).href) {
  main().catch((error) => {
    // Only our controlled messages leave this process, never raw driver errors.
    console.error(String(error.message).replace(/postgres(?:ql)?:\/\/[^\s'"<>]+/gi, "[database URL redacted]"));
    process.exitCode = 1;
  });
}
