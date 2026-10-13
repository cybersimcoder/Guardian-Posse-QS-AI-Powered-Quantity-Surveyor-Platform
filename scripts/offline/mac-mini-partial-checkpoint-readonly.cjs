"use strict";
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { spawnSync } = require("node:child_process");
const { collect } = require("./mac-mini-custody-paths-readonly.cjs");
const PIN = "c9cad4f42311df512de66111004b8254fd327af2";
const TREE = "927d1ae4a5026c698ecf0e945bd3d0176554bbde";
const SQL = `BEGIN READ ONLY;
SELECT pg_catalog.json_build_object(
 'nonSystemRelations', (SELECT pg_catalog.count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%'),
 'nonSystemFunctions', (SELECT pg_catalog.count(*) FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%'),
 'additionalExtensions', (SELECT pg_catalog.count(*) FROM pg_catalog.pg_extension WHERE extname <> 'plpgsql'),
 'databaseOwnedByCurrentRole', (SELECT datdba = (SELECT oid FROM pg_catalog.pg_roles WHERE rolname = CURRENT_USER) FROM pg_catalog.pg_database WHERE datname = CURRENT_DATABASE())
)::text;
ROLLBACK;`;

function run({ approved = false, home = os.userInfo().homedir, runner = spawnSync,
  custodyCollector = collect, now = Date.now(), host = {
    platform: process.platform, arch: process.arch, node: process.versions.node, uid: process.getuid?.(),
  } } = {}) {
  const report = {
    status: "CHECKPOINT_STOPPED", capturedAt: new Date(now).toISOString(),
    sourceCommit: PIN, scope: "native source identity, configuration custody and local metadata only",
    configValuesExported: false, deviceKeyBodiesRead: false, keychainAccess: false,
    databaseRecordsRead: false, databaseMetadataRead: false,
    writesPerformed: false, servicesChanged: false, sourcePayloadsRehashed: false,
    signing: "NOT_VERIFIED", trustedHubIdentity: "NOT_VERIFIED",
    receiverAcknowledgement: "NOT_VERIFIED", productionReady: false,
  };
  function invoke(program, args, options = {}) {
    return runner(program, args, {
      encoding: "utf8", timeout: 12000, maxBuffer: 65536,
      env: { ...process.env, ...options.env }, ...options,
    });
  }
  try {
    if (approved !== true || host.platform !== "darwin" || host.arch !== "arm64" ||
        +String(host.node).split(".")[0] !== 22 || !Number.isInteger(host.uid) || host.uid <= 0)
      throw Error("NATIVE_APPROVED_OPERATOR_REQUIRED");
    const source = path.join(home, "GuardianPosse-Mini-Hub-Source-Integrity-Review");
    const gitEnv = { ...process.env, GIT_OPTIONAL_LOCKS: "0",
      GIT_CONFIG_COUNT: "2", GIT_CONFIG_KEY_0: "core.fsmonitor", GIT_CONFIG_VALUE_0: "false",
      GIT_CONFIG_KEY_1: "core.hooksPath", GIT_CONFIG_VALUE_1: "/dev/null" };
    const head = invoke("git", ["-C", source, "rev-parse", "--verify", "HEAD^{commit}"], { env: gitEnv });
    const tree = invoke("git", ["-C", source, "rev-parse", "--verify", "HEAD^{tree}"], { env: gitEnv });
    if (head.status !== 0 || tree.status !== 0 || head.stdout.trim() !== PIN || tree.stdout.trim() !== TREE)
      throw Error("STAGED_SOURCE_IDENTITY_UNAVAILABLE_OR_CHANGED");
    report.sourceIdentity = "HEAD_AND_TREE_MATCH_NOT_FULL_PAYLOAD_REVERIFICATION";
    report.custody = custodyCollector({ approved: true, rootName: "GuardianPosse-Mini-Hub-Source-Review", home, host });
    if (report.custody.status !== "CUSTODY_PATH_METADATA_OBSERVED_NOT_ACCEPTED" ||
        report.custody.localDatabaseBinding !== "EXPECTED_LOCAL_STORE")
      throw Error("PARTIAL_CONFIGURATION_REQUIRES_REVIEW");
    const database = invoke("psql", ["-X", "-w", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1",
      "-d", "postgresql://localhost:5432/guardian_posse_mini_hub"], {
      input: SQL, env: { HOME: home, PATH: process.env.PATH,
        PGCONNECT_TIMEOUT: "5",
        PGOPTIONS: "-c default_transaction_read_only=on -c statement_timeout=5000 -c lock_timeout=2000",
      },
    });
    if (database.status !== 0) throw Error("LOCAL_DATABASE_METADATA_UNAVAILABLE_NO_CREDENTIAL_CHANGE");
    const data = JSON.parse(database.stdout.trim());
    const counts = ["nonSystemRelations", "nonSystemFunctions", "additionalExtensions"];
    if (!data || typeof data.databaseOwnedByCurrentRole !== "boolean" ||
        counts.some(k => !Number.isSafeInteger(data[k]) || data[k] < 0))
      throw Error("LOCAL_DATABASE_METADATA_INVALID");
    report.databaseMetadataRead = true;
    report.database = Object.fromEntries([...counts, "databaseOwnedByCurrentRole"].map(k => [k, data[k]]));
    report.database.assessment = counts.every(k => data[k] === 0) && data.databaseOwnedByCurrentRole
      ? "EMPTY_METADATA_OBSERVED_NOT_RECOVERY_OR_ACCEPTANCE"
      : "EXISTING_STATE_OR_OWNERSHIP_REQUIRES_REVIEW";
    const jobs = invoke("/bin/launchctl", ["list"]);
    report.hubStartup = jobs.status === 0
      ? /(?:^|\n)[^\n]*\bcom\.guardianposse\.(?:hub|tray)\s*(?:\n|$)/.test(jobs.stdout)
        ? "HUB_OR_TRAY_LOADED_PRESERVE" : "NOT_LISTED_IN_OPERATOR_SESSION"
      : "UNKNOWN";
    const processes = invoke("/bin/ps", ["-axo", "pid=,comm="]);
    report.otherNodeOrBuildProcesses = processes.status === 0
      ? processes.stdout.split("\n").filter(line => {
        const match = /^\s*(\d+)\s+(.+?)\s*$/.exec(line);
        return match && +match[1] !== process.pid &&
          ["node", "pnpm", "npm", "tsx", "tsc", "esbuild"].includes(path.basename(match[2]));
      }).length : "UNKNOWN";
    report.processScope = "potential processes only; not proof of builder termination";
    report.status = "READONLY_CHECKPOINT_OBSERVED_NOT_ACCEPTED";
  } catch (error) {
    report.reason = /^[A-Z][A-Z0-9_]+$/.test(error.message || "") ? error.message : "READONLY_CHECKPOINT_FAILED";
  }
  return report;
}
module.exports = { run, SQL };
if (require.main === module) {
  const report = run({ approved: process.argv.includes("--approved-readonly") });
  console.log(JSON.stringify(report, null, 2));
  if (report.status === "CHECKPOINT_STOPPED") process.exitCode = 1;
}
