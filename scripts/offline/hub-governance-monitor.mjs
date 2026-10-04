#!/usr/bin/env node
/** Native Mac monitor entrypoint. Credentials are read only from existing operator-selected Keychain items. */
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import { checkGovernanceSnapshot } from "../../artifacts/guardian-qs/src/lib/hub-governance-assurance.ts";
import { validateMonitorConfig, runMonitorCycle, openMonitorJournal, digest } from "./hub-governance-monitor-core.mjs";

const runFile = promisify(execFile);
async function main() {
  const args = process.argv.slice(2);
  const checkOnly = args[0] === "--check-config";
  const once = args[0] === "--once";
  if (!(checkOnly || once || args[0] === "--run") || args[1] !== "--config" ||
      (checkOnly ? args.length !== 3 : args.length !== 5 || args[3] !== "--output"))
    throw Error("Usage: --check-config --config <metadata.json> OR (--once|--run) --config <metadata.json> --output <new-private-monitor-directory>");
  const configFile = path.resolve(args[2]);
  const stat = fs.lstatSync(configFile);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 65536 ||
      (stat.mode & 0o077) || (process.getuid && stat.uid !== process.getuid()))
    throw Error("Configuration must be a same-user regular file with private permissions and at most 64 KiB.");
  const config = validateMonitorConfig(JSON.parse(fs.readFileSync(configFile, "utf8")));
  if (checkOnly) {
    console.log(JSON.stringify({ status: "CONFIGURATION_VALID_ONLY", targets: config.targets.length,
      nativeAcceptance: "NOT_VERIFIED", credentialAccess: "NOT_RUN", networkAccess: "NOT_RUN" }));
    return;
  }
  if (process.platform !== "darwin") throw Error("Native execution is Mac-only; no cloud-host substitution.");
  // Exclusive destination. Existing state, journals and receipts are never opened for replacement.
  fs.mkdirSync(path.resolve(args[4]), { mode: 0o700 });
  const journal = openMonitorJournal(args[4], digest(config));
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGINT", stop); process.once("SIGTERM", stop);
  const getToken = async ({ service, account }, signal) => {
    const { stdout } = await runFile("/usr/bin/security",
      ["find-generic-password", "-s", service, "-a", account, "-w"],
      { timeout: 10000, maxBuffer: 32768, signal });
    return stdout.trim();
  };
  try {
    while (!controller.signal.aborted) {
      const results = await runMonitorCycle(config, { getToken, checkSnapshot: checkGovernanceSnapshot,
        signal: controller.signal });
      if (controller.signal.aborted) break;
      const receipt = journal.append(results);
      const ok = results.length === config.targets.length && results.every(row => ["consistent", "empty"].includes(row.status));
      console.log(JSON.stringify({ status: ok ? "OBSERVATIONS_CHECKED" : "DEGRADED",
        targetsChecked: results.length, ...receipt, nativeAcceptance: "NOT_VERIFIED" }));
      if (once) { if (!ok) process.exitCode = 2; break; }
      try { await sleep(config.intervalSeconds * 1000, undefined, { signal: controller.signal }); }
      catch (error) { if (!controller.signal.aborted) throw error; }
    }
  } finally {
    journal.close();
    process.removeListener("SIGINT", stop); process.removeListener("SIGTERM", stop);
  }
}
main().catch(() => {
  // Never emit provider error text, credential contents, response bodies or private config.
  console.error("Monitor stopped: configuration, credential, source or journal check failed. No system change was performed.");
  process.exitCode = 1;
});