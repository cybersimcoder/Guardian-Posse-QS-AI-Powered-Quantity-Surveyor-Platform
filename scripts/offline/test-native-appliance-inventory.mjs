import assert from "node:assert/strict";
import test from "node:test";
import { collectInventory, parseArguments } from "./collect-native-appliance-inventory.mjs";

const base = {
  platform: "linux", arch: "arm64", totalmem: 8 * 1024 ** 3,
  nodeVersion: "v22.0.0", osRelease: "fixture-kernel",
  now: () => new Date("2026-10-05T00:00:00Z"),
  readText: () => "",
  run: () => ({ ok: false, output: "" }),
};

test("Pi model is a board description, not runtime acceptance", () => {
  const report = collectInventory("pi1", {
    ...base, readText: () => "Raspberry Pi 5 Model B Rev 1.0\0",
  });
  assert.equal(report.targetHardwareMatch, "matches");
  assert.equal(report.hardware.boardModel, "Raspberry Pi 5 Model B Rev 1.0");
  assert.equal(report.hardware.memoryMiB, 8192);
  assert.equal(report.scope, "read-only-board-selection");
  assert.equal(report.tools["aarch64-none-elf-gcc"].available, false);
  assert.equal("ready" in report, false);
});

test("fallback device-tree path works without collecting node secrets", () => {
  const reads = [];
  const report = collectInventory("pi1", {
    ...base, readText: filename => {
      reads.push(filename);
      return filename === "/proc/device-tree/model" ? "Raspberry Pi 4 Model B\0" : "";
    },
  });
  assert.equal(report.targetHardwareMatch, "matches");
  assert.deepEqual(reads, ["/sys/firmware/devicetree/base/model", "/proc/device-tree/model"]);
  for (const key of ["hostname", "serial", "ip", "credentials"]) {
    assert.equal(key in report.hardware, false);
  }
});

test("missing model remains unknown rather than accepting any ARM64 Linux host", () => {
  assert.equal(collectInventory("pi1", base).targetHardwareMatch, "unknown");
});

test("an x64 cloud process cannot stand in for Pi 1", () => {
  assert.equal(collectInventory("pi1", {
    ...base, arch: "x64", readText: () => "Raspberry Pi 5",
  }).targetHardwareMatch, "mismatch");
});

test("the Mac collector only probes explicit model and OS version arguments", () => {
  const calls = [];
  const report = collectInventory("mac-hub", {
    ...base, platform: "darwin",
    readText: () => { throw new Error("Unexpected file read"); },
    run: (command, args) => {
      calls.push([command, args]);
      if (command === "/usr/sbin/sysctl") return { ok: true, output: "Mac16,3\n" };
      if (command === "/usr/bin/sw_vers") return { ok: true, output: "26.0\n" };
      return { ok: false, output: "" };
    },
  });
  assert.equal(report.targetHardwareMatch, "matches");
  assert.equal(report.hardware.osVersion, "26.0");
  assert.deepEqual(calls.slice(0, 2), [
    ["/usr/sbin/sysctl", ["-n", "hw.model"]],
    ["/usr/bin/sw_vers", ["-productVersion"]],
  ]);
  assert.ok(calls.slice(2).every(([, args]) => args.length === 1 && args[0] === "--version"));
});

test("Rosetta process architecture is not native ARM64 acceptance", () => {
  assert.equal(collectInventory("mac-hub", {
    ...base, platform: "darwin", arch: "x64",
    run: () => ({ ok: true, output: "Mac16,3" }),
  }).targetHardwareMatch, "mismatch");
});

test("failed model probes do not use incidental stdout as evidence", () => {
  const report = collectInventory("mac-hub", {
    ...base, platform: "darwin",
    run: () => ({ ok: false, output: "Mac16,3" }),
  });
  assert.equal(report.targetHardwareMatch, "unknown");
});

test("tool outputs are bounded and unavailable versions are null", () => {
  const report = collectInventory("pi1", {
    ...base, run: command => command === "cc"
      ? { ok: true, output: "x".repeat(500) + "\nOTHER DATA" }
      : { ok: false, output: "incidental data" },
  });
  assert.equal(report.tools.cc.version.length, 240);
  assert.equal(report.tools.make.version, null);
});

test("only explicit roles and exact arguments are accepted", () => {
  assert.throws(() => collectInventory("pi2", base));
  assert.throws(() => parseArguments([]));
  assert.throws(() => parseArguments(["--target", "pi2"]));
  assert.throws(() => parseArguments(["--target", "pi1", "--flash"]));
  assert.deepEqual(parseArguments(["--help"]), { help: true });
  assert.deepEqual(parseArguments(["--target", "pi1"]), { target: "pi1" });
});
