#!/usr/bin/env node
// Real-browser qualification against disposable local state, never an installed Pi.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const require = createRequire(new URL("../package.json", import.meta.url));
const { chromium } = require("playwright");
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "pi-browser-qualification-"));
const root = path.join(temporary, "state");
const config = path.join(temporary, "agent.json");
fs.mkdirSync(path.join(root, "spool"), { recursive: true, mode: 0o700 });
fs.chmodSync(root, 0o700);
process.env.NODE_ENV = "test";
process.env.PI_FLEET_ROOT = root;
process.env.PI_FLEET_CONFIG = config;
const agent = await import("./pi-fleet-agent.mjs?browser-qualification");
agent.enableTestOwnerOverride();
const writeConfig = role => fs.writeFileSync(config, JSON.stringify({
  nodeId: `fixture-${role}`, role, label: "Disposable browser fixture",
  apiBaseUrl: "https://hub.fixture.invalid", enrolled: false,
  ticket: "DO_NOT_RENDER_CONFIG_CREDENTIAL",
}), { mode: 0o600 });
writeConfig("sovereign");
fs.writeFileSync(path.join(root, "spool", "00000000000000000001.json"),
  '{"private":"DO_NOT_RENDER_QUEUED_PAYLOAD"}', { mode: 0o600 });
const server = agent.createLocalEvidenceServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  let executablePath = process.env.CHROMIUM_PATH;
  if (!executablePath) {
    for (const name of ["chromium", "chromium-browser", "google-chrome"]) {
      try { executablePath = execFileSync("which", [name], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); break; } catch {}
    }
  }
  browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage({ viewport: { width: 1100, height: 850 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.clock.install();
  let failing = false, reads = 0;
  await page.route("**/api/status", async route => {
    reads++;
    if (failing) await route.fulfill({ status: 503, body: '{"error":"unavailable"}' });
    else await route.continue();
  });
  const url = `http://127.0.0.1:${server.address().port}/`;
  await page.goto(url);
  const banner = page.locator("#refresh-status");
  const waitText = text => page.waitForFunction(
    expected => document.querySelector("#refresh-status")?.textContent.includes(expected), text);
  await waitText("Local status read:");
  assert.match(await page.locator("#evidence").innerText(), /fixture-sovereign/);
  let body = await page.locator("body").innerText();
  for (const privateValue of [temporary, "DO_NOT_RENDER_CONFIG_CREDENTIAL", "DO_NOT_RENDER_QUEUED_PAYLOAD"]) {
    assert.ok(!body.includes(privateValue), "private source state never renders");
  }
  const before = reads;
  await page.clock.fastForward(5100);
  await page.waitForFunction(() => !document.querySelector("#refresh").disabled);
  assert.ok(reads > before, "automatic refresh makes a new request");
  failing = true;
  await page.clock.fastForward(5100);
  await waitText("not current evidence");
  assert.match(await page.locator("#evidence").innerText(), /fixture-sovereign/);
  failing = false;
  writeConfig("pentest");
  await page.getByRole("button", { name: "Refresh now" }).click();
  await waitText("Local status read:");
  assert.match(await page.locator("#evidence").innerText(), /fixture-pentest/);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  const hiddenReads = reads;
  await page.clock.fastForward(15000);
  assert.equal(reads, hiddenReads, "hidden page stops polling");
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await page.waitForFunction(() => !document.querySelector("#refresh").disabled);
  assert.ok(reads > hiddenReads, "restored page resumes polling");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    "narrow view has no horizontal page overflow");
  assert.equal(await page.locator("img,iframe").count(), 0);
  assert.deepEqual(errors, []);
  fs.mkdirSync("generated-artifacts", { recursive: true });
  await page.screenshot({ path: "generated-artifacts/pi-local-evidence-mobile.jpg", fullPage: true });
  console.log(JSON.stringify({
    status: "PASS", browser: await browser.version(), scope: "disposable Linux fixture, not physical Pi acceptance",
    checks: ["automatic refresh", "stale retained snapshot", "manual recovery", "both role fixtures",
      "page lifecycle resume", "mobile overflow", "private-data exclusion", "no browser script errors"],
    screenshot: "generated-artifacts/pi-local-evidence-mobile.jpg",
  }, null, 2));
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(temporary, { recursive: true, force: true });
}
