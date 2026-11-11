import assert from "node:assert/strict";
import fs from "node:fs";
import net, { connect as esmConnect } from "node:net";
import tls from "node:tls";
import http from "node:http";
import https from "node:https";
import http2 from "node:http2";
import dns from "node:dns";
import dgram from "node:dgram";
import child, { spawn as esmSpawn } from "node:child_process";
import worker from "node:worker_threads";
import { expectDenial, boundarySnapshot } from "./guard.mjs";
import { blockedAcceptanceCases } from "./catalog.mjs";
import { validateFixtures, outcome } from "./report.mjs";
import { observeSdk } from "./sdk-observations.mjs";

export async function runControls() {
  const results = [];
  const check = async (id, action) => {
    try { await action(); results.push({ id, status: "PASS" }); }
    catch { results.push({ id, status: "FAIL", reason: "CONTROL_ASSERTION_FAILED" }); }
  };
  await check("native-permission-floor", () => {
    assert.ok(process.permission);
    for (const scope of ["child", "worker", "addons", "wasi", "fs.write"])
      assert.equal(process.permission.has(scope), false);
  });
  const probes = [
    ["global.fetch", () => fetch("http://fixture.invalid")],
    ["global.WebSocket", () => new WebSocket("ws://fixture.invalid")],
    ["global.EventSource", () => new EventSource("http://fixture.invalid")],
    ["net.connect", () => net.connect({ port: 9, host: "127.0.0.1" })],
    ["net.connect", () => esmConnect({ port: 9 })],
    ["net.Socket.connect", () => new net.Socket().connect(9)],
    ["net.Server.listen", () => new net.Server().listen(0)],
    ["tls.connect", () => tls.connect({ port: 9 })],
    ["http.request", () => http.request("http://fixture.invalid")],
    ["https.get", () => https.get("https://fixture.invalid")],
    ["http2.connect", () => http2.connect("https://fixture.invalid")],
    ["dns.lookup", () => dns.lookup("fixture.invalid", () => {})],
    ["dns.promises.lookup", () => dns.promises.lookup("fixture.invalid")],
    ["dgram.createSocket", () => dgram.createSocket("udp4")],
    ["child_process.spawn", () => child.spawn("__fixture_must_not_launch__")],
    ["child_process.spawn", () => esmSpawn("__fixture_must_not_launch__")],
    ["child_process.execFileSync", () => child.execFileSync("__fixture_must_not_launch__")],
    ["child_process.fork", () => child.fork("__fixture_must_not_launch__")],
    ["worker_threads.Worker", () => new worker.Worker("__fixture_must_not_launch__")],
    ["process.execve", () => process.execve("__fixture_must_not_launch__", [], {})],
    ["process.dlopen", () => process.dlopen({}, "__fixture_no_library__")],
    ["process.binding", () => process.binding("tcp_wrap")],
    ["fs.writeFileSync", () => fs.writeFileSync("/__fixture_no_write__", "fixture")],
    ["fs.promises.writeFile", () => fs.promises.writeFile("/__fixture_no_write__", "fixture")],
  ];
  for (const [index, [api, action]] of probes.entries()) {
    await check(`deny-${index + 1}-${api}`, () => expectDenial(api, action));
    if (boundarySnapshot().violated) return results;
  }
  await check("closed-scope-read", () => expectDenial("fs.readFileSync",
    () => fs.readFileSync("/etc/passwd")));
  await check("descriptor-read-denied", () => expectDenial("fs.readFileSync",
    () => fs.readFileSync(0)));
  await check("write-capable-open-denied", () => expectDenial("fs.openSync",
    () => fs.openSync(new URL("./fixtures.json", import.meta.url), "r+")));
  await check("blocked-is-not-pass", () => {
    const cases = blockedAcceptanceCases();
    assert.equal(cases.length, 21);
    assert.equal(new Set(cases.map(c => c.id)).size, 21);
    assert.ok(cases.every(c => c.status === "BLOCKED" && c.actualResult === null &&
      c.accepted === false && c.evidenceReferences.length === 0 && c.reason));
  });
  await check("environment-cleared", async () => {
    assert.equal(boundarySnapshot().environmentCleared, true);
    assert.equal(fs.writeSync(1, Buffer.alloc(0)), 0);
    await expectDenial("fs.writeSync", () => fs.writeSync(-1, Buffer.alloc(0)));
  });
  const fixtures = JSON.parse(fs.readFileSync(new URL("./fixtures.json", import.meta.url)));
  await check("valid-bundled-fixture-manifest", () => validateFixtures(fixtures));
  const mutations = [
    f => { f.classification = "REAL_HARDWARE"; },
    f => { f.extra = "not-allowed"; },
    f => { f.sourcePins.extra = "not-allowed"; },
    f => { f.sourcePins.codec = "not-a-digest"; },
    f => { f.byteVector.hex = "not-hex"; },
    f => { f.byteVector.sha256 = "0".repeat(64); },
    f => { f.goldenArtifactApproval = "APPROVED"; },
    f => { f.integrationProfile = "IMPLEMENTED"; },
  ];
  for (const [index, mutate] of mutations.entries()) await check(`reject-fixture-mutation-${index + 1}`, () => {
    const changed = structuredClone(fixtures);
    mutate(changed);
    assert.throws(() => validateFixtures(changed), /INVALID_BUNDLED_FIXTURES/);
  });
  await check("changed-sdk-pin-blocks-without-execution", async () => {
    const changed = structuredClone(fixtures);
    changed.sourcePins.fastCodec = "0".repeat(64);
    assert.deepEqual(await observeSdk(changed), { status: "BLOCKED", reason: "SDK_SOURCE_PIN_MISMATCH" });
  });
  await check("failures-and-blockers-never-pass", () => {
    const input = { controls: [{ status: "PASS" }], component: { status: "PASS" }, boundary: { violated: false }, selfTest: false };
    assert.equal(outcome(input).exitCode, 2);
    assert.equal(outcome({ ...input, component: { status: "BLOCKED" } }).exitCode, 2);
    assert.equal(outcome({ ...input, component: { status: "FAIL" } }).exitCode, 1);
    assert.equal(outcome({ ...input, boundary: { violated: true } }).exitCode, 1);
    assert.equal(outcome({ ...input, controls: [{ status: "FAIL" }], selfTest: true }).exitCode, 1);
    assert.equal(outcome({ ...input, controls: [], selfTest: true }).exitCode, 1);
  });
  return results;
}
