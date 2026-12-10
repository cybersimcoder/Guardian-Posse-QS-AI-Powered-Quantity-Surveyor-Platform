#!/usr/bin/env node
/* Deterministic standalone-package builder.  It never signs or embeds keys. */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const id = process.argv[2];
const products = {
  "verified-legal-ai": {
    dir: "artifacts/verified-legal-ai", package: "@workspace/verified-legal-ai", basePath: "/verified-legal-ai/",
    probes: [{ name: "guardian_posse_legal_verification", path: "/api/legal-verify/health", expectedStatus: 200 },
      { name: "guardian_posse_audit_persistence", path: "/api/legal-verify/readiness", expectedStatus: 200 }],
    boundary: "Offline verifier assets are included. Live legal verification, corpus, replay, governance, and audit persistence require Guardian Posse API or a separately delivered full local stack.",
  },
  "kojie-talent-scout": {
    dir: "artifacts/kojie-talent-scout", package: "@workspace/kojie-talent-scout", basePath: "/talent-scout/",
    probes: [{ name: "guardian_posse_recruiting_api", path: "/api/recruiting/health", expectedStatus: 200 },
      { name: "customer_integrations", path: "/api/recruiting/operational-readiness", expectedStatus: 200 }],
    boundary: "Requires shared API plus customer-owned authentication, database, model, job-board, email, and enrichment integrations. It is not an offline product.",
  },
};
if (!products[id]) throw new Error("usage: build-product-package.mjs verified-legal-ai|kojie-talent-scout");
if (!/^\d+$/.test(process.env.SOURCE_DATE_EPOCH || "")) throw new Error("SOURCE_DATE_EPOCH is required for reproducible releases");
const epoch = Number(process.env.SOURCE_DATE_EPOCH);
const version = process.env.GP_PRODUCT_VERSION || "1.0.0";
if (!/^[0-9]+[0-9A-Za-z.+-]*$/.test(version)) throw new Error("GP_PRODUCT_VERSION is invalid");
const product = products[id];
if (process.env.GP_PRODUCT_FIXTURE_SOURCE) {
  if (process.env.NODE_ENV !== "test") throw new Error("GP_PRODUCT_FIXTURE_SOURCE is restricted to NODE_ENV=test");
  if (!path.isAbsolute(process.env.GP_PRODUCT_FIXTURE_SOURCE)) throw new Error("GP_PRODUCT_FIXTURE_SOURCE must be absolute");
} else {
  const build = spawnSync("pnpm", ["--filter", product.package, "run", "build"], {
    cwd: repo, stdio: "inherit", env: { ...process.env, NODE_ENV: "production", PORT: "5173", BASE_PATH: product.basePath },
  });
  if (build.status !== 0) process.exit(build.status || 1);
}
const stage = fs.mkdtempSync(path.join(os.tmpdir(), `${id}-`));
const release = path.join(stage, `${id}-${version}`);
fs.mkdirSync(release, { recursive: true });
fs.cpSync(process.env.GP_PRODUCT_FIXTURE_SOURCE || path.join(repo, product.dir, "dist/public"), path.join(release, "public"), { recursive: true, dereference: true });
fs.mkdirSync(path.join(release, "runtime"));
fs.copyFileSync(path.join(here, "product-runtime.mjs"), path.join(release, "runtime/server.mjs"));
fs.copyFileSync(path.join(here, "verify-release-signature.mjs"), path.join(release, "runtime/verify-release-signature.mjs"));
fs.copyFileSync(path.join(here, "verify-product-release.mjs"), path.join(release, "runtime/verify-product-release.mjs"));
const metadata = { schema: "gp.standalone-product.v1", id, version, basePath: product.basePath, readinessProbes: product.probes,
  sharedApi: { env: "GP_SHARED_API_URL", proxyEnv: "GP_SHARED_API_PROXY", requiredForReady: true, httpsOnly: true },
  loopbackDefault: "127.0.0.1", boundary: product.boundary, builtAt: new Date(epoch * 1000).toISOString() };
