#!/usr/bin/env node
// Real Chromium, compiled release archives, synthetic identity/Cloud Shell proxy.
// Never contacts Google, a real VM API or a database.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { chromium } from "../../node_modules/.pnpm/playwright@1.61.1/node_modules/playwright/index.mjs";

const release = path.resolve(process.argv[2] || "");
const missingCookie = process.argv.includes("--expect-missing-cookie");
const proxyAuthorization = process.argv.includes("--application-auth-proxy");
const gatewayTransport = process.argv.includes("--with-gateway-transport");
const authorizationNegative = proxyAuthorization && !gatewayTransport;
const negative = missingCookie || authorizationNegative;
const manifestBytes = fs.readFileSync(path.join(release, "release-manifest.json"));
const manifest = JSON.parse(manifestBytes);
const digest = raw => createHash("sha256").update(raw).digest("hex");
const output = path.resolve("generated-artifacts/cloudshell-browser-qa",
  proxyAuthorization ? (authorizationNegative ? "application-auth-negative-control" : "application-auth-candidate")
    : negative ? "old-release-negative-control" : "candidate");
fs.mkdirSync(output, { recursive: true });
const extracted = fs.mkdtempSync(path.join(os.tmpdir(), "gp-browser-transport-"));
let components = manifest.components.filter(component => component.kind === "web");
if (negative) components = components.filter(component => component.directory === "artifacts/guardian-qs");
components.sort((a, b) => b.basePath.length - a.basePath.length);
for (const component of components) {
  const archive = path.join(release, component.payload);
  const entry = manifest.files.find(file => file.path === component.payload);
  assert.equal(digest(fs.readFileSync(archive)), entry.sha256);
  component.fixtureRoot = path.join(extracted, path.basename(component.directory));
  fs.mkdirSync(component.fixtureRoot);
  // Python's data filter rejects escaping archive paths and dangerous links.
  execFileSync("python3", ["-c",
    "import sys,tarfile\nwith tarfile.open(sys.argv[1]) as a:a.extractall(sys.argv[2],filter='data')",
    archive, component.fixtureRoot]);
  if (gatewayTransport) {
    const template = path.join(release, "controls/cloudshell-gateway-template.py");
    const entry = manifest.files.find(file => file.path === "controls/cloudshell-gateway-template.py");
    assert.equal(digest(fs.readFileSync(template)), entry.sha256);
    component.fixtureHtml = execFileSync("python3", ["-B", "-c",
      "import importlib.util,sys,pathlib\ns=importlib.util.spec_from_file_location('gateway',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)\nsys.stdout.buffer.write(m.browser_html(pathlib.Path(sys.argv[2]).read_bytes()))",
      template, path.join(component.fixtureRoot, "index.html")]);
  }
}
const origin = "https://8080-cs-909785144938-default.cs-us-central1-pits.cloudshell.dev";
const user = { id: "synthetic-vm-user", email: "operator@example.test",
  name: "Synthetic operator", role: "superAdmin", active: true };
const token = "public-synthetic-platform-token";
const password = "Public-synthetic-password-123!";
const browser = await chromium.launch({ headless: true,
  executablePath: execFileSync("which", ["chromium"], { encoding: "utf8" }).trim(),
  args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width: 1200, height: 850 } });
const errors = [], external = [], results = [];
let proxyCookieRejections = 0;
let proxyAuthorizationRejections = 0;
let applicationHeaderReadbacks = 0;
await context.addCookies([{ name: "gp_cloudshell_synthetic_transport",
  value: "fixture-only", url: origin, secure: true, httpOnly: true, sameSite: "Lax" }]);
