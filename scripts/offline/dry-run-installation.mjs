#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const ROLES = {
  machub: { platform: "darwin", files: ["scripts/offline/install-mac-hub.sh", "scripts/offline/start.sh", "scripts/offline/check-mac-nucleus-identities.mjs"], dependencies: ["node", "pnpm", "psql", "pg_isready", "ollama"] },
  pi1: { platform: "linux", files: ["scripts/spiderclaw-pi/sovereignpi-standalone.sh", "scripts/spiderclaw-pi/install.sh"], dependencies: ["node", "systemctl"] },
  pi2: { platform: "linux", files: ["scripts/spiderclaw-pi/install-pentest-pi.sh"], dependencies: ["node", "systemctl"] },
  "spiderclaw-pi": { platform: "linux", files: ["scripts/spiderclaw-pi/install.sh", "scripts/spiderclaw-service/servicectl.sh"], dependencies: ["node", "systemctl", "ollama"] },
  c2edge: { platform: "darwin", files: ["artifacts/api-server/src/routes/kojie-hub.ts", "artifacts/api-server/src/routes/pi-telemetry.ts"], dependencies: ["node", "nginx", "launchctl"] },
};

export function buildReport(input) {
  if (!Object.hasOwn(ROLES, input.role)) throw new Error("Unknown role.");
  const config = ROLES[input.role];
  const checks = [];
  const add = (id, passed, detail) => checks.push({ id, status: passed ? "passed" : "blocked", detail });
  add("source-commit", Boolean(input.commit) && (!input.expectedCommit || input.commit === input.expectedCommit), "The checkout must match the independently verified source pin.");
  add("clean-checkout", input.clean === true, "Tracked changes invalidate a commit-only source claim; preserve existing field edits, do not reset them.");
  add("source-files", input.missingFiles.length === 0, input.missingFiles.length ? `Missing: ${input.missingFiles.join(", ")}` : "Required role source files are present.");
  add("native-platform", input.platform === config.platform && input.arch === "arm64", `Required ${config.platform}/arm64; observed ${input.platform}/${input.arch}.`);
  add("node-version", Number(input.nodeVersion.split(".")[0]) >= 20, "Node 20+ is a prerequisite, not proof that the selected pnpm/model combination works.");
  add("dependencies", input.missingDependencies.length === 0, input.missingDependencies.length ? `Unavailable: ${input.missingDependencies.join(", ")}` : "Role tools are available.");
  if (input.role === "pi2" || input.role === "spiderclaw-pi") {
    add("memory-planning-floor", input.memoryGiB >= 3.5, "At least approximately 4 GiB is a planning floor; model/workload capacity still needs target measurements.");
  }
  for (const observed of input.observations ?? []) checks.push(observed);
  // No host/release attestation is inferred from this diagnostic.
  checks.push({ id: "signed-release-and-hardware-acceptance", status: "blocked", detail: "This read-only preflight does not verify independently signed release media, macOS notarization or physical-device acceptance. Complete those gates before a production installation." });
  checks.push({ id: "agent-governance-evidence", status: "blocked", detail: "Verify owner-bound enrollment and actual action/terminal receipts in authenticated compliance intelligence. A field-status route or heartbeat cannot prove execution or compliance." });
  return {
    contract: "gp-installation-dry-run/v1", dryRun: true, role: input.role,
    source: { commit: input.commit || null, expectedCommit: input.expectedCommit || null },
    status: "NOT_RELEASE_READY", installed: false, certified: false,
    checks, mutations: [],
  };
}

