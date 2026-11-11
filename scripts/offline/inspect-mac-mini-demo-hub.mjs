import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

/** Read-only preparation, never a migration, installation or readiness receipt. */
export function inspectMini({
  platform = process.platform, arch = process.arch, run = spawnSync, now = Date.now(),
} = {}) {
  const report = {
    schema: "gp.mac-mini.demo-preflight.v1", capturedAt: new Date(now).toISOString(),
    mode: "read-only", status: "NOT_READY", productionReady: false,
    topology: "Mac mini full Hub plus Pi1-Sovereign",
    sourceIdentity: "unverified", memoryGiB: null, chip: null,
    gpSupervisors: [], listeners: [],
    proposedModel: "llama3.1:8b", modelInstalled: "unverified",
    blockers: [
      "Existing Edge runtime, keys, receipts and custody must be preserved before reviewed cutover.",
      "Fresh independently bound Hub and Pi1 receipt evidence has not been collected by this preflight.",
      "Source pin, signed release, backup/recovery and protected workflow acceptance remain required.",
    ],
  };
  if (platform !== "darwin" || arch !== "arm64") {
    report.blockers.unshift("Run on the actual Apple Silicon Mac mini using native ARM64 Node; cloud and emulated targets are not accepted.");
    return report;
  }
  const read = (command, args) => {
    try {
      const result = run(command, args, {
        encoding: "utf8", timeout: 5000, maxBuffer: 32768, stdio: ["ignore", "pipe", "pipe"],
      });
      return result.status === 0 && !result.error && !result.signal ? String(result.stdout ?? "") : null;
    } catch { return null; }
  };
  const bytes = read("/usr/sbin/sysctl", ["-n", "hw.memsize"]);
  const memory = bytes !== null && /^[0-9]+\s*$/.test(bytes) ? Number(bytes.trim()) : NaN;
  if (Number.isSafeInteger(memory) && memory > 0) report.memoryGiB = memory / 1073741824;
  const chip = read("/usr/sbin/sysctl", ["-n", "machdep.cpu.brand_string"]);
  if (chip !== null && chip.trim().length <= 160) report.chip = chip.trim();
  const supervisors = read("/bin/launchctl", ["list"]);
  if (supervisors === null) report.blockers.unshift("LaunchAgent inventory unavailable; absence of Edge supervision has not been established.");
  else report.gpSupervisors = supervisors.split("\n").map(line => line.trim().split(/\s+/).at(-1))
    .filter(label => label && /(?:guardianposse|spiderclaw|nucleus|verigate|(?:^|[.-])gp(?:[.-]|$)|pcm)/i.test(label))
    .slice(0, 50);
  // Names and listening ports only: never emit process arguments, addresses or environment.
  const listeners = read("/usr/sbin/lsof", ["-nP", "-iTCP:8080", "-iTCP:8081", "-iTCP:11434", "-sTCP:LISTEN", "-Fpcn"]);
  if (listeners === null) report.blockers.unshift("Listener probe unavailable or no listeners reported; port availability remains unverified.");
  else {
    let command = "unknown";
    for (const line of listeners.split("\n")) {
      if (line.startsWith("c")) command = line.slice(1, 81);
      if (line.startsWith("n")) {
        const port = line.match(/:(8080|8081|11434)$/)?.[1];
        if (port && report.listeners.length < 25) report.listeners.push({ command, port: Number(port) });
      }
    }
  }
  if (report.memoryGiB !== null && report.memoryGiB < 16) {
    report.proposedModel = "llama3.2:3b";
    report.blockers.unshift("Observed memory is below the proposed 8B demo sizing; qualify the smaller model first.");
  }
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) {
    process.stderr.write("Usage: node scripts/offline/inspect-mac-mini-demo-hub.mjs\n");
    process.exitCode = 2;
  } else {
    process.stdout.write(`${JSON.stringify(inspectMini(), null, 2)}\n`);
  }
}