context.on("page", page => page.on("pageerror", error => errors.push(error.message)));
await context.route("**/*", async route => {
  const request = route.request(), url = new URL(request.url());
  if (url.origin !== origin) {
    external.push(url.hostname);
    await route.abort();
    return;
  }
  if (/^\/(?:api|api-server)(?:\/|$)/.test(url.pathname)) {
    if (!(request.headers().cookie || "").includes("gp_cloudshell_synthetic_transport=fixture-only")) {
      proxyCookieRejections++;
      await route.fulfill({ status: 302, headers: { location: "https://ssh.cloud.google.com/cloudshell/jwt" } });
      return;
    }
    if (proxyAuthorization && request.headers().authorization) {
      proxyAuthorizationRejections++;
      await route.fulfill({ status: 302, headers: { location: "https://ssh.cloud.google.com/cloudshell/jwt" } });
      return;
    }
    const json = (body, status = 200) => route.fulfill({
      status, contentType: "application/json", body: JSON.stringify(body),
    });
    if (url.pathname === "/api/platform/login" && request.method() === "POST") {
      const body = request.postDataJSON();
      const accepted = body.email === user.email && body.password === password;
      await json(accepted ? { token } : { error: "invalid_credentials" }, accepted ? 200 : 401);
    } else if (url.pathname === "/api/platform/me") {
      const applicationAuthorization = gatewayTransport
        ? request.headers()["x-gp-application-authorization"] : request.headers().authorization;
      const accepted = applicationAuthorization === `Bearer ${token}`;
      if (gatewayTransport && accepted) applicationHeaderReadbacks++;
      await json(accepted ? { user } : { error: "auth_required" }, accepted ? 200 : 401);
    } else {
      await json({ error: "Outside synthetic browser fixture" }, 404);
    }
    return;
  }
  const component = components.find(component =>
    component.basePath === "/" || url.pathname === component.basePath.slice(0, -1) ||
    url.pathname.startsWith(component.basePath));
  if (!component) { await route.fulfill({ status: 404, body: "No fixture app" }); return; }
  const relative = decodeURIComponent(url.pathname.slice(component.basePath.length));
  const file = request.resourceType() === "document"
    ? path.join(component.fixtureRoot, "index.html") : path.resolve(component.fixtureRoot, relative);
  if (!file.startsWith(component.fixtureRoot + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    await route.fulfill({ status: 404, body: "No fixture asset" }); return;
  }
  const contentType = file.endsWith(".js") ? "application/javascript"
    : file.endsWith(".css") ? "text/css" : file.endsWith(".html") ? "text/html" : "application/octet-stream";
  await route.fulfill({ status: 200, contentType,
    body: gatewayTransport && request.resourceType() === "document"
      ? component.fixtureHtml : fs.readFileSync(file) });
});
try {
  const page = await context.newPage();
  const qs = components.find(component => component.directory === "artifacts/guardian-qs");
  await page.goto(origin + qs.basePath);
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(negative ? password : "Wrong-synthetic-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("alert").waitFor();
  assert.equal(await page.locator('[aria-label="Private VM account"]').count(), 0);
  if (negative) {
    assert.ok(authorizationNegative ? proxyAuthorizationRejections > 0 : proxyCookieRejections > 0,
      "Negative control must reproduce the modeled proxy failure.");
    const report = { status: "EXPECTED_FAILURE_REPRODUCED",
      candidateManifestSha256: digest(manifestBytes), proxyCookieRejections, proxyAuthorizationRejections,
      scope: "old signed compiled QS bundle, synthetic cookie-protected proxy; no live Google or VM access" };
    fs.writeFileSync(path.join(output, "browser-report.json"), JSON.stringify(report, null, 2) + "\n");
    console.log(JSON.stringify(report));
  } else {
    assert.equal(proxyCookieRejections, 0, "Wrong password must reach the API, not fail at the proxy.");
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.locator('[aria-label="Private VM account"]').waitFor();
    for (const component of components) {
      await page.goto(origin + component.basePath);
      await page.locator('[aria-label="Private VM account"]').waitFor();
      await page.waitForTimeout(500);
      assert.equal(await page.getByText(
        /Application login needs configuration|Hosted sign-in is not configured|Production workspace configuration is unavailable/
      ).count(), 0, component.directory);
      results.push({ app: component.directory, verifiedSessionBanner: true });
    }
    await page.goto(origin + qs.basePath);
    await page.reload();
    await page.locator('[aria-label="Private VM account"]').waitFor();
    await page.locator('[aria-label="Private VM account"]').getByRole("button", { name: "Sign out" }).click();
    await page.getByLabel("Email", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("platform_token")), null);
    await page.evaluate(value => localStorage.setItem("platform_user", JSON.stringify(value)), user);
    await page.reload();
    await page.getByLabel("Email", { exact: true }).waitFor();
    await page.screenshot({ path: path.join(output, "desktop-login.png") });
    await page.setViewportSize({ width: 402, height: 874 });
    await page.screenshot({ path: path.join(output, "mobile-login.png") });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.equal(proxyCookieRejections, 0);
    if (proxyAuthorization) {
      assert.equal(proxyAuthorizationRejections, 0);
      assert.ok(applicationHeaderReadbacks >= 10);
    }
    assert.equal(errors.length, 0, JSON.stringify(errors));
    assert.ok(!external.some(host => host.includes("clerk")));
    assert.equal(results.length, 10);
    const report = { status: "PASS", candidateManifestSha256: digest(manifestBytes),
      scope: "compiled archives with synthetic cookie-protected proxy and VM account protocol; not live VM acceptance",
      proxyAuthorizationConflictModeled: proxyAuthorization,
      proxyAuthorizationRejections, applicationHeaderReadbacks,
      apps: results, wrongPasswordDenied: true, proxyCookieRejections,
      crossAppSession: true, reloadVerified: true, signOutVerified: true,
      cachedProfileDenied: true, mobileOverflow: false, pageErrors: errors,
      realVmLoginVerified: false, realDataImported: false };
    fs.writeFileSync(path.join(output, "browser-report.json"), JSON.stringify(report, null, 2) + "\n");
    console.log(JSON.stringify(report, null, 2));
  }
} finally {
  await context.close();
  await browser.close();
  fs.rmSync(extracted, { recursive: true, force: true });
}