function command(command, args) {
  const result = spawnSync(command, args, { cwd: root, encoding: "utf8", timeout: 6000, maxBuffer: 512 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  return { ok: !result.error && result.status === 0, stdout: result.stdout ?? "" };
}
function available(name) {
  // Discard output: tool/service environments must not appear in the report.
  const args = name === "launchctl" ? ["help"] : name === "psql" ? ["--version"] : name === "pg_isready" ? ["--version"] : name === "nginx" ? ["-v"] : ["--version"];
  return command(name, args).ok;
}
async function jsonProbe(id, url, predicate) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4000), redirect: "error" });
    const data = response.ok ? await response.json() : null;
    const passed = response.ok && predicate(data);
    return { id, status: passed ? "passed" : "blocked", detail: passed ? "Expected local JSON shape observed; not a signed execution or release claim." : "Local response did not establish the expected service state. HTML, denial, and missing service are not success." };
  } catch {
    return { id, status: "blocked", detail: "Local JSON service could not be verified. No credentials were requested or read." };
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help")) {
    console.log("Read-only host preflight. Never installs, starts, stops, enrolls, scans, writes files, reads .env, or prints service environments.\nUsage: node scripts/offline/dry-run-installation.mjs --role machub|pi1|pi2|spiderclaw-pi|c2edge [--expected-commit COMMIT] [--json]\nExit 2 = NOT_RELEASE_READY; exit 1 = invalid invocation.");
    return;
  }
  let role, expectedCommit, json = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--role") role = args[++i];
    else if (args[i] === "--expected-commit") expectedCommit = args[++i];
    else if (args[i] === "--json") json = true;
    else throw new Error("Unknown argument; use --help.");
  }
  if (!role || !Object.hasOwn(ROLES, role)) throw new Error("Choose an explicit supported host role; use --help.");
  if (expectedCommit !== undefined && !/^[a-f0-9]{40}$/.test(expectedCommit)) throw new Error("Expected commit must be an exact 40-character Git SHA.");
  const revision = command("git", ["rev-parse", "HEAD"]);
  const clean = command("git", ["status", "--porcelain", "--untracked-files=all"]);
  const observations = [];
  if (role === "machub") {
    observations.push(await jsonProbe("hub-api", "http://127.0.0.1:8080/health", (x) => x?.status === "ok"));
    observations.push(await jsonProbe("ollama-model-inventory", "http://127.0.0.1:11434/api/tags", (x) => Array.isArray(x?.models) && x.models.length > 0));
    const identities = command(process.execPath, ["scripts/offline/check-mac-nucleus-identities.mjs"]);
    observations.push({ id: "nucleus-identities", status: identities.ok && /\bencoder:\s*MATCH\b/.test(identities.stdout) && /\bdecoder:\s*MATCH\b/.test(identities.stdout) ? "passed" : "blocked", detail: "Only matching preserved Hub identities qualify; this check never creates or rotates keys. Identity availability is not enrollment." });
    const agent = command("launchctl", ["print", `gui/${process.getuid()}/com.guardianposse.hub`]);
    observations.push({ id: "hub-supervisor", status: agent.ok ? "passed" : "blocked", detail: "LaunchAgent lookup only; no environment or service output is exposed. Reboot recovery must be tested separately." });
  }
  if (role === "spiderclaw-pi") {
    const unit = command("systemctl", ["is-active", "spiderclaw.service"]);
    const enabled = command("systemctl", ["is-enabled", "spiderclaw.service"]);
    observations.push({ id: "spiderclaw-supervisor", status: unit.ok && enabled.ok ? "passed" : "blocked", detail: "Checks existing dedicated-Pi service state only; never installs a service over Pi 1 or Pi 2." });
    observations.push(await jsonProbe("ollama-model-inventory", "http://127.0.0.1:11434/api/tags", (x) => Array.isArray(x?.models) && x.models.length > 0));
  }
  if (role === "c2edge") {
    const agent = command("launchctl", ["print", `gui/${process.getuid()}/com.guardianposse.edge-heartbeat`]);
    observations.push({ id: "edge-supervisor", status: agent.ok ? "passed" : "blocked", detail: "Existing launchd job lookup only. Confirm signed enrollment/fresh owner-bound beacons and trusted TLS separately; nginx health alone is insufficient." });
  }
  const report = buildReport({
    role, expectedCommit, commit: revision.ok ? revision.stdout.trim() : "",
    clean: clean.ok && clean.stdout.trim() === "",
    platform: process.platform, arch: process.arch, nodeVersion: process.versions.node,
    memoryGiB: os.totalmem() / 1024 ** 3,
    missingFiles: ROLES[role].files.filter((file) => !fs.existsSync(path.join(root, file))),
    missingDependencies: ROLES[role].dependencies.filter((name) => !available(name)), observations,
  });
  if (json) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`${report.role}: ${report.status} — READ-ONLY, no installation or certification claim`);
    for (const check of report.checks) console.log(`${check.status.toUpperCase()} ${check.id}: ${check.detail}`);
  }
  process.exitCode = 2;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error("Invalid invocation or unavailable read-only diagnostic. Use --help; no installation was attempted."); process.exitCode = 1; });
}