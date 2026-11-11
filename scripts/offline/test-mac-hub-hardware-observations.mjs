import { test } from "node:test";
import assert from "node:assert/strict";
import { collectSecurity } from "./collect-mac-hub-security.mjs";

function fixture({ arm = "1", model = "Mac14,2", profile, failed = false } = {}) {
  const calls = [];
  const run = (bin, args, options) => {
    calls.push([bin, args]);
    assert.equal(options.timeout, 5000);
    assert.equal(options.maxBuffer, 131072);
    const value = args[1] === "hw.model" ? model : args[1] === "hw.optional.arm64" ? arm :
      bin === "/usr/sbin/system_profiler" ? profile : "";
    return { status: failed ? 1 : 0, stdout: value ?? "", stderr: "PRIVATE_STDERR" };
  };
  return { calls, run };
}
test("hardware observations are opt-in and do not change legacy native command scope", () => {
  const f = fixture();
  const report = collectSecurity({ platform: "darwin", uid: 501, run: f.run });
  assert.equal(report.hardwareRoot.collection, "NOT_REQUESTED");
  assert.equal(f.calls.some(([bin]) => bin.includes("sysctl") || bin.includes("system_profiler")), false);
});
test("reported Apple silicon never qualifies secure boot, owner identity or key custody", () => {
  const f = fixture();
  const report = collectSecurity({ platform: "darwin", uid: 501, run: f.run, includeHardwareObservations: true });
  assert.equal(report.hardwareRoot.reportedFamily, "APPLE_SILICON_REPORTED");
  assert.equal(report.hardwareRoot.reportedModel, "Mac14,2");
  assert.equal(report.hardwareRoot.secureBootPolicy, "UNVERIFIED");
  assert.equal(report.hardwareRoot.ownerBoundIdentity, "UNVERIFIED");
  assert.equal(report.hardwareRoot.hardwareBackedSigningKey, "UNVERIFIED");
  assert.equal(report.hardwareRoot.acceptance, "NOT_READY");
  assert.equal(report.productionReady, false);
  assert.equal(f.calls.some(([bin]) => bin.includes("system_profiler")), false);
});
test("Intel T2 observation retains no serial, UUID or raw profiler payload", () => {
  const f = fixture({ arm: "0", model: "MacBookPro15,1",
    profile: JSON.stringify({ SPiBridgeDataType: [{ ibridge_model_name: "Apple T2 Security Chip",
      ibridge_serial_number: "PRIVATE_SERIAL", hardware_uuid: "PRIVATE_UUID" }] }) });
  const report = collectSecurity({ platform: "darwin", uid: 501, run: f.run, includeHardwareObservations: true });
  assert.equal(report.hardwareRoot.reportedFamily, "INTEL_T2_REPORTED");
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE_SERIAL|PRIVATE_UUID|PRIVATE_STDERR|ibridge_serial_number/);
});
test("missing, failed and malformed observations stay unknown", () => {
  for (const options of [{ failed: true }, { arm: "", model: "" }, { arm: "0", profile: "PRIVATE_INVALID_JSON" }]) {
    const f = fixture(options);
    const report = collectSecurity({ platform: "darwin", uid: 501, run: f.run, includeHardwareObservations: true });
    assert.equal(report.hardwareRoot.reportedFamily, "UNKNOWN");
    assert.doesNotMatch(JSON.stringify(report), /PRIVATE_INVALID_JSON|PRIVATE_STDERR/);
    assert.equal(report.hardwareRoot.acceptance, "NOT_READY");
  }
});
test("unrecognized model output is not retained or treated as hardware identity", () => {
  const f = fixture({ model: "SERIAL=PRIVATE_SERIAL; UUID=PRIVATE_UUID", arm: "unexpected" });
  const report = collectSecurity({ platform: "darwin", uid: 501, run: f.run, includeHardwareObservations: true });
  assert.equal(report.hardwareRoot.reportedModel, null);
  assert.equal(report.hardwareRoot.reportedFamily, "UNKNOWN");
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE_SERIAL|PRIVATE_UUID/);
});
test("cloud execution runs no native probes and cannot qualify the Mac", () => {
  let calls = 0;
  const report = collectSecurity({ platform: "linux", uid: 1000, includeHardwareObservations: true,
    run() { calls++; throw new Error("must not execute"); } });
  assert.equal(calls, 0);
  assert.equal(report.hardwareRoot.collection, "UNSUPPORTED_HOST");
  assert.equal(report.hardwareRoot.reportedFamily, "UNKNOWN");
  assert.equal(report.baselinePassed, false);
  assert.equal(report.productionReady, false);
});