fs.writeFileSync(path.join(release, "product-metadata.json"), `${JSON.stringify(metadata, null, 2)}\n`);
fs.writeFileSync(path.join(release, "readiness-contract.json"), `${JSON.stringify({ schema: "gp.readiness-contract.v1", staged: "shared API is not configured", notReady: "configured API or required live probe failed", ready: "all required live probes passed", boundary: product.boundary }, null, 2)}\n`);
function normalizeModes(dir) {
  fs.chmodSync(dir, 0o755);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) normalizeModes(full);
    else if (entry.isFile()) fs.chmodSync(full, full.endsWith(".mjs") ? 0o755 : 0o644);
  }
}
normalizeModes(release);
const all = [];
function walk(dir) { for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const full = path.join(dir, entry.name); if (entry.isDirectory()) walk(full); else if (entry.isFile()) { const bytes = fs.readFileSync(full); const stat = fs.statSync(full); all.push({ path: path.relative(release, full).split(path.sep).join("/"), sha256: crypto.createHash("sha256").update(bytes).digest("hex"), size: bytes.length, mode: (stat.mode & 0o777).toString(8) }); } } }
walk(release);
const manifest = { schema: "gp.standalone-release-manifest.v1", product: id, version, sourceDateEpoch: epoch, files: all };
fs.writeFileSync(path.join(release, "release-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
const sbom = { spdxVersion: "SPDX-2.3", SPDXID: "SPDXRef-DOCUMENT", name: `${id}-${version}`, documentNamespace: `https://guardianposse.example/spdx/${id}/${version}/${manifest.files[0]?.sha256 || "empty"}`, creationInfo: { created: new Date(epoch * 1000).toISOString(), creators: ["Tool: gp-standalone-builder"] }, files: all.map(item => ({ SPDXID: `SPDXRef-${crypto.createHash("sha256").update(item.path).digest("hex").slice(0, 16)}`, fileName: item.path, checksums: [{ algorithm: "SHA256", checksumValue: item.sha256 }] })) };
fs.writeFileSync(path.join(release, "sbom.spdx.json"), `${JSON.stringify(sbom, null, 2)}\n`);
const signingPath = process.env.GP_RELEASE_SIGNING_PRIVATE_KEY_PATH;
const signingKeyId = process.env.GP_RELEASE_SIGNING_KEY_ID;
if ((signingPath && !signingKeyId) || (!signingPath && signingKeyId)) throw new Error("GP_RELEASE_SIGNING_PRIVATE_KEY_PATH and GP_RELEASE_SIGNING_KEY_ID must be supplied together");
const envelope = signingPath ? {
  schema: "gp.release-signature-envelope.v1", algorithm: "Ed25519", keyId: signingKeyId,
  signature: crypto.sign(null, fs.readFileSync(path.join(release, "release-manifest.json")), crypto.createPrivateKey(fs.readFileSync(path.resolve(signingPath)))).toString("base64"),
} : { schema: "gp.release-signature-envelope.v1", algorithm: "Ed25519", status: "unsigned" };
fs.writeFileSync(path.join(release, "release-signature.json"), `${JSON.stringify(envelope, null, 2)}\n`);
function normalizeTimes(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) normalizeTimes(full);
    fs.utimesSync(full, epoch, epoch);
  }
}
normalizeTimes(release);
function contentGate(target) {
  const result = spawnSync("python3", [path.join(repo, "scripts/release-content-gate.py"), target], { stdio: "inherit" });
  if (result.status !== 0) throw new Error("Release content check failed");
}
contentGate(release);
for (const platform of ["linux-x86_64", "linux-aarch64", "macos-aarch64"]) {
  const out = path.join(repo, "releases", "standalone-products", `${id}-${version}-${platform}.tar.gz`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.rmSync(out, { force: true }); fs.rmSync(`${out}.sha256`, { force: true });
  const result = spawnSync("tar", ["--sort=name", `--mtime=@${epoch}`, "--owner=0", "--group=0", "--numeric-owner", "--format=posix", "--pax-option=delete=atime,delete=ctime", "-I", "gzip -n", "-cf", out, "-C", stage, path.basename(release)]);
  if (result.status !== 0) throw new Error(`tar failed for ${platform}`);
  contentGate(out);
  fs.writeFileSync(`${out}.sha256`, `${crypto.createHash("sha256").update(fs.readFileSync(out)).digest("hex")}  ${path.basename(out)}\n`);
}
const zip = path.join(repo, "releases", "standalone-products", `${id}-${version}-windows-x86_64.zip`);
fs.rmSync(zip, { force: true }); fs.rmSync(`${zip}.sha256`, { force: true });
const zipFiles = [...all.map(item => `${path.basename(release)}/${item.path}`), `${path.basename(release)}/release-manifest.json`, `${path.basename(release)}/sbom.spdx.json`, `${path.basename(release)}/release-signature.json`];
const zipResult = spawnSync("zip", ["-X", "-q", zip, "-@"], { cwd: stage, input: `${zipFiles.sort().join("\n")}\n`, env: { ...process.env, TZ: "UTC" } });
if (zipResult.status !== 0) throw new Error("zip failed");
contentGate(zip);
fs.writeFileSync(`${zip}.sha256`, `${crypto.createHash("sha256").update(fs.readFileSync(zip)).digest("hex")}  ${path.basename(zip)}\n`);
fs.rmSync(stage, { recursive: true, force: true });