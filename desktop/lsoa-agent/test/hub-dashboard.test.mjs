import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const { normalizeHubDashboardUrl, openHubDashboard } = require("../dist/hub-dashboard.js");

test("dashboard uses the explicit web listener and exact route without guessing an API port", () => {
  for (const [input, expected] of [
    [" http://localhost:5173/ ", "http://localhost:5173/lsoa-dashboard"],
    ["http://127.0.0.1:18081/lsoa-dashboard/", "http://127.0.0.1:18081/lsoa-dashboard"],
    ["http://[::1]:8080/", "http://[::1]:8080/lsoa-dashboard"],
    ["https://hub.example/", "https://hub.example/lsoa-dashboard"],
  ]) assert.equal(normalizeHubDashboardUrl(input), expected);
});

test("dashboard rejects unsafe protocols, credentials, API paths and query data before any effect", async () => {
  const calls = [];
  for (const input of [
    "", undefined, {}, "not a URL", "https://hub.example/" + "a".repeat(2049),
    "javascript:alert(1)", "file:///tmp/example", "data:text/html,test", "https://hub.example/\n",
    "https://user:password@hub.example/", "https://hub.example/?token=private",
    "https://hub.example/#session", "http://192.168.1.2:8080/",
    "http://remote.example/", "https://hub.example/api", "https://hub.example/other-page",
  ]) {
    await assert.rejects(openHubDashboard(input, {
      save: async url => calls.push(["save", url]),
      open: async url => calls.push(["open", url]),
    }));
  }
  assert.deepEqual(calls, []);
});

test("explicit open saves only the web setting then invokes the external browser", async () => {
  const calls = [];
  const result = await openHubDashboard("http://localhost:18081", {
    save: async url => calls.push(["save", url]),
    open: async url => calls.push(["open", url]),
  });
  assert.deepEqual(result, { url: "http://localhost:18081/lsoa-dashboard" });
  assert.deepEqual(calls, [["save", result.url], ["open", result.url]]);
  await assert.rejects(openHubDashboard(result.url, {
    save: async () => { throw new Error("Config read-only"); },
    open: async () => assert.fail("must not open when saving fails"),
  }), /Config read-only/);
  await assert.rejects(openHubDashboard(result.url, {
    save: async () => {},
    open: async () => { throw new Error("Browser unavailable"); },
  }), /Browser unavailable/);
});

test("native IPC handler persists dashboard independently and preload forwards only its URL", async () => {
  const main = fs.readFileSync(new URL("../src-main/main.ts", import.meta.url), "utf8");
  const handler = main.match(/ipc\.handle\("agent:hub:open-dashboard", \(_event, value: unknown\) => openHubDashboard\(value, \{[\s\S]*?\n  \}\)\);/)?.[0];
  assert.ok(handler);
  const calls = [];
  let callback;
  vm.runInNewContext(handler.replace("value: unknown", "value"), {
    ipc: { handle: (channel, fn) => { assert.equal(channel, "agent:hub:open-dashboard"); callback = fn; } },
    openHubDashboard,
    writeConfigValue: async (key, value) => calls.push(["config", key, value]),
    shell: { openExternal: async url => calls.push(["browser", url]) },
  });
  await callback({}, "http://localhost:18081/");
  assert.deepEqual(calls, [
    ["config", "GP_HUB_DASHBOARD_URL", "http://localhost:18081/lsoa-dashboard"],
    ["browser", "http://localhost:18081/lsoa-dashboard"],
  ]);
  const preload = fs.readFileSync(new URL("../src-main/preload.ts", import.meta.url), "utf8");
  assert.match(preload, /openHubDashboard: \(url: string\) => ipcRenderer\.invoke\("agent:hub:open-dashboard", url\)/);
  assert.match(main, /hubDashboardUrl: values\.GP_HUB_DASHBOARD_URL \|\| ""/);
  assert.match(main, /hubDashboardUrl: config\.hubDashboardUrl/);
});
