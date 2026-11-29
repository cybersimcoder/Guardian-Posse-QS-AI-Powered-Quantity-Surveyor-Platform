import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { normalizeHubDashboardUrl, openHubDashboard } from "../dist/hub-dashboard.js";

test("opens the web dashboard without adopting API or session settings", async () => {
  const calls = [];
  const result = await openHubDashboard("http://localhost:8080/", {
    save: async url => calls.push(["save", url]),
    open: async url => calls.push(["open", url]),
  });
  assert.equal(result.url, "http://localhost:8080/lsoa-dashboard");
  assert.deepEqual(calls, [
    ["save", result.url], ["open", result.url],
  ]);
  assert.equal(normalizeHubDashboardUrl("https://hub.example/lsoa-dashboard/"), "https://hub.example/lsoa-dashboard");
});
test("rejects remote plaintext, credentials, queries, fragments and API URLs", () => {
  for (const value of [null, "", "javascript:alert(1)", "http://hub.example", "https://a:b@hub.example",
    "https://hub.example?token=x", "https://hub.example/#fragment", "http://localhost:18080/api",
    "http://localhost:8080/another", "https://hub.example/\n"]) {
    assert.throws(() => normalizeHubDashboardUrl(value));
  }
});
test("save failures do not open a browser and browser failures stay errors", async () => {
  let opened = false;
  await assert.rejects(openHubDashboard("https://hub.example", {
    save: async () => { throw Error("SAVE_FAILED"); },
    open: async () => { opened = true; },
  }), /SAVE_FAILED/);
  assert.equal(opened, false);
  await assert.rejects(openHubDashboard("https://hub.example", {
    save: async () => {}, open: async () => { throw Error("OPEN_FAILED"); },
  }), /OPEN_FAILED/);
});
test("the registered handler writes only the distinct dashboard configuration", () => {
  const main = readFileSync(new URL("../src-main/main.ts", import.meta.url), "utf8");
  const handler = main.match(/ipc\.handle\("agent:hub:open-dashboard"[\s\S]*?\n  \}\)\);/);
  assert.ok(handler);
  assert.match(handler[0], /writeConfigValue\("GP_HUB_DASHBOARD_URL", url\)/);
  assert.doesNotMatch(handler[0], /"GP_HUB_URL"|"GP_HUB_ENABLED"|connectHub|disconnectHub|enroll/);
  assert.match(readFileSync(new URL("../src-main/preload.ts", import.meta.url), "utf8"),
    /openHubDashboard: \(url: string\) => ipcRenderer\.invoke\("agent:hub:open-dashboard", url\)/);
});
