import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "pi-calculator-host-"));
const directory = path.join(root, "passive");
const reportFile = path.join(directory, "measurements.json");
fs.mkdirSync(directory, { mode: 0o700 });
process.env.NODE_ENV = "test";
process.env.PI_FLEET_HOST_REPORT = reportFile;
const { enableTestOwnerOverride, readHostDiagnostics } = await import("./pi-fleet-agent.mjs");
enableTestOwnerOverride();
const now = Date.now();
const report = {
  schemaVersion: 1, source: "local_host_diagnostics",
  observedAt: new Date(now).toISOString(),
  host: {
    uptimeSeconds: 100,
    memory: { totalBytes: 1000, freeBytes: 250 },
    rootFilesystem: { totalBytes: 2000, availableBytes: 500 },
    thermalZone0: { valueC: null },
    interfaces: { available: true, trafficSource: "local_kernel_interface_counters_since_boot",
      names: [{ name: "eth0", rxBytes: 10, txBytes: 20 }] },
  },
  neighbourObservation: { entries: [{ ip: "192.0.2.1" }] },
};
const write = value => {
  fs.writeFileSync(reportFile, JSON.stringify(value), { mode: 0o600 });
  fs.chmodSync(reportFile, 0o600);
};
try {
  write(report);
  const valid = readHostDiagnostics(now);
  assert.equal(valid.hostDiagnostics.host.memory.totalBytes, 1000);
  assert.equal(valid.hostDiagnostics.neighbourObservation, undefined);
  assert.equal(JSON.stringify(valid).includes("192.0.2.1"), false);
  write({ ...report, observedAt: new Date(now - 11 * 60_000).toISOString() });
  assert.equal(readHostDiagnostics(now).hostDiagnosticsStatus, "invalid_or_stale_report");
  write({ ...report, host: { ...report.host, memory: { totalBytes: 1000, freeBytes: 2000 } } });
  assert.equal(readHostDiagnostics(now).hostDiagnosticsStatus, "invalid_or_stale_report");
  write(report);
  fs.chmodSync(reportFile, 0o644);
  assert.equal(readHostDiagnostics(now).hostDiagnosticsStatus, "unsafe_report_file");
  fs.chmodSync(reportFile, 0o600);
  fs.unlinkSync(reportFile);
  fs.symlinkSync(path.join(root, "other.json"), reportFile);
  assert.equal(readHostDiagnostics(now).hostDiagnosticsStatus, "unsafe_report_file");
  fs.unlinkSync(reportFile);
  write({ ...report, host: { ...report.host, interfaces: { available: false } } });
  assert.deepEqual(readHostDiagnostics(now).hostDiagnostics.host.interfaces, { available: false });
  process.stdout.write("Pi calculator host transport guards passed\n");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}