// Isolated, synthetic browser checks. Never signs in or contacts recruiting APIs.
// Run: node --test artifacts/mockup-sandbox/src/components/mockups/jacob-talent/verify-preview.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

test("Jacob Talent Scout isolated preview routes, roles, onboarding and mobile navigation", { timeout: 45000 }, async t => {
  const profile = await mkdtemp(join(tmpdir(), "jacob-talent-preview-"));
  const chrome = spawn("/repl/tools/bin/chromium", [
    "--headless", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
    "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let socket;
  let timeout;
  const requests = [];
  const failures = [];
  const exceptions = [];
  try {
    const address = await new Promise((resolve, reject) => {
      let stderr = "";
      timeout = setTimeout(() => reject(Error("Diagnostic browser did not start")), 15000);
      chrome.once("error", reject);
      chrome.stderr.on("data", data => {
        stderr += data.toString();
        const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (match) { clearTimeout(timeout); resolve(match[1]); }
      });
    });
    socket = new WebSocket(address);
    await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
    let id = 0;
    const pending = new Map();
    socket.addEventListener("message", event => {
      const message = JSON.parse(String(event.data));
      if (message.id) {
        const callback = pending.get(message.id);
        if (callback) {
          pending.delete(message.id);
          message.error ? callback.reject(Error(message.error.message)) : callback.resolve(message.result);
        }
      }
      if (message.method === "Network.requestWillBeSent") {
        const { request, type } = message.params;
        if (["Fetch", "XHR"].includes(type) || request.method !== "GET") requests.push({ type, method: request.method, pathname: new URL(request.url).pathname });
      }
      if (message.method === "Network.responseReceived" && message.params.response.status >= 400) failures.push(new URL(message.params.response.url).pathname);
      if (message.method === "Runtime.exceptionThrown") exceptions.push(message.params.exceptionDetails.text);
    });
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      pending.set(++id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const command = (method, params) => send(method, params, sessionId);
    await command("Page.enable");
    await command("Runtime.enable");
    await command("Network.enable");
    const evaluate = async expression => {
      const result = await command("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    };
    const until = async expression => {
      for (let attempt = 0; attempt < 60; attempt++) {
        if (await evaluate(expression)) return;
        await delay(100);
      }
      throw Error(`Preview condition timed out: ${expression}`);
    };
    const nav = async label => {
      assert.equal(await evaluate(`(() => { const b = [...document.querySelectorAll('.jacob-nav button')].find(b => b.textContent.trim() === ${JSON.stringify(label)}); b?.click(); return !!b; })()`), true, `Missing destination ${label}`);
      await delay(40);
    };
    await command("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await command("Page.navigate", { url: "http://127.0.0.1:80/__mockup/preview/jacob-talent/Jacob" });
    await until("!!document.querySelector('.jacob-shell') && !!document.querySelector('.jacob-art')?.complete");

    await t.test("preview loads approved artwork and honest unavailable states", async () => {
      assert.equal(await evaluate("document.querySelector('.jacob-art').naturalWidth > 0"), true);
      assert.equal(await evaluate("document.body.textContent.includes('Connections unavailable in preview')"), true);
      assert.equal(await evaluate("document.querySelectorAll('.guide-list input:checked').length"), 0);
      assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
    });
    await t.test("all recruiter destinations remain discoverable without auto-completing onboarding", async () => {
      for (const label of ["Jobs", "Scouts", "Resume Vault", "Staffed", "Mood Boards", "Presentation Packs", "Draft Reviews", "Calls", "Pipeline", "Learning", "Scorecard", "Sources", "Lead Finder"]) {
        await nav(label);
        assert.equal(await evaluate("document.querySelector('.destination-title h1')?.textContent"), label);
      }
      await nav("Morning Brief");
      assert.equal(await evaluate("document.querySelectorAll('.guide-list input:checked').length"), 0);
      await evaluate("document.querySelector('.guide-list input').click()");
      await until("document.querySelectorAll('.guide-list input:checked').length === 1");
      await nav("Jobs");
      await nav("Morning Brief");
      assert.equal(await evaluate("document.querySelectorAll('.guide-list input:checked').length"), 1);
    });
    await t.test("preview-role controls never leave admin destinations active after hiding admin tools", async () => {
      assert.equal(await evaluate("document.body.textContent.includes('AI Risk Register')"), false);
      await evaluate("document.querySelector('[role=switch]').click()");
      await until("document.querySelector('[role=switch]').getAttribute('aria-checked') === 'true'");
      for (const label of ["Readiness", "Compliance", "SpiderClaw AI", "SpiderClaw Operations", "SpiderClaw Posture", "SpiderClaw Pipeline", "SpiderClaw Deployment", "AI Risk Register"]) await nav(label);
      await evaluate("document.querySelector('[role=switch]').click()");
      await until("!!document.querySelector('.morning-view')");
      assert.equal(await evaluate("document.body.textContent.includes('AI Risk Register')"), false);
    });
    await t.test("search, notices and phone navigation work without horizontal overflow", async () => {
      await evaluate("document.querySelector('[aria-label=\"Preview notices\"]').click()");
      await until("document.querySelector('[role=status]')?.textContent.includes('No live notifications')");
      await evaluate("document.querySelector('[aria-label=\"Dismiss notice\"]').click()");
      await until("!document.querySelector('[role=status]')");
      await command("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
      assert.equal(await evaluate("getComputedStyle(document.querySelector('.jacob-sidebar')).visibility"), "hidden");
      await evaluate("document.querySelector('[aria-label=\"Open navigation\"]').click()");
      await until("document.querySelector('.jacob-mobile-head button[aria-expanded]')?.getAttribute('aria-expanded') === 'true'");
      assert.equal(await evaluate("getComputedStyle(document.querySelector('.jacob-sidebar')).visibility"), "visible");
      await evaluate("(() => { const input = document.querySelector('[aria-label=\"Find a tool\"]'); const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; setter.call(input, 'Scorecard'); input.dispatchEvent(new Event('input', {bubbles:true})); })()");
      await until("document.querySelectorAll('.jacob-nav-item').length === 1");
      await nav("Scorecard");
      assert.equal(await evaluate("getComputedStyle(document.querySelector('.jacob-sidebar')).visibility"), "hidden");
      assert.equal(await evaluate("document.querySelector('.destination-title h1')?.textContent"), "Scorecard");
      await evaluate("document.querySelector('[aria-label=\"Open navigation\"]').click()");
      await command("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await until("getComputedStyle(document.querySelector('.jacob-sidebar')).visibility === 'hidden'");
      assert.equal(await evaluate("document.activeElement?.getAttribute('aria-label')"), "Open navigation");
    });
    await t.test("no recruiting requests, runtime exceptions or broken first-party preview assets", () => {
      assert.deepEqual(requests, []);
      assert.deepEqual(exceptions, []);
      assert.deepEqual(failures.filter(path => path !== "/favicon.ico"), []);
    });
  } finally {
    clearTimeout(timeout);
    socket?.close();
    chrome.kill("SIGKILL");
    await new Promise(resolve => chrome.exitCode !== null || chrome.signalCode !== null ? resolve() : chrome.once("exit", resolve));
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  }
});
