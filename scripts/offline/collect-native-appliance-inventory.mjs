#!/usr/bin/env node
/**
 * Read-only board-selection inventory, not runtime or enrollment acceptance.
 * No network requests, files written, privileged commands, or service changes.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const TOOLS = [
  "cc", "make", "clang", "cmake", "objcopy", "ld.lld",
  "aarch64-none-elf-gcc", "aarch64-linux-gnu-gcc", "qemu-system-aarch64",
];

function run(command, args) {
  const result = spawnSync(command, args, {
    encoding: "utf8", timeout: 2000, maxBuffer: 65536,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return {
    ok: !result.error && result.status === 0,
    output: result.stdout ?? "",
  };
}

function readText(filename) {
  try {
    const fd = fs.openSync(filename, "r");
    try {
      const buffer = Buffer.alloc(4096);
      return buffer.subarray(0, fs.readSync(fd, buffer, 0, buffer.length, 0)).toString("utf8");
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return "";
  }
}

function clean(value, limit = 180) {
  return String(value ?? "").replace(/\0/g, "").replace(/[\r\n]+/g, " ").trim().slice(0, limit);
}

export function collectInventory(target, dependencies = {}) {
  if (!["mac-hub", "pi1"].includes(target)) throw new Error("Target must be mac-hub or pi1.");
  const platform = dependencies.platform ?? process.platform;
  const arch = dependencies.arch ?? process.arch;
  const execute = dependencies.run ?? run;
  const read = dependencies.readText ?? readText;
  const memory = dependencies.totalmem ?? os.totalmem();
  const nodeVersion = dependencies.nodeVersion ?? process.version;
  const capturedAt = (dependencies.now ?? (() => new Date()))().toISOString();
  let model = "";
  let osVersion = dependencies.osRelease ?? os.release();
  if (platform === "darwin") {
    const modelProbe = execute("/usr/sbin/sysctl", ["-n", "hw.model"]);
    const versionProbe = execute("/usr/bin/sw_vers", ["-productVersion"]);
    model = modelProbe.ok ? clean(modelProbe.output) : "";
    if (versionProbe.ok) osVersion = clean(versionProbe.output);
  } else if (platform === "linux") {
    model = clean(read("/sys/firmware/devicetree/base/model"));
    if (!model) model = clean(read("/proc/device-tree/model"));
  }
  const platformMatches = target === "mac-hub" ? platform === "darwin" : platform === "linux";
  const descriptionMatches = target === "mac-hub"
    ? /^Mac/i.test(model)
    : /^Raspberry Pi\b/i.test(model);
  const targetHardwareMatch = !platformMatches || arch !== "arm64"
    ? "mismatch"
    : !model ? "unknown"
    : descriptionMatches ? "matches" : "mismatch";
  const tools = Object.fromEntries(TOOLS.map(command => {
    const result = execute(command, ["--version"]);
    return [command, {
      available: result.ok,
      version: result.ok ? clean(result.output.split(/\r?\n/, 1)[0], 240) : null,
    }];
  }));
  return {
    schema: "gp.native-appliance.hardware-inventory.v1",
    scope: "read-only-board-selection",
    collectionStatus: "collected",
    capturedAt,
    operatorDeclaredTarget: target,
    targetHardwareMatch,
    hardware: {
      platform, processArchitecture: arch, boardModel: model || null,
      osVersion: clean(osVersion),
      memoryMiB: Number.isFinite(memory) && memory > 0 ? Math.floor(memory / 1048576) : null,
    },
    tools: { node: { available: true, version: nodeVersion }, ...tools },
    evidenceLimits: [
      "Board description is not an independently enrolled node identity.",
      "Installed compiler presence does not demonstrate a successful native build.",
      "This inventory does not test RTOS boot, timing, governance, LAN exchange or recovery.",
      "No hostname, serial number, IP address, credentials or service configuration is collected.",
    ],
  };
}

export function parseArguments(args) {
  if (args.length === 1 && args[0] === "--help") return { help: true };
  if (args.length !== 2 || args[0] !== "--target" || !["mac-hub", "pi1"].includes(args[1])) {
    throw new Error("Usage: node collect-native-appliance-inventory.mjs --target mac-hub|pi1");
  }
  return { target: args[1] };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = parseArguments(process.argv.slice(2));
    if (args.help) {
      console.log("Usage: node collect-native-appliance-inventory.mjs --target mac-hub|pi1");
      console.log("Read-only inventory to stdout. Exit 0: matching hardware description; exit 2: mismatch/unknown.");
    } else {
      const report = collectInventory(args.target);
      console.log(JSON.stringify(report, null, 2));
      process.exitCode = report.targetHardwareMatch === "matches" ? 0 : 2;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
