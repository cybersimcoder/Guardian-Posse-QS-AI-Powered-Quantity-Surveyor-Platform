#!/usr/bin/env node
// Real HTTP + Chromium against exact release assets. No Google, VM or database.
// Unlike the proxy-protocol fixture, JavaScript responses are never mocked.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { chromium } from "../../node_modules/.pnpm/playwright@1.61.1/node_modules/playwright/index.mjs";

const [directory, expectedManifest] = process.argv.slice(2);
assert.ok(directory && /^[a-f0-9]{64}$/.test(expectedManifest || ""),
  "Usage: qualify-cloudshell-http-delivery.mjs RELEASE EXPECTED_MANIFEST_SHA256");
const release = fs.realpathSync(directory);
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const manifestBytes = fs.readFileSync(path.join(release, "release-manifest.json"));
assert.equal(sha(manifestBytes), expectedManifest, "Release identity differs");
const manifest = JSON.parse(manifestBytes);
const component = manifest.components.find(item => item.directory === "artifacts/guardian-qs");
assert.ok(component && component.basePath === "/", "Expected root-mounted QS component");
for (const name of [component.payload, "controls/cloudshell-gateway-template.py"]) {
  const entry = manifest.files.find(item => item.path === name);
  assert.ok(entry, `Missing manifest member: ${name}`);
  const bytes = fs.readFileSync(path.join(release, name));
  assert.equal(bytes.length, entry.size, `Size differs: ${name}`);
  assert.equal(sha(bytes), entry.sha256, `Digest differs: ${name}`);
}
const output = path.resolve("generated-artifacts/cloudshell-browser-qa/http-delivery", expectedManifest);
fs.mkdirSync(output, { recursive: true });
const extracted = fs.mkdtempSync(path.join(os.tmpdir(), "gp-http-delivery-"));
let server;
let browser;
let context;
try {
  execFileSync("python3", ["-B", "-c",
    "import sys,tarfile\nwith tarfile.open(sys.argv[1]) as a:a.extractall(sys.argv[2],filter='data')",
    path.join(release, component.payload), extracted]);
  const html = fs.readFileSync(path.join(extracted, "index.html"), "utf8");
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)]
    .map(match => match[1]).filter(src => src.startsWith("/assets/") && src.endsWith(".js"));
  assert.equal(scripts.length, 1, "Expected one compiled QS entry module");
  const mainPath = scripts[0];
  const main = fs.readFileSync(path.join(extracted, mainPath.slice(1)));
  const serve = [
    "import importlib.util,pathlib,sys",
    "from http.server import ThreadingHTTPServer",
    "spec=importlib.util.spec_from_file_location('signed_gateway',sys.argv[1])",
    "gateway=importlib.util.module_from_spec(spec);spec.loader.exec_module(gateway)",
    "gateway.Handler.components=[('/',pathlib.Path(sys.argv[2]))]",
    "gateway.Handler.manifest=sys.argv[3]",
    "server=ThreadingHTTPServer(('127.0.0.1',0),gateway.Handler)",
    "print(server.server_address[1],flush=True)",
    "server.serve_forever()",
  ].join("\n");
  server = spawn("python3", ["-I", "-B", "-u", "-c", serve,
    path.join(release, "controls/cloudshell-gateway-template.py"), extracted, expectedManifest],
  { stdio: ["ignore", "pipe", "pipe"] });
  const stderr = [];
  server.stderr.on("data", chunk => stderr.push(chunk.toString()));
  const port = await new Promise((resolve, reject) => {
    let raw = "";
    const timer = setTimeout(() => reject(new Error("Local HTTP fixture did not start")), 10000);
    server.once("error", error => { clearTimeout(timer); reject(error); });
    server.once("exit", code => {
      clearTimeout(timer);
      reject(new Error(`Local HTTP fixture exited ${code}: ${stderr.join("").slice(0, 500)}`));
    });
    server.stdout.on("data", chunk => {
      raw += chunk.toString();
      if (!raw.includes("\n")) return;
      const value = Number(raw.split("\n")[0]);
      clearTimeout(timer);
      value > 0 ? resolve(value) : reject(new Error("Invalid fixture port"));
    });
  });
  const origin = `http://127.0.0.1:${port}`;
  browser = await chromium.launch({
    headless: true,
    executablePath: execFileSync("which", ["chromium"], { encoding: "utf8" }).trim(),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  context = await browser.newContext({ viewport: { width: 1200, height: 850 } });
  const external = new Set();
  await context.route("**/*", route => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.origin === origin) return route.continue();
    external.add(requestUrl.hostname);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const started = Date.now();
  await page.goto(origin + "/", { waitUntil: "load", timeout: 45000 });
  await page.getByLabel("Email", { exact: true }).waitFor({ timeout: 15000 });
  const browserBytes = await page.evaluate(async asset => {
    const response = await fetch(asset, {
      cache: "no-store", signal: AbortSignal.timeout(15000),
    });
    const bytes = await response.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return {
      status: response.status,
      bytes: bytes.byteLength,
      sha256: [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, "0")).join(""),
    };
  }, mainPath);
  assert.equal(browserBytes.status, 200);
  assert.equal(browserBytes.bytes, main.length, "Browser byte count differs from the archive");
  assert.equal(browserBytes.sha256, sha(main), "Browser digest differs from the archive");
  assert.equal(await page.locator("#root").evaluate(node => node.childElementCount) > 0, true);
  assert.deepEqual(errors, [], "Compiled module produced a page error");
  await page.screenshot({ path: path.join(output, "login.png") });
  const report = {
    status: "PASS",
    evidenceType: "Exact pinned archive and signed gateway over real loopback HTTP in Chromium; no mocked JavaScript",
    candidateManifestSha256: expectedManifest,
    scope: "Local startup/delivery qualification only; not live Google proxy, API, identity or database acceptance",
    mainPath,
    mainBytes: main.length,
    mainSha256: sha(main),
    browserBytes,
    loginFormRendered: true,
    elapsedMs: Date.now() - started,
    pageErrors: errors,
    blockedExternalHosts: [...external].sort(),
    liveVmAcceptance: false,
    liveDataTransferred: false,
  };
  fs.writeFileSync(path.join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
} finally {
  await context?.close();
  await browser?.close();
  if (server && server.exitCode === null) {
    const exited = new Promise(resolve => server.once("exit", resolve));
    server.kill("SIGTERM");
    await exited;
  }
  fs.rmSync(extracted, { recursive: true, force: true });
}
