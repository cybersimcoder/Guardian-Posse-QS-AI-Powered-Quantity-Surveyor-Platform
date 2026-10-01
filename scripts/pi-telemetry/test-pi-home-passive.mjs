import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const sourceDir = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pi-home-passive-test-"));
const sysNet = path.join(tmp, "sys-net");
const thermalFile = path.join(tmp, "thermal");
const ipCommand = path.join(tmp, "ip-fixture");
const neighbourFixture = path.join(tmp, "neighbours.json");

fs.mkdirSync(path.join(sysNet, "eth0"), { recursive: true });
fs.mkdirSync(path.join(sysNet, "wlan0"), { recursive: true });
fs.writeFileSync(path.join(sysNet, "eth0", "operstate"), "up\n");
fs.writeFileSync(path.join(sysNet, "wlan0", "operstate"), "down\n");
fs.mkdirSync(path.join(sysNet, "eth0", "statistics"));
fs.mkdirSync(path.join(sysNet, "wlan0", "statistics"));
fs.writeFileSync(path.join(sysNet, "eth0", "statistics", "rx_bytes"), "1024\n");
fs.writeFileSync(path.join(sysNet, "eth0", "statistics", "tx_bytes"), "2048\n");
fs.writeFileSync(path.join(sysNet, "wlan0", "statistics", "rx_bytes"), "invalid\n");
fs.writeFileSync(thermalFile, "51234\n");
const fixtureRows = Array.from({ length: 40 }, (_, index) => ({
  dst: `192.0.2.${index + 1}`,
  dev: "eth0",
  state: ["REACHABLE"],
  lladdr: "02:00:00:00:00:01",
}));
fs.writeFileSync(neighbourFixture, JSON.stringify(fixtureRows));
fs.writeFileSync(ipCommand, "#!/bin/sh\ncat \"$PI_HOME_PASSIVE_NEIGHBOURS_FIXTURE\"\n");
fs.chmodSync(ipCommand, 0o755);

process.env.PI_HOME_PASSIVE_SYS_CLASS_NET = sysNet;
process.env.PI_HOME_PASSIVE_THERMAL_FILE = thermalFile;
process.env.PI_HOME_PASSIVE_IP_COMMAND = ipCommand;
process.env.PI_HOME_PASSIVE_NEIGHBOURS_FIXTURE = neighbourFixture;
const { collect, neighbours, writeAtomic } = await import("./pi-home-passive-collector.mjs");

test("reports bounded actual host counters with validated units", () => {
  const report = collect();
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.source, "local_host_diagnostics");
  assert.ok(Number.isFinite(Date.parse(report.observedAt)));
  assert.ok(Number.isSafeInteger(report.host.uptimeSeconds));
  assert.ok(report.host.memory.totalBytes > 0);
  assert.ok(report.host.memory.freeBytes >= 0);
  assert.ok(report.host.memory.freeBytes <= report.host.memory.totalBytes);
  assert.ok(report.host.rootFilesystem.totalBytes > 0);
  assert.ok(report.host.rootFilesystem.usedPercent >= 0 && report.host.rootFilesystem.usedPercent <= 100);
  assert.equal(report.host.thermalZone0.valueC, 51.2);
  assert.deepEqual(report.host.interfaces.names, [
    { name: "eth0", operstate: "up", rxBytes: 1024, txBytes: 2048 },
    { name: "wlan0", operstate: "down", rxBytes: null, txBytes: null,
      trafficUnavailableReason: "interface_counter_unavailable" },
  ]);
  assert.equal(report.host.interfaces.trafficSource, "local_kernel_interface_counters_since_boot");
  assert.equal(report.neighbourObservation.entries.length, 32);
  assert.equal(report.neighbourObservation.truncated, true);
  assert.ok(report.neighbourObservation.entries.every((entry) =>
    entry.address && entry.interface === "eth0" && entry.state === "REACHABLE"));
  assert.equal(JSON.stringify(report).includes("lladdr"), false);
  assert.equal(report.scope.traffic, "not_measured");
  assert.equal(report.scope.hostInterfaceTraffic, "cumulative_host_only_since_boot_not_router_or_lan_traffic");
  assert.equal(report.scope.accessPointClients, "not_measured");
  assert.equal(report.scope.radioSignal, "not_measured");
  assert.equal(report.scope.routerMetrics, "not_measured");
});

test("does not invent thermal values or neighbor data when sources are unavailable", () => {
  fs.writeFileSync(thermalFile, "not-a-temperature\n");
  const previous = process.env.PI_HOME_PASSIVE_IP_COMMAND;
  process.env.PI_HOME_PASSIVE_IP_COMMAND = path.join(tmp, "missing-ip");
  const unavailable = neighbours(path.join(tmp, "missing-ip"));
  process.env.PI_HOME_PASSIVE_IP_COMMAND = previous;
  const report = collect();
  assert.equal(report.host.thermalZone0.valueC, null);
  assert.equal(report.host.thermalZone0.unavailableReason, "thermal_sensor_invalid_value");
  assert.equal(unavailable.available, false);
  assert.equal(unavailable.unavailableReason, "ip_command_unavailable");
  assert.equal(report.neighbourObservation.available, true);
});

test("diagnostics output stays in a private nonsymlink directory and file", () => {
  const outputDir = path.join(tmp, "protected-output");
  const output = path.join(outputDir, "measurements.json");
  writeAtomic(output, { schemaVersion: 1 });
  assert.equal(fs.statSync(outputDir).mode & 0o777, 0o700);
  assert.equal(fs.statSync(output).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(fs.readFileSync(output, "utf8")), { schemaVersion: 1 });

  const outside = path.join(tmp, "outside");
  fs.mkdirSync(outside, { mode: 0o700 });
  const linkedDirectory = path.join(tmp, "linked-output");
  fs.symlinkSync(outside, linkedDirectory);
  assert.throws(() => writeAtomic(path.join(linkedDirectory, "measurements.json"), {}), /unsafe diagnostics path component/);
  assert.equal(fs.existsSync(path.join(outside, "measurements.json")), false);

  const target = path.join(tmp, "untouched-target");
  fs.writeFileSync(target, "do not replace");
  const linkedReport = path.join(outputDir, "linked.json");
  fs.symlinkSync(target, linkedReport);
  assert.throws(() => writeAtomic(linkedReport, { compromised: true }), /unsafe diagnostics output file/);
  assert.equal(fs.readFileSync(target, "utf8"), "do not replace");
});

test("installer is idempotent, supports downgrade and restores state on activation failure", () => {
  const result = spawnSync("bash", [path.join(sourceDir, "test-pi-home-passive-installer.sh")], {
    encoding: "utf8",
    env: { ...process.env },
  });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));