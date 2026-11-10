import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { collectSecurity } from "./collect-mac-hub-security.mjs";
import { buildReceipt } from "./installation-receipt.mjs";

const root = path.resolve(import.meta.dirname, "../..");
function fixture({ unrelated = false, firewall = "on", ac = true } = {}) {
  return (bin, args) => {
    const values = {
      "/usr/bin/fdesetup": "FileVault is On.\n",
      "/usr/bin/csrutil": "System Integrity Protection status: enabled.\n",
      "/usr/sbin/spctl": "assessments enabled\n",
      "/bin/launchctl": "state = running\n pid = 10\n",
      "/bin/ps": `10 1 node\n20 ${unrelated ? "1" : "10"} /usr/bin/caffeinate\n30 20 bash\n`,
    };
    let stdout = values[bin] ?? "";
    if (bin.endsWith("socketfilterfw")) stdout = args[0] === "--getglobalstate"
      ? firewall === "on" ? "Firewall is enabled. (State = 1)" : "Firewall is disabled. (State = 0)"
      : "Stealth mode enabled";
    if (bin.endsWith("pmset")) stdout = args.includes("batt")
      ? `Now drawing from '${ac ? "AC" : "Battery"} Power'`
      : "pid 20(caffeinate): [id] PreventUserIdleSystemSleep\npid 20(caffeinate): [id] PreventSystemSleep";
    return { status: 0, stdout };
  };
}
test("Linux/cloud runs no native tools and cannot report native security acceptance", () => {
  let count = 0;
  const r = collectSecurity({ platform: "linux", uid: 1000, run: () => { count++; } });
  assert.equal(count, 0); assert.equal(r.baselinePassed, false);
  assert.ok(Object.values(r.checks).every(v => v === "UNKNOWN"));
});
test("measured native configuration never grants release or mission authority", () => {
  const r = collectSecurity({ platform: "darwin", uid: 501, run: fixture() });
  assert.equal(r.baselinePassed, true);
  assert.equal(r.productionReady, false); assert.equal(r.missionStartReady, false);
  assert.equal(r.signature, "NOT_PROVIDED");
});
test("another process's caffeinate cannot satisfy Hub supervision", () => {
  const r = collectSecurity({ platform: "darwin", uid: 501, run: fixture({ unrelated: true }) });
  assert.equal(r.checks.hubOwnedAcSleepAssertion, "FAIL"); assert.equal(r.baselinePassed, false);
});
test("battery power and disabled firewall remain explicit failures", () => {
  const r = collectSecurity({ platform: "darwin", uid: 501, run: fixture({ ac: false, firewall: "off" }) });
  assert.equal(r.checks.acPower, "FAIL"); assert.equal(r.checks.applicationFirewall, "FAIL");
  assert.equal(r.baselinePassed, false);
});
test("timeouts, denied commands and ambiguous policy output cannot count as a pass or leak raw output", () => {
  const r = collectSecurity({ platform: "darwin", uid: 501,
    run: () => ({ status: 1, stdout: "private host information", stderr: "private credential" }) });
  assert.ok(Object.values(r.checks).every(v => v === "UNKNOWN"));
  assert.ok(!JSON.stringify(r).includes("private"));
});
test("contradictory enabled/disabled output remains unknown", () => {
  const source = fixture();
  const r = collectSecurity({ platform: "darwin", uid: 501, run: (bin, args) =>
    bin.endsWith("fdesetup") ? { status: 0, stdout: "FileVault is On.\nFileVault is Off.\n" } : source(bin, args) });
  assert.equal(r.checks.fileVault, "UNKNOWN"); assert.equal(r.baselinePassed, false);
});
for (const [stdout, expected] of [
  ["Firewall stealth mode is on\n", "PASS"],
  ["Firewall stealth mode is off\n", "FAIL"],
  ["Stealth mode enabled\n", "PASS"],
  ["Stealth mode disabled\n", "FAIL"],
  ["Firewall stealth mode is on.\r\n", "PASS"],
  ["Firewall stealth mode is on\nFirewall stealth mode is off\n", "UNKNOWN"],
  ["Stealth mode enabled\nFirewall stealth mode is off\n", "UNKNOWN"],
  ["Firewall stealth mode is only partially configured\n", "UNKNOWN"],
  ["Not true: Firewall stealth mode is on\n", "UNKNOWN"],
]) {
  test(`stealth output ${JSON.stringify(stdout)} is ${expected}`, () => {
    const source = fixture();
    const r = collectSecurity({ platform: "darwin", uid: 501, run: (bin, args) =>
      bin.endsWith("socketfilterfw") && args[0] === "--getstealthmode"
        ? { status: 0, stdout } : source(bin, args) });
    assert.equal(r.checks.firewallStealth, expected);
    assert.equal(r.baselinePassed, expected === "PASS");
    assert.equal(r.productionReady, false);
  });
}
test("failed stealth query cannot pass even with the Mac's enabled wording", () => {
  const source = fixture();
  const r = collectSecurity({ platform: "darwin", uid: 501, run: (bin, args) =>
    bin.endsWith("socketfilterfw") && args[0] === "--getstealthmode"
      ? { status: 1, stdout: "Firewall stealth mode is on\n" } : source(bin, args) });
  assert.equal(r.checks.firewallStealth, "UNKNOWN");
  assert.equal(r.baselinePassed, false);
});
test("power arguments join the existing supervisor rather than creating a competing service", () => {
  const lib = path.join(root, "scripts/offline/lib/mac-hub-power-profile.sh");
  const r = spawnSync("bash", ["-c", 'source "$1"; mac_hub_power_arguments 1; mac_hub_power_arguments 0', "_", lib],
    { encoding: "utf8" });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '    <string>/usr/bin/caffeinate</string>\n    <string>-is</string>\n');
  const s = fs.readFileSync(path.join(root, "scripts/offline/install-mac-hub.sh"), "utf8");
  assert.ok(s.indexOf("${_hub_power_arguments}") > s.indexOf("<string>${LOG_STREAM}</string>"));
  assert.ok(s.indexOf("${_hub_power_arguments}") < s.indexOf("<string>${START_SH}</string>"));
  assert.match(s, /--all-in-one\) ALL_IN_ONE=1; PRODUCTION_BASELINE=1/);
  assert.match(s, /nativeSecurity: \{ required: true/);
});
test("all-in-one receipts cannot omit or opt out of the native security requirement", () => {
  const readiness = Object.fromEntries(["api", "postgresql", "nucleusEncoder", "nucleusDecoder",
    "ollama", "model", "govRnd", "auditStorage", "webSurfaces"].map(k => [k, true]));
  const config = { readiness, componentVersions: { deploymentProfile: "all-in-one" } };
  const missing = buildReceipt(config);
  assert.equal(missing.status, "NOT_READY"); assert.equal(missing.readiness.nativeSecurity.required, true);
  const optedOut = buildReceipt({ ...config, readiness: { ...readiness, nativeSecurity: { required: false, ready: false } } });
  assert.equal(optedOut.status, "NOT_READY");
  const observed = buildReceipt({ ...config, readiness: { ...readiness, nativeSecurity: true } });
  assert.equal(observed.status, "READY"); // Synthetic availability receipt only.
  assert.equal(observed.integrity.authenticity, "not-authenticated");
});