import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const readerScript = readFileSync(new URL("../src-renderer/spiderclaw-connect.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
test("native reader controls expose remote approval and recovery without credential fields", async () => {
  const dom = new JSDOM(html, { runScripts: "outside-only" });
  let remote = 0, revoke = 0;
  dom.window.lsoaAgent = {
    pairRemoteSpiderClawReader: async () => { remote++; return { kind: "sign-in-needed" }; },
    revokeRemoteSpiderClawReaders: async () => { revoke++; return { kind: "remote-revoked" }; },
  };
  dom.window.eval(readerScript);
  const doc = dom.window.document;
  assert.equal(remote, 0);
  doc.getElementById("spiderclaw-connect-remote").click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(remote, 1);
  assert.match(doc.getElementById("spiderclaw-connect-status").textContent, /Sign in to the selected Hub/);
  doc.getElementById("spiderclaw-revoke-remote").click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(revoke, 1);
  assert.match(doc.getElementById("spiderclaw-connect-status").textContent, /pending challenges.*revoked/);
  dom.window.close();
});

test("the dashboard attributes remote observations to the approved Hub, not this computer", async () => {
  const dashboard = readFileSync(new URL("../src-renderer/spiderclaw-dashboard.html", import.meta.url), "utf8");
  const script = readFileSync(new URL("../src-renderer/spiderclaw-dashboard.js", import.meta.url), "utf8");
  const dom = new JSDOM(dashboard, { runScripts: "outside-only" });
  dom.window.spiderClawDashboard = { readLatest: async () => ({
    kind: "observation", sourceScope: "approved-remote-hub-only", api: "https://fixture.invalid/api", hubId: "fixture-hub",
    checkedAt: new Date().toISOString(), status: "observed",
    signals: { dns: "not-checked", connection: "not-checked", tls: "not-checked", health: "passed" },
  }) };
  dom.window.eval(script);
  dom.window.document.getElementById("read-latest").click();
  await new Promise(resolve => setImmediate(resolve));
  const detail = dom.window.document.getElementById("observation-detail").textContent;
  assert.match(detail, /approved remote Hub fixture-hub at https:\/\/fixture.invalid\/api/);
  assert.doesNotMatch(detail, /Source: local/);
  assert.match(detail, /not a signed receipt/);
  dom.window.close();
});
