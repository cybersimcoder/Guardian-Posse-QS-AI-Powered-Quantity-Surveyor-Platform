import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

export function verifyRelease(root) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "release.json"), "utf8"));
  if (manifest.schema !== "gp-ubuntu-pilot-v1" || !manifest.files?.length) {
    throw new Error("Invalid pilot release manifest");
  }
  const expected = new Set(["release.json"]);
  for (const file of manifest.files) {
    const name = file.path;
    if (typeof name !== "string" || !name || name.includes("\\") ||
        path.posix.normalize(name) !== name || path.isAbsolute(name) ||
        name.split("/").some(part => part === ".." || part === "." || !part) ||
        expected.has(name)) throw new Error("Unsafe or duplicate manifest path");
    expected.add(name);
    const target = path.join(root, name);
    // Check parents too: never follow a substituted directory symlink.
    let cursor = root;
    for (const part of name.split("/")) {
      cursor = path.join(cursor, part);
      if (fs.lstatSync(cursor).isSymbolicLink()) throw new Error("Release symlinks are forbidden");
    }
    if (!fs.statSync(target).isFile()) throw new Error("Release entry is not a file");
    const digest = crypto.createHash("sha256").update(fs.readFileSync(target)).digest("hex");
    if (digest !== file.sha256) throw new Error(`Release checksum mismatch: ${name}`);
  }
  function walk(dir, prefix = "") {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const relative = prefix + entry.name;
      if (entry.isDirectory()) walk(path.join(dir, entry.name), relative + "/");
      else if (!entry.isFile() || !expected.has(relative)) throw new Error("Unexpected release entry");
    }
  }
  walk(root);
  return manifest;
}

const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);
export function validateConfig(env, runtime = { platform: process.platform, node: process.versions.node }) {
  if (runtime.platform !== "linux") throw new Error("The Ubuntu pilot requires Linux");
  if (![22, 24].includes(Number(runtime.node.split(".")[0]))) throw new Error("Use a maintained Node 22 or 24 runtime");
  if (env.NODE_ENV !== "production" || env.ENCLAVE_OFFLINE !== "1" ||
      env.ENCLAVE_BIND_HOST !== "127.0.0.1") {
    throw new Error("Pilot requires production mode, offline guard, and IPv4 loopback binding");
  }
  if (env.ENCLAVE_ALLOW?.trim() || (env.PGHOST && !LOOPBACK.has(env.PGHOST))) {
    throw new Error("Pilot forbids additional egress hosts");
  }
  const port = Number(env.PORT);
  if (!/^\d+$/.test(env.PORT ?? "") || !Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error("PORT must be an unprivileged TCP port");
  }
  let db;
  try { db = new URL(env.DATABASE_URL); } catch { throw new Error("A loopback PostgreSQL URL is required"); }
  if (!["postgres:", "postgresql:"].includes(db.protocol) || !LOOPBACK.has(db.hostname) || !db.pathname.slice(1)) {
    throw new Error("Pilot database must be a named loopback PostgreSQL database");
  }
  for (const key of ["SESSION_SECRET", "AUDIT_SIGNING_KEY"]) {
    if ((env[key] ?? "").length < 32) throw new Error(`${key} requires at least 32 characters`);
  }
  if (env.SESSION_SECRET === env.AUDIT_SIGNING_KEY) throw new Error("Session and audit keys must be distinct");
  for (const key of ["CUI_TLS_CERT_PATH", "CUI_TLS_KEY_PATH", "CUI_TLS_CLIENT_CA_PATH"]) {
    if (!path.isAbsolute(env[key] ?? "") || !fs.statSync(env[key]).isFile()) throw new Error(`${key} requires an existing absolute file path`);
  }
  if ((fs.statSync(env.CUI_TLS_KEY_PATH).mode & 0o007) !== 0) throw new Error("TLS private key must not be world-accessible");
  for (const key of ["CUI_TLS_CERT_PEM", "CUI_TLS_KEY_PEM", "CUI_TLS_CLIENT_CA_PEM",
    "CUI_TEST_ENCLAVE", "CUI_TEST_ALLOW_MTLS_HEADER", "CUI_TEST_TRANSFER_TTL_MS", "NODE_OPTIONS", "NODE_PATH"]) {
    if (env[key]) throw new Error(`${key} is not permitted in the pilot launcher`);
  }
  if (!path.isAbsolute(env.CUI_ENCLAVE_STATE_DIR ?? "")) throw new Error("Use an absolute, separate pilot state directory");
  const state = fs.statSync(env.CUI_ENCLAVE_STATE_DIR);
  if (!state.isDirectory() || (state.mode & 0o077) !== 0) throw new Error("Pilot state directory must have mode 0700");
  return { port, databaseHost: db.hostname, cuiApproved: false };
}

export async function main(args = process.argv.slice(2)) {
  if (args.some(arg => !["--verify", "--check"].includes(arg)) || args.length > 1) throw new Error("Use no arguments, --verify, or --check");
  const root = path.dirname(fileURLToPath(import.meta.url));
  verifyRelease(root);
  if (args[0] === "--verify") {
    console.info("Release checksums match. UNSIGNED pilot candidate; not CUI-approved.");
    return;
  }
  validateConfig(process.env);
  const os = fs.readFileSync("/etc/os-release", "utf8");
  if (!/^ID=["']?ubuntu["']?$/m.test(os) || !/^VERSION_ID=["']?24\.04["']?$/m.test(os)) {
    throw new Error("This pilot targets Ubuntu 24.04 LTS; other distributions are unqualified");
  }
  if (args[0] === "--check") {
    console.info("Pilot configuration checks passed; database, certificates, host enforcement and CUI readiness are NOT qualified.");
    return;
  }
  // Never pass through unrelated cloud credentials, preload hooks or test switches.
  const allowed = new Set([
    "PATH", "LANG", "TZ", "NODE_ENV", "ENCLAVE_OFFLINE", "ENCLAVE_BIND_HOST", "PORT",
    "DATABASE_URL", "SESSION_SECRET", "AUDIT_SIGNING_KEY", "ENCLAVE_AUDIT_CHAIN_STREAM",
    "CUI_TLS_CERT_PATH", "CUI_TLS_KEY_PATH", "CUI_TLS_CLIENT_CA_PATH", "CUI_UI_ORIGINS",
    "CUI_ENCLAVE_STATE_DIR", "ENCLAVE_REQUIRE_FIPS", "CUI_REQUIRE_FIPS",
  ]);
  for (const key of Object.keys(process.env)) if (!allowed.has(key)) delete process.env[key];
  process.chdir(root);
  await import(pathToFileURL(path.join(root, "server.mjs")).href);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => {
    // Do not echo parser errors or connection strings containing operator secrets.
    console.error("Pilot startup refused. Verify release integrity, Ubuntu/Node prerequisites, and operator configuration with the runbook.");
    process.exitCode = 1;
  });
}
