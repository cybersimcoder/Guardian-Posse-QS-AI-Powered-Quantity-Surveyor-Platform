import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function assertLocalDatabase(value) {
  const url = new URL(value);
  if (!["postgres:", "postgresql:"].includes(url.protocol) ||
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
      [...url.searchParams.keys()].some(name => !["sslmode", "host", "port"].includes(name)) ||
      (url.searchParams.has("host") && !/^\/[A-Za-z0-9/_.-]+$/.test(url.searchParams.get("host"))) ||
      (url.searchParams.has("port") && (!/^[0-9]{1,5}$/.test(url.searchParams.get("port")) ||
        Number(url.searchParams.get("port")) < 1 || Number(url.searchParams.get("port")) > 65535))) {
    throw new Error("LOCAL_DATABASE_REQUIRED");
  }
}

/** Local installation-admin export, not a public or tenant-scoped endpoint.
 * Captures the complete global AUR snapshot or refuses; never exports a page. */
export async function exportAurSnapshot(output, capture, env = process.env) {
  if (env.GP_AUTH_MODE !== "local") throw new Error("LOCAL_HUB_REQUIRED");
  assertLocalDatabase(env.DATABASE_URL);
  if (!path.isAbsolute(output)) throw new Error("ABSOLUTE_PRIVATE_OUTPUT_REQUIRED");
  const directory = fs.lstatSync(path.dirname(output));
  if (!directory.isDirectory() || directory.isSymbolicLink() ||
      directory.uid !== process.getuid() || (directory.mode & 0o077)) throw new Error("PRIVATE_OUTPUT_DIRECTORY_REQUIRED");
  if (fs.existsSync(output)) throw new Error("OUTPUT_OCCUPIED");
  const bundle = await capture();
  if (bundle.schema !== "gp.aur.verification-bundle.v1" || bundle.capture?.complete !== true ||
      !Array.isArray(bundle.receipts) || bundle.capture.totalCount !== bundle.receipts.length ||
      !/^[a-f0-9]{64}$/.test(bundle.snapshotDigest)) throw new Error("COMPLETE_SNAPSHOT_REQUIRED");
  const bytes = JSON.stringify(bundle);
  if (Buffer.byteLength(bytes) > 64 * 1024 * 1024) throw new Error("SNAPSHOT_LIMIT");
  fs.writeFileSync(output, bytes + "\n", { flag: "wx", mode: 0o600, flush: true });
  return { schema: bundle.schema, snapshotDigest: bundle.snapshotDigest,
    receiptCount: bundle.receipts.length, alphaReady: false };
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fileURLToPath(import.meta.url)) {
  let pool;
  try {
    if (process.argv.length !== 5 || process.argv[2] !== "--installation-admin-confirmed" ||
        process.argv[3] !== "--output") throw new Error("EXPLICIT_ADMIN_EXPORT_REQUIRED");
    // Validate transport before importing any code that initializes a DB client.
    if (process.env.GP_AUTH_MODE !== "local") throw new Error("LOCAL_HUB_REQUIRED");
    assertLocalDatabase(process.env.DATABASE_URL);
    const { captureAurVerificationBundle } = await import("../../artifacts/api-server/src/services/aurVerification.ts");
    ({ pool } = await import("../../lib/db/src/index.ts"));
    console.log(JSON.stringify(await exportAurSnapshot(process.argv[4], captureAurVerificationBundle)));
  } catch {
    console.error("AUR export refused or incomplete. Check local admin authority, approved schema, private output and local database. No credentials or source contents were printed.");
    process.exitCode = 1;
  } finally { if (pool) await pool.end(); }
}
