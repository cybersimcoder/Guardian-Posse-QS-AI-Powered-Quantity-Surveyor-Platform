#!/usr/bin/env node
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const tests = path.dirname(fileURLToPath(import.meta.url));
const packages = path.resolve(tests, "..");
const repo = path.resolve(packages, "../..");
const outDir = path.join(repo, "releases/standalone-products");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gp-product-acceptance-"));
const children = new Set();
const generated = [];
let assertions = 0;
function ok(value, message) { assertions++; assert.ok(value, message); }
function equal(a, b, message) { assertions++; assert.equal(a, b, message); }
function command(bin, args, options = {}) { return spawnSync(bin, args, { cwd: repo, encoding: "utf8", ...options }); }
function verify(file, release, registry, id) { return command(process.execPath, [path.join(packages, file), release, ...(registry ? [registry, id] : [])]); }
function clone(source, name) { const dest = path.join(tmp, name); fs.cpSync(source, dest, { recursive: true }); return dest; }
function sha(file) { return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"); }
function kill(child) { if (child && !child.killed) child.kill("SIGTERM"); children.delete(child); }
async function waitUrl(url, attempts = 40) {
  for (let i = 0; i < attempts; i++) { try { const r = await fetch(url); if (r) return r; } catch {} await new Promise(r => setTimeout(r, 100)); }
  throw new Error(`timeout: ${url}`);
}
function startRuntime(release, port, extra = {}) {
  const child = spawn(process.execPath, [path.join(release, "runtime/server.mjs")], { env: { ...process.env, GP_PRODUCT_ROOT: release, GP_PORT: String(port), NODE_ENV: "test", ...extra }, stdio: ["ignore", "pipe", "pipe"] });
  children.add(child); return child;
}
try {
  fs.mkdirSync(outDir, { recursive: true });
  const fixture = path.join(tmp, "public"); fs.mkdirSync(fixture); fs.writeFileSync(path.join(fixture, "index.html"), "<h1>fixture</h1>\n"); fs.chmodSync(path.join(fixture, "index.html"), 0o777);
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
  const privatePath = path.join(tmp, "private.pem"); fs.writeFileSync(privatePath, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  const registry = path.join(tmp, "registry.json"); fs.writeFileSync(registry, JSON.stringify({ keys: [{ keyId: "acceptance-key", publicKeyPem: publicKey.export({ type: "spki", format: "pem" }) }] }));
  const buildEnv = { ...process.env, NODE_ENV: "test", SOURCE_DATE_EPOCH: "1700000000", GP_PRODUCT_FIXTURE_SOURCE: fixture, GP_PRODUCT_VERSION: "0.0.0-acceptance", GP_RELEASE_SIGNING_PRIVATE_KEY_PATH: privatePath, GP_RELEASE_SIGNING_KEY_ID: "acceptance-key" };
  const names = ["linux-x86_64.tar.gz", "linux-aarch64.tar.gz", "macos-aarch64.tar.gz", "windows-x86_64.zip"].map(s => `verified-legal-ai-0.0.0-acceptance-${s}`);
  generated.push(...names.flatMap(n => [path.join(outDir, n), path.join(outDir, `${n}.sha256`)]));
  let result = command(process.execPath, [path.join(packages, "build-product-package.mjs"), "verified-legal-ai"], { env: buildEnv });
  equal(result.status, 0, `first fixture build: ${result.stderr}`);
  const hashes1 = names.map(n => sha(path.join(outDir, n)));
  result = command(process.execPath, [path.join(packages, "build-product-package.mjs"), "verified-legal-ai"], { env: buildEnv });
  equal(result.status, 0, `second fixture build: ${result.stderr}`);
  names.forEach((n, i) => equal(sha(path.join(outDir, n)), hashes1[i], `deterministic ${n}`));
  ok(!fs.readFileSync(path.join(outDir, names[3])).includes(Buffer.from("stale-secret-entry")), "zip has no stale entry");

  const extract = path.join(tmp, "extract"); fs.mkdirSync(extract);
  equal(command("tar", ["-xzf", path.join(outDir, names[0]), "-C", extract]).status, 0, "extract signed fixture");
  const release = path.join(extract, "verified-legal-ai-0.0.0-acceptance");
  equal(verify("verify-product-release.mjs", release).status, 0, "valid exact manifest");
  equal(verify("verify-release-signature.mjs", release, registry, "acceptance-key").status, 0, "valid Ed25519 signature");

  const wrongPair = crypto.generateKeyPairSync("ed25519");
  const wrongRegistry = path.join(tmp, "wrong-registry.json"); fs.writeFileSync(wrongRegistry, JSON.stringify({ keys: [{ keyId: "acceptance-key", publicKeyPem: wrongPair.publicKey.export({ type: "spki", format: "pem" }) }] }));
  ok(verify("verify-release-signature.mjs", release, wrongRegistry, "acceptance-key").status !== 0, "wrong registry key rejected");
  ok(verify("verify-release-signature.mjs", release, registry, "wrong-id").status !== 0, "wrong key id rejected");
  for (const [name, signature] of [["malformed", "%%%"], ["noncanonical", `${JSON.parse(fs.readFileSync(path.join(release, "release-signature.json"))).signature}=`]]) {
    const copy = clone(release, name); const env = JSON.parse(fs.readFileSync(path.join(copy, "release-signature.json"))); env.signature = signature; fs.writeFileSync(path.join(copy, "release-signature.json"), JSON.stringify(env));
    ok(verify("verify-release-signature.mjs", copy, registry, "acceptance-key").status !== 0, `${name} base64 rejected`);
  }
  const rsa = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const rsaRegistry = path.join(tmp, "rsa.json"); fs.writeFileSync(rsaRegistry, JSON.stringify({ keys: [{ keyId: "acceptance-key", publicKeyPem: rsa.publicKey.export({ type: "spki", format: "pem" }) }] }));
  ok(verify("verify-release-signature.mjs", release, rsaRegistry, "acceptance-key").status !== 0, "non-Ed25519 key rejected");
  let copy = clone(release, "tampered-manifest"); fs.appendFileSync(path.join(copy, "release-manifest.json"), " ");
  ok(verify("verify-release-signature.mjs", copy, registry, "acceptance-key").status !== 0, "tampered manifest rejected");
  copy = clone(release, "tampered-payload"); fs.appendFileSync(path.join(copy, "public/index.html"), "tamper");
  ok(verify("verify-product-release.mjs", copy).status !== 0, "tampered payload rejected");
  copy = clone(release, "extra"); fs.writeFileSync(path.join(copy, "extra"), "x");
  ok(verify("verify-product-release.mjs", copy).status !== 0, "extra file rejected");
  copy = clone(release, "symlink"); fs.symlinkSync("/etc/passwd", path.join(copy, "escape"));
  ok(verify("verify-product-release.mjs", copy).status !== 0, "symlink rejected");

  let runtime = startRuntime(release, 18781);
  let response = await waitUrl("http://127.0.0.1:18781/__gp/health"); equal(response.status, 200, "runtime health");
  let body = await response.json(); equal(body.basePath, "/verified-legal-ai/", "runtime base path");
  body = await (await fetch("http://127.0.0.1:18781/__gp/readiness")).json(); equal(body.state, "STAGED", "no API is STAGED");
  equal((await fetch("http://127.0.0.1:18781/verified-legal-ai/")).status, 200, "base-path asset served"); kill(runtime);

  const token = "A".repeat(40), tokenPath = path.join(tmp, "token"); fs.writeFileSync(tokenPath, token, { mode: 0o600 });
  let apiStatus = 503; let sawToken = false;
  const api = http.createServer((req, res) => { sawToken ||= req.headers.authorization === `Bearer ${token}`; res.writeHead(apiStatus); res.end("{}"); }).listen(18782, "127.0.0.1");
  runtime = startRuntime(release, 18783, { GP_SHARED_API_URL: "http://127.0.0.1:18782", GP_SHARED_API_READINESS_TOKEN_FILE: tokenPath });
  await waitUrl("http://127.0.0.1:18783/__gp/health"); body = await (await fetch("http://127.0.0.1:18783/__gp/readiness")).json();
  equal(body.state, "NOT_READY", "failing API is NOT_READY"); ok(sawToken, "dedicated token sent to same-origin probes"); kill(runtime);
  apiStatus = 200; sawToken = false; runtime = startRuntime(release, 18784, { GP_SHARED_API_URL: "http://127.0.0.1:18782", GP_SHARED_API_READINESS_TOKEN_FILE: tokenPath });
  await waitUrl("http://127.0.0.1:18784/__gp/health"); body = await (await fetch("http://127.0.0.1:18784/__gp/readiness")).json();
  equal(body.state, "READY", "controlled API is READY"); ok(sawToken, "READY probes authenticated"); kill(runtime); await new Promise(r => api.close(r));
  result = command(process.execPath, [path.join(release, "runtime/server.mjs")], { env: { ...process.env, GP_PRODUCT_ROOT: release, GP_PORT: "18785", NODE_ENV: "production", GP_SHARED_API_READINESS_TOKEN_FILE: "relative" } });
  ok(result.status !== 0, "relative token path rejected");
  const loose = path.join(tmp, "loose-token"); fs.writeFileSync(loose, token, { mode: 0o644 });
  result = command(process.execPath, [path.join(release, "runtime/server.mjs")], { env: { ...process.env, GP_PRODUCT_ROOT: release, GP_PORT: "18786", NODE_ENV: "production", GP_SHARED_API_READINESS_TOKEN_FILE: loose } });
  ok(result.status !== 0, "non-0600 token rejected"); ok(!`${result.stdout}${result.stderr}`.includes(token), "token never printed");
  result = command(process.execPath, [path.join(release, "runtime/server.mjs")], { env: { ...process.env, GP_PRODUCT_ROOT: release, GP_PORT: "18787", NODE_ENV: "production", GP_SHARED_API_URL: "http://127.0.0.1:18782" } });
  ok(result.status !== 0, "loopback HTTP rejected outside test");

  const root = path.join(tmp, "linux-root"); const linuxEnv = { ...process.env, GP_PRODUCT_ROOT: root, GP_PRODUCT_VERSION: "0.0.0-acceptance", GP_PORT: "18788", GP_SERVICE_ADAPTER: "fixture", GP_DEVELOPMENT_FIXTURE: "1", GP_LIFECYCLE_POLL_ATTEMPTS: "8" };
  result = command("bash", [path.join(packages, "install-product-linux.sh"), "verified-legal-ai", "install"], { env: linuxEnv }); equal(result.status, 0, `Linux fixture install: ${result.stderr}`);
  equal(command("bash", [path.join(packages, "install-product-linux.sh"), "verified-legal-ai", "status"], { env: linuxEnv }).status, 0, "Linux status");
  equal(command("bash", [path.join(packages, "install-product-linux.sh"), "verified-legal-ai", "verify"], { env: linuxEnv }).status, 0, "Linux verify");
  const upgradeVersion = "0.0.1-acceptance"; const upgradeNames = ["linux-x86_64.tar.gz", "linux-aarch64.tar.gz", "macos-aarch64.tar.gz", "windows-x86_64.zip"].map(s => `verified-legal-ai-${upgradeVersion}-${s}`);
  generated.push(...upgradeNames.flatMap(n => [path.join(outDir, n), path.join(outDir, `${n}.sha256`)]));
  result = command(process.execPath, [path.join(packages, "build-product-package.mjs"), "verified-legal-ai"], { env: { ...buildEnv, GP_PRODUCT_VERSION: upgradeVersion } });
  equal(result.status, 0, `upgrade fixture build: ${result.stderr}`);
  const upgradeEnv = { ...linuxEnv, GP_PRODUCT_VERSION: upgradeVersion };
  equal(command("bash", [path.join(packages, "install-product-linux.sh"), "verified-legal-ai", "install"], { env: upgradeEnv }).status, 0, "Linux upgrade");
  equal(command("bash", [path.join(packages, "install-product-linux.sh"), "verified-legal-ai", "rollback"], { env: upgradeEnv }).status, 0, "Linux rollback");
  ok(fs.realpathSync(path.join(root, "current")).endsWith("verified-legal-ai-0.0.0-acceptance"), "Linux rollback restored v1");
  equal(command("bash", [path.join(packages, "install-product-linux.sh"), "verified-legal-ai", "deactivate"], { env: linuxEnv }).status, 0, "Linux deactivate");
  ok(command("bash", [path.join(packages, "install-product-linux.sh"), "verified-legal-ai", "uninstall"], { env: linuxEnv }).status !== 0, "Linux uninstall requires confirmation");
  equal(command("bash", [path.join(packages, "install-product-linux.sh"), "verified-legal-ai", "uninstall", "--confirm-uninstall"], { env: linuxEnv }).status, 0, "Linux confirmed uninstall");

  const windows = fs.readFileSync(path.join(packages, "install-product-windows.ps1"), "utf8");
  for (const [regex, label] of [[/Assert-Authenticode \$self/, "Windows verifies installer Authenticode"], [/TimeStamperCertificate/, "Windows timestamp"], [/ZipFile\]::OpenRead/, "Windows ZIP preflight"], [/Assert-TrustedRelease/, "Windows common trust"], [/verify-product-release\.mjs/, "Windows exact manifest"], [/verify-release-signature\.mjs/, "Windows pinned signature"], [/Get-LiveState/, "Windows live poll"], [/previous release restored/, "Windows recovery"], [/ConfirmUninstall/, "Windows confirmed uninstall"]]) ok(regex.test(windows), label);
  ok(!/Get-AuthenticodeSignature \$archive/.test(windows), "Windows never Authenticode-verifies ZIP");
  const winBuild = fs.readFileSync(path.join(packages, "build-sign-windows-media.ps1"), "utf8"); ok(/\/tr\s+\$TimestampUrl/.test(winBuild) && /https:\/\//.test(winBuild), "Windows signer requires HTTPS RFC3161");
  const macBuild = fs.readFileSync(path.join(packages, "build-macos-product-media.sh"), "utf8");
  for (const [regex, label] of [[/Developer ID Installer/, "mac Developer ID Installer"], [/pkgbuild/, "mac pkgbuild"], [/productbuild/, "mac productbuild"], [/notarytool.*--wait/, "mac notarization wait"], [/stapler staple/, "mac staple"], [/Application Support\/GuardianPosse/, "mac versioned product root"], [/verify-product-release\.mjs/, "mac exact verification"], [/verify-release-signature\.mjs/, "mac external trust"], [/LaunchDaemons/, "mac launch service"], [/previous release restored/, "mac recovery"]]) ok(regex.test(macBuild), label);
  ok(!/codesign[^\\n]*\\.tar/.test(macBuild), "mac never codesigns tar");
  const sovereign = JSON.parse(fs.readFileSync(path.join(repo, "artifacts/api-server/src/data/sovereign-package-manifest.json")));
  for (const id of ["verified-legal-ai", "kojie-talent-scout"]) { const item = sovereign.components.find(x => x.id === id); ok(item, `${id} in Sovereign manifest`); ok(item.platforms.includes("linux") && item.platforms.includes("windows") && item.platforms.includes("macos"), `${id} platform matrix`); ok(item.architecture.includes("x86_64") && item.architecture.includes("aarch64"), `${id} architecture matrix`); ok(item.description && item.unsupportedModes?.length, `${id} honest boundary`); }
  for (const name of names) { const bytes = fs.readFileSync(path.join(outDir, name)); ok(!/API_KEY=|PRIVATE KEY-----|Bearer [A-Za-z0-9]/.test(bytes.toString("latin1")), `no secret in ${name}`); }
  console.log(`PASS ${assertions} assertions`);
} finally {
  for (const child of children) kill(child);
  for (const file of generated) fs.rmSync(file, { force: true });
  try { fs.chmodSync(tmp, 0o700); command("chmod", ["-R", "u+w", tmp]); } catch {}
  fs.rmSync(tmp, { recursive: true, force: true });
}