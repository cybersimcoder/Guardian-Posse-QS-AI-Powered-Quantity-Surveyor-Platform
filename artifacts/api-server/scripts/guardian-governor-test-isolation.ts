import { readFile, realpath, stat } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, sep } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";

type Queryable = {
  query: (query: string) => Promise<{ rows: Record<string, unknown>[] }>;
};
type Metadata = {
  dataDirectory: string;
  socketDirectory: string;
  database: string;
  port: number;
};

function denied(reason: string): never {
  // Never include a supplied connection string in isolation errors.
  throw new Error(`Governor PostgreSQL test isolation refused: ${reason}`);
}

async function privateDirectory(path: string) {
  const resolved = await realpath(path);
  const info = await stat(resolved);
  if (!info.isDirectory() || info.uid !== process.getuid?.() || (info.mode & 0o077) !== 0) {
    denied("test directories must be private and owned by the test process");
  }
  return resolved;
}

/** Filesystem/URI preflight: no connection or database writes occur here. */
export async function governorTestPreflight(env = process.env) {
  if (env.EPHEMERAL_DATABASE_TESTS !== "1" || !env.GUARDIAN_GOVERNOR_TEST_ROOT) {
    denied("use the disposable PostgreSQL runner");
  }
  const root = await privateDirectory(env.GUARDIAN_GOVERNOR_TEST_ROOT);
  if (dirname(root) !== await realpath(tmpdir()) ||
      !/^(gov_pg_|pg_ephemeral_)[A-Za-z0-9_]+$/.test(basename(root))) {
    denied("root is not a runner-owned temporary cluster");
  }
  const markerPath = join(root, ".guardian-governor-test.json");
  const markerStat = await stat(markerPath);
  if (!markerStat.isFile() || markerStat.uid !== process.getuid?.() ||
      (markerStat.mode & 0o077) !== 0 || await realpath(markerPath) !== markerPath) {
    denied("invalid private runner marker");
  }
  const metadata = JSON.parse(await readFile(markerPath, "utf8")) as Metadata;
  if (typeof metadata.dataDirectory !== "string" || !isAbsolute(metadata.dataDirectory) ||
      typeof metadata.socketDirectory !== "string" || !isAbsolute(metadata.socketDirectory) ||
      !["guardian_governor_test", "legalverify_test"].includes(metadata.database) ||
      !Number.isInteger(metadata.port) || metadata.port < 1 || metadata.port > 65535) {
    denied("invalid runner metadata");
  }
  const dataDirectory = await privateDirectory(metadata.dataDirectory);
  if (dataDirectory !== root && !dataDirectory.startsWith(root + sep)) {
    denied("cluster data is outside the temporary root");
  }
  const socketDirectory = await privateDirectory(metadata.socketDirectory);
  if (!socketDirectory.startsWith(root + sep) &&
      !(dirname(socketDirectory) === await realpath(tmpdir()) &&
        /^pg_sock_[A-Za-z0-9_]+$/.test(basename(socketDirectory)))) {
    denied("socket directory is outside runner custody");
  }
  if (!/^\d+\s*$/.test(await readFile(join(dataDirectory, "PG_VERSION"), "utf8"))) {
    denied("temporary cluster was not initialized");
  }
  let url: URL;
  try { url = new URL(env.DATABASE_URL ?? ""); }
  catch { denied("invalid test connection URI"); }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || url.username !== "postgres" ||
      url.password || url.hash || decodeURIComponent(url.pathname.slice(1)) !== metadata.database ||
      [...url.searchParams.keys()].some(key => !["host", "port"].includes(key)) ||
      url.searchParams.getAll("host").length > 1 || url.searchParams.getAll("port").length > 1) {
    denied("connection URI is not the runner test target");
  }
  const host = url.searchParams.get("host") ?? url.hostname;
  const port = Number(url.searchParams.get("port") ?? (url.port || "5432"));
  // The dedicated runner uses a private Unix socket. The existing broad CI
  // runner uses loopback; both still need server-side data-directory binding.
  if (!(host === socketDirectory || host === "127.0.0.1") || port !== metadata.port) {
    denied("connection does not target the temporary server");
  }
  return { ...metadata, dataDirectory, socketDirectory };
}

/** Call before any fixtures, triggers, schema push, or other database writes. */
export async function assertGovernorTestDatabase(pool: Queryable) {
  const expected = await governorTestPreflight();
  const { rows } = await pool.query(
    "SELECT current_database() AS database, current_setting('data_directory') AS data_directory",
  );
  if (rows.length !== 1 || rows[0].database !== expected.database ||
      rows[0].data_directory !== expected.dataDirectory) {
    denied("connected server identity does not match the temporary cluster");
  }
  return expected;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Preflight before importing even the ordinary application connection pool.
  await governorTestPreflight();
  const { pool } = await import("@workspace/db");
  try {
    await assertGovernorTestDatabase(pool);
    console.log("[governor-postgres] disposable server identity verified");
  } finally {
    await pool.end();
  }
}