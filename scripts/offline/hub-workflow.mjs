#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verifyWorkflow } from "./workflow/verify.mjs";
import { buildPlan, executePlan } from "./workflow/plan.mjs";

// The publisher embeds this constant; source checkout use reads the maintained contract.
const contract = typeof HUB_INSTALLATION_CONTRACT !== "undefined" ? HUB_INSTALLATION_CONTRACT :
  JSON.parse(fs.readFileSync(new URL("../../config/hub-installation-contract.json",import.meta.url),"utf8"));
export { contract };
export function parse(args) {
  const mode = args.shift();
  if (!["check","verify","status","plan","run"].includes(mode)) throw Error("CHOOSE_CHECK_VERIFY_STATUS_PLAN_OR_RUN");
  const options = { mode,profile:"mac-hub" };
  const values = {"--root":"root","--profile":"profile","--api-url":"apiUrl","--action":"action",
    "--session-file":"sessionFile","--pi1-node-id":"pi1NodeId","--pi2-node-id":"pi2NodeId",
    "--migrate-from":"migrateFrom","--expected-commit":"expectedCommit","--approve-plan":"approvePlan","--report":"report"};
  const flags = {"--confirm-fresh-host":"confirmFreshHost","--recovery-approved":"recoveryApproved","--json":"json"};
  const seen = new Set();
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (seen.has(arg)) throw Error("DUPLICATE_ARGUMENT");
    seen.add(arg);
    if (flags[arg]) options[flags[arg]] = true;
    else if (values[arg] && args[index+1] && !args[index+1].startsWith("--")) options[values[arg]] = args[++index];
    else throw Error("INVALID_ARGUMENT");
  }
  if (!options.root || !path.isAbsolute(options.root) || !Object.hasOwn(contract.profiles,options.profile)) throw Error("EXPLICIT_ABSOLUTE_ROOT_AND_PROFILE_REQUIRED");
  if (options.approvePlan && !/^[a-f0-9]{64}$/.test(options.approvePlan)) throw Error("INVALID_PLAN_APPROVAL");
  for (const field of ["pi1NodeId","pi2NodeId"]) if (options[field] && !/^[A-Za-z0-9._:-]{1,128}$/.test(options[field])) throw Error("INVALID_PUBLIC_NODE_BINDING");
  if (mode !== "run" && options.approvePlan) throw Error("APPROVAL_ONLY_APPLIES_TO_RUN");
  return options;
}
function writeReport(file, result) {
  const parent = fs.realpathSync(path.dirname(path.resolve(file))), stat = fs.statSync(parent);
  if (stat.uid !== process.getuid?.() || (stat.mode & 0o077)) throw Error("REPORT_DIRECTORY_MUST_BE_OWNER_PRIVATE");
  fs.writeFileSync(path.join(parent,path.basename(file)),JSON.stringify(result,null,2)+"\n",{flag:"wx",mode:0o600});
}
export async function main(args) {
  if (!args.length || args.includes("--help")) {
    console.log(`Guardian Posse consolidated native workflow (${contract.schema})
Read-only: check | verify | status --root /absolute/checkout --profile ${Object.keys(contract.profiles).join("|")} [--api-url http://127.0.0.1:<saved-port>/api] [--json]
Plan only: plan --action install|start|update|repair --root /absolute/checkout --profile ROLE
Native delegation: run with the IDENTICAL plan arguments and --approve-plan EXACT_HASH.
Fresh installation requires --confirm-fresh-host. Update requires a separate fresh candidate,
--migrate-from /existing/root --expected-commit FULL_PIN --recovery-approved.
No implicit sudo, automatic repair, remote execution, enrollment, scanning or shared keys.
Fleet: --pi1-node-id ID --pi2-node-id ID [--session-file OWNER_PRIVATE_FILE].
--report FILE explicitly writes one new report in an existing owner-private directory.
Read-only 0 = scoped operational checks passed; 2 = blocked/not run; 1 = invalid/refused.
Plan hash approval is NOT release authentication or production acceptance.`);
    return 0;
  }
  const options = parse([...args]);
  let result, code;
  if (options.mode === "plan") {
    result = buildPlan(contract,options);
    code = result.eligible ? 0 : 2;
  } else if (options.mode === "run") {
    result = executePlan(contract,options);
    code = result.exitCode;
  } else {
    result = await verifyWorkflow(contract,options);
    code = result.operationalChecksPassed ? 0 : 2;
  }
  if (options.report) writeReport(options.report,result);
  console.log(JSON.stringify(result,null,2));
  return code;
}
if (process.argv[1] && fs.existsSync(process.argv[1]) &&
    fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }).catch(error => {
    console.error(JSON.stringify({schema:contract.schema,status:"REFUSED",
      code:/^[A-Z0-9_]+$/.test(error.message) ? error.message : "INVALID_OR_UNAVAILABLE_CONFIGURATION",
      productionReady:false,note:"No configuration, credentials, raw response bodies or process arguments are printed. A failed native script may already have completed earlier phases."}));
    process.exitCode = 1;
  });
}
