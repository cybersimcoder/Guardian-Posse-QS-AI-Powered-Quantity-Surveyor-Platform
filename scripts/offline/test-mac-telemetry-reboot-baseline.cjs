"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), cp = require("node:child_process");
const { collect, bootObservation, processSnapshot } = require("./mac-telemetry-reboot-baseline.cjs");
const renderer = require("./render-mac-telemetry-reboot-baseline.cjs");
const uuid = "12345678-abcd-1234-abcd-123456789abc", now = 1760000100000;
const run = (file, args) => {
  assert.equal(file, "/usr/sbin/sysctl"); assert.equal(args[0], "-n");
  return args[1] === "kern.bootsessionuuid" ? uuid : "{ sec = 1760000000, usec = 0 } Thu Oct 9 2025";
};
const row = (pid, birth = "Mon Nov 9 12:00:00 2026") =>
  ({ pid, ppid: 1, uid: 501, birth, state: "S", executable: "/PRIVATE_RUNTIME/bin/bash" });
function inventory() {
  const supervisor = row(123), job = row(124);
  return { supervisors: [supervisor], agents: [{ label: "com.guardianposse.hub", loaded: true, identity: job }],
    members: new Map([[123, supervisor], [124, job]]), unknownListeners: [] };
}
test("boot observation hashes the boot identity and bounds its time without disclosing raw UUID", () => {
  const boot = bootObservation(run, now);
  assert.equal(boot.uptimeSeconds, 100);
  assert.match(boot.sessionSha256, /^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(boot).includes(uuid));
  assert.deepEqual(bootObservation(run, now), boot);
  const another = bootObservation((file, args) => args[1] === "kern.bootsessionuuid"
    ? "22345678-abcd-1234-abcd-123456789abc" : run(file, args), now);
  assert.notEqual(boot.sessionSha256, another.sessionSha256);
});
test("malformed, unavailable and future boot observations refuse without a fallback identity", () => {
  for (const value of ["", "PRIVATE_OUTPUT", "uuid=1234", uuid + "\nextra"])
    assert.throws(() => bootObservation(() => value, now), /BOOT_SESSION_UNVERIFIED/);
  for (const value of ["", "{ sec = 0, usec = 0 }", "{ sec = 1760000000, usec = 1000000 }",
    "{ sec = 9999999999, usec = 0 }", "{ sec = 1760000000, usec = 0 }\nPRIVATE_OUTPUT"])
    assert.throws(() => bootObservation((file, args) => args[1] === "kern.bootsessionuuid" ? uuid : value, now), /BOOT_TIME_UNVERIFIED/);
});
test("process identity binds owner, PID birth and boot, not PID alone, and redacts command paths", () => {
  const boot = bootObservation(run, now), first = processSnapshot(inventory(), boot, 501);
  const replacement = inventory(); replacement.members.get(123).birth = "Mon Nov 9 12:01:00 2026";
  assert.notEqual(processSnapshot(replacement, boot, 501).supervisorIdentitySha256, first.supervisorIdentitySha256);
  assert.notEqual(processSnapshot(inventory(), { ...boot, sessionSha256: "0".repeat(64) }, 501).supervisorIdentitySha256,
    first.supervisorIdentitySha256);
  assert.ok(!JSON.stringify(first).includes("PRIVATE_RUNTIME"));
  assert.ok(!JSON.stringify(first).includes("Mon Nov"));
});
test("invalid membership, zombie births, foreign owners and unowned listeners are never accepted", () => {
  const boot = bootObservation(run, now);
  for (const mutate of [
    state => { state.members.get(123).uid = 502; },
    state => { state.members.get(123).birth = ""; },
    state => { state.members.get(123).state = "Z"; },
    state => { state.members.delete(123); },
    state => { state.members.set(900, row(999)); },
    state => { state.agents[0].loaded = false; },
    state => { state.agents[0].identity = row(999); },
    state => { state.unknownListeners.push(999); },
  ]) { const state = inventory(); mutate(state); assert.throws(() => processSnapshot(state, boot, 501)); }
});
test("non-native recorder refuses before filesystem, process or network inspection", async () => {
  const original = fs.lstatSync; fs.lstatSync = () => assert.fail("filesystem accessed");
  try {
    const result = await collect({ host: { platform: "linux" }, run: () => assert.fail("command executed"),
      loadLifecycle: () => assert.fail("lifecycle loaded") });
    assert.equal(result.status, "BASELINE_NOT_CAPTURED");
    assert.equal(result.reason, "NATIVE_MAC_NODE22_NONROOT_REQUIRED");
  } finally { fs.lstatSync = original; }
});
test("handoff has exactly one copyable stdout-only phase with exact decoded bytes and valid shell syntax", () => {
  const { command } = renderer.build(), html = renderer.render();
  assert.equal((html.match(/<button /g) || []).length, 1);
  const decoded = html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1]
    .replace(/&(amp|lt|gt|quot|#39);/g, (_, key) =>
      ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[key]);
  assert.equal(command, decoded); assert.ok(renderer.instructions().includes(command));
  assert.ok(command.split("\n")[0].includes("GP_MAC_REBOOT_BASELINE_READ_ONLY"));
  assert.ok(command.split("\n")[0].includes("-u NODE_COMPILE_CACHE -u NODE_V8_COVERAGE"));
  assert.equal(cp.spawnSync("/bin/bash", ["-n"], { input: decoded }).status, 0);
  assert.ok(!command.includes('options.action: "stop"'));
});
test("actual delivered command refuses on this non-Mac host without stderr", () => {
  if (process.platform === "darwin" && process.arch === "arm64") return;
  const result = cp.spawnSync("/bin/bash", ["-c", renderer.build().command], { encoding: "utf8" });
  assert.equal(result.status, 1); assert.equal(result.stderr, "");
  assert.equal(JSON.parse(result.stdout).reason, "NATIVE_MAC_NODE22_NONROOT_REQUIRED");
});
