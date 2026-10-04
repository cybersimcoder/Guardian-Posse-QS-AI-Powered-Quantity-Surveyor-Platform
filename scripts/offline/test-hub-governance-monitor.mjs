import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { buildMonitor } from "./build-hub-governance-monitor.mjs";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-hub-monitor-test-"));
let core, checkSnapshot, canonical;
before(async () => {
  await buildMonitor(path.join(root, "build"));
  core = await import(pathToFileURL(path.join(root, "build/monitor-core.mjs")));
  ({ checkGovernanceSnapshot: checkSnapshot } = await import(pathToFileURL(path.join(root, "build/snapshot-verifier.mjs"))));
  canonical = value => value === null || typeof value !== "object" ? JSON.stringify(value) :
    Array.isArray(value) ? `[${value.map(canonical).join(",")}]` :
      `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
});
after(() => fs.rmSync(root, { recursive: true, force: true }));
const owner = "00000000-0000-4000-8000-000000000001";
const local = { mode: "offline", apiBase: "http://127.0.0.1:18080", projectId: 7, localOwnerId: owner,
  credential: { service: "fixture-local-session", account: "fixture-account" } };
const online = { mode: "online", apiBase: "https://example.test", projectId: 8,
  credential: { service: "fixture-online-session", account: "fixture-account" } };
const config = targets => ({ schema: "gp.hub.governance-monitor-config.v1", intervalSeconds: 30, targets });
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
const cloudEvidence = (projectId = 8) => ({ exportFormat: "guardian-governor-v1", projectId,
  proposals: [], approvals: [], receipts: [], chainHead: "0".repeat(64), disclaimer: "fixture" });
function localEvidence() {
  const r = { id: 1, projectId: 7, sequence: 1, eventType: "local.project.create", outcome: "recorded",
    proposalId: null, agentId: null, toolId: null, action: null, payloadHash: null, policyDigest: null,
    policyVersion: null, actor: `platform:${owner}`, detail: { identityDomain: "platform", ownerUserId: owner },
    predecessorHash: "0".repeat(64), createdAt: "2026-10-04T20:00:00.000Z" };
  const { id, ...preimage } = r;
  const receiptHash = core.digest(preimage);
  return { exportFormat: "guardian-local-governor-v1", projectId: 7, identityDomain: "platform",
    ownerUserId: owner, proposals: [], approvals: [], receipts: [{ ...r, receiptHash }],
    chainHead: receiptHash, disclaimer: "fixture" };
}
const deps = fetchImpl => ({ fetchImpl, getToken: async () => "fixture-not-a-real-token", checkSnapshot });

test("config separates loopback local ownership and explicit HTTPS online sources", () => {
  assert.equal(core.validateMonitorConfig(config([local, online])).targets.length, 2);
  for (const target of [
    { ...local, apiBase: "https://example.test" }, { ...online, apiBase: "http://example.test" },
    { ...online, apiBase: "https://example.test/elsewhere" }, { ...online, localOwnerId: owner },
    { ...local, localOwnerId: undefined }, { ...online, credential: { ...online.credential, token: "not-allowed" } },
    { ...local, apiBase: "http://127.0.0.1.evil.test" },
  ]) assert.throws(() => core.validateMonitorConfig(config([target])));
  assert.throws(() => core.validateMonitorConfig({ ...config([local]), intervalSeconds: 1 }));
  assert.throws(() => core.validateMonitorConfig(config([local, local])), /duplicate_target/);
});
test("offline verifies the active local account then complete owner-bound receipt bytes using GET only", async () => {
  const calls = [];
  const results = await core.runMonitorCycle(config([local]), deps(async (url, options) => {
    calls.push({ url, options });
    return url.endsWith("/platform/me") ? json({ user: { id: owner, active: true } }) : json(localEvidence());
  }));
  assert.equal(results[0].status, "consistent");
  assert.equal(results[0].coverage, "local-project-registration-only");
  assert.match(results[0].evidenceSha256, /^[a-f0-9]{64}$/);
  assert.ok(calls.every(({ url, options }) => url.startsWith("http://127.0.0.1:18080/api/") &&
    options.method === "GET" && options.redirect === "error" && options.credentials === "omit"));
  assert.ok(!JSON.stringify(results).includes(owner));
  assert.equal(results[0].systemChanges, "human-approval-required");
  assert.equal(results[0].nativeAcceptance, "NOT_VERIFIED");
});
test("identity mismatch makes no evidence request and never uses cloud fallback", async () => {
  let calls = 0;
  const results = await core.runMonitorCycle(config([local]), deps(async () => {
    calls++; return json({ user: { id: "different-owner", active: true } });
  }));
  assert.equal(calls, 1);
  assert.equal(results[0].reason, "local_identity_mismatch");
});
test("unavailable online source does not suppress separate offline verification", async () => {
  const results = await core.runMonitorCycle(config([online, local]), deps(async url => {
    if (url.startsWith("https:")) return json({ error: "secret-body-not-retained" }, 401);
    return url.endsWith("/platform/me") ? json({ user: { id: owner, active: true } }) : json(localEvidence());
  }));
  assert.equal(results[0].reason, "http_401");
  assert.equal(results[1].status, "consistent");
  assert.ok(!JSON.stringify(results).includes("secret-body"));
});
test("complete raw snapshot is hashed including fields beyond the parsed receipt subset", async () => {
  const first = await checkSnapshot({ ...cloudEvidence(), policies: [{ version: 1 }] }, { projectId: 8 });
  const second = await checkSnapshot({ ...cloudEvidence(), policies: [{ version: 2 }] }, { projectId: 8 });
  assert.notEqual(first.assurance.evidenceSha256, second.assurance.evidenceSha256);
  assert.equal(first.assurance.status, "empty");
  assert.equal(first.assurance.evidenceSha256, core.digest({ ...cloudEvidence(), policies: [{ version: 1 }] }));
});
test("tampered chain is invalid and cross-project/namespace exports are refused", async () => {
  const evidence = localEvidence();
  const bad = await checkSnapshot({ ...evidence, receipts: [{ ...evidence.receipts[0], outcome: "recorded",
    detail: { ...evidence.receipts[0].detail, modified: true } }] }, { projectId: 7, localOwnerId: owner });
  assert.equal(bad.assurance.status, "invalid");
  await assert.rejects(() => checkSnapshot(evidence, { projectId: 7 }));
  await assert.rejects(() => checkSnapshot(cloudEvidence(9), { projectId: 8 }));
});
test("HTML, oversized responses, failed credentials and redirected fetches cannot become successful checks", async () => {
  for (const fetchImpl of [
    async () => new Response("<html>login</html>", { headers: { "content-type": "text/html" } }),
    async () => json({ padding: "x".repeat(4 * 1024 * 1024) }),
    async () => { throw Error("secret transport message"); },
  ]) {
    const results = await core.runMonitorCycle(config([online]), deps(fetchImpl));
    assert.equal(results[0].status, "unavailable");
    assert.equal(results[0].evidenceSha256, null);
    assert.ok(!JSON.stringify(results).includes("secret transport"));
  }
  let called = false;
  const results = await core.runMonitorCycle(config([online]), { ...deps(async () => {
    called = true; return json(cloudEvidence());
  }), getToken: async () => "" });
  assert.equal(called, false);
  assert.equal(results[0].reason, "credential_unavailable");
});
test("monitor journal is private, chained, append-only and refuses existing or unsafe destinations", () => {
  const directory = path.join(root, "journal");
  fs.mkdirSync(directory, { mode: 0o700 });
  const journal = core.openMonitorJournal(directory, core.digest(config([local])));
  const first = journal.append([{ status: "unavailable", evidenceSha256: null }]);
  const second = journal.append([{ status: "empty", evidenceSha256: "1".repeat(64) }]);
  journal.close();
  const lines = fs.readFileSync(path.join(directory, "checks.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
  assert.equal(lines[1].predecessorHash, first.receiptHash);
  assert.equal(lines[1].receiptHash, second.receiptHash);
  for (const { receiptHash, ...record } of lines) assert.equal(core.digest(record), receiptHash);
  assert.equal(fs.statSync(path.join(directory, "checks.jsonl")).mode & 0o077, 0);
  assert.throws(() => core.openMonitorJournal(directory, core.digest(config([local]))));
  assert.throws(() => journal.append([]), /journal_closed/);
  const publicDir = path.join(root, "unsafe");
  fs.mkdirSync(publicDir, { mode: 0o755 });
  assert.throws(() => core.openMonitorJournal(publicDir, "0".repeat(64)), /private_output/);
});
test("compiled CLI validates metadata without network/credentials and refuses cloud-host substitution", () => {
  const file = path.join(root, "config.json");
  fs.writeFileSync(file, JSON.stringify(config([local, online])), { mode: 0o600 });
  const cli = path.join(root, "build/hub-governance-monitor.mjs");
  const checked = spawnSync(process.execPath, [cli, "--check-config", "--config", file], { encoding: "utf8" });
  assert.equal(checked.status, 0, checked.stderr);
  assert.equal(JSON.parse(checked.stdout).networkAccess, "NOT_RUN");
  if (process.platform !== "darwin") {
    const output = path.join(root, "not-mac");
    const attempted = spawnSync(process.execPath, [cli, "--once", "--config", file, "--output", output], { encoding: "utf8" });
    assert.equal(attempted.status, 1);
    assert.ok(!fs.existsSync(output));
  }
  fs.chmodSync(file, 0o644);
  assert.notEqual(spawnSync(process.execPath, [cli, "--check-config", "--config", file]).status, 0);
});