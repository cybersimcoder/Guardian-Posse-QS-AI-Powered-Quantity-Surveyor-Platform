import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { runtime, regular, contained, digest } from "./config.mjs";
import { command, macListener } from "./probes.mjs";

export function buildPlan(contract, options, dependencies = {}) {
  const profile = contract.profiles[options.profile], action = options.action;
  if (!profile || !["install","start","update","repair"].includes(action)) throw Error("UNSUPPORTED_PLAN");
  const state = runtime(options.root,options.apiUrl);
  const platform = dependencies.platform || process.platform, arch = dependencies.arch || process.arch;
  const blockers = [], require = (ok, code) => { if (!ok) blockers.push(code); };
  require(platform === profile.platform && arch === profile.arch,"NATIVE_ROLE_HOST_REQUIRED");
  require(+(dependencies.nodeVersion || process.versions.node).split(".")[0] >= profile.minimumNodeMajor,`NODE_${profile.minimumNodeMajor}_REQUIRED`);
  if (["mac-hub","hub-and-pis"].includes(options.profile)) require(Boolean(state.api),"EXPLICIT_API_CONFIGURATION_REQUIRED");
  require(options.profile !== "hub-and-pis" || action === "start","FLEET_PROFILE_IS_OBSERVATION_ONLY");
  let script = action === "start" ? profile.starter : profile.installer;
  if (action === "repair") { script = null; blockers.push("REPAIR_IS_DIAGNOSTIC_ONLY_USE_BOUND_NATIVE_RECOVERY"); }
  require(Boolean(script),"NO_ROLE_ENTRYPOINT_FOR_ACTION");
  const args = [];
  if (action === "install") {
    require(!state.existing && !fs.existsSync(path.join(state.root,".nucleus")),"EXISTING_STATE_USE_APPROVED_UPDATE");
    require(options.confirmFreshHost === true,"EXPLICIT_FRESH_HOST_CONFIRMATION_REQUIRED");
    if (["pi1","pi2"].includes(options.profile)) {
      require(!(dependencies.exists || fs.existsSync)("/opt/spiderclaw"),"EXISTING_PI_RUNTIME_REQUIRES_ROLE_NATIVE_MAINTENANCE");
      require(!process.env.PENTEST_PI_INSTALL_DIR || process.env.PENTEST_PI_INSTALL_DIR === "/opt/spiderclaw","CUSTOM_PI_TARGET_REQUIRES_ROLE_NATIVE_MAINTENANCE");
    }
    if (options.profile === "mac-hub" && state.api) args.push("--port",new URL(state.api).port || "80");
    if (options.profile === "pi1") args.push("--role","pi1","--bundle-root",state.root);
  }
  if (action === "start") {
    require(state.existing,"EXISTING_CONFIGURATION_REQUIRED");
    require(Boolean(state.config.PORT),"SAVED_API_PORT_REQUIRED_FOR_START");
    require(state.config.GP_AUTH_MODE === "local","EXPLICIT_LOCAL_IDENTITY_REQUIRED");
  }
  if (action === "update") {
    require(options.profile === "mac-hub","ROLE_UPDATE_REQUIRES_EXISTING_NATIVE_PROCEDURE");
    require(!state.existing && !fs.existsSync(path.join(state.root,".nucleus")),"UPDATE_DESTINATION_MUST_BE_FRESH");
    require(Boolean(options.migrateFrom),"EXPLICIT_EXISTING_ROOT_REQUIRED");
    require(options.recoveryApproved === true,"ISOLATED_BACKUP_RESTORE_ACCEPTANCE_REQUIRED");
    require(/^[a-f0-9]{40}$/i.test(options.expectedCommit || ""),"INDEPENDENT_EXACT_SOURCE_PIN_REQUIRED");
    if (options.migrateFrom) {
      const old = fs.realpathSync(options.migrateFrom);
      require(old !== state.root && path.relative(old,state.root).startsWith(`..${path.sep}`),"DISTINCT_NON_NESTED_ROOTS_REQUIRED");
      require(path.relative(state.root,old).startsWith(`..${path.sep}`),"DISTINCT_NON_NESTED_ROOTS_REQUIRED");
      require(fs.existsSync(path.join(old,".env.offline")),"OLD_RUNTIME_CONFIGURATION_REQUIRED");
      args.push("--migrate-from",old,"--backup-restore-confirmed");
    }
    if (options.expectedCommit) args.push("--expected-source-commit",options.expectedCommit,"--production-baseline");
    if (state.api) args.push("--port",new URL(state.api).port || "80");
  }
  let listener = null;
  if (platform === "darwin" && state.api) {
    listener = macListener(state.root,new URL(state.api).port || 80,dependencies.run || command);
    // A working listener is never stopped, adopted, or overwritten by this controller.
    require(listener.portVacant === true,"PORT_NOT_PROVEN_VACANT_DO_NOT_STOP_OWNER");
  }
  const files = {};
  const macFiles = ["mac-hub","hub-and-pis"].includes(options.profile) ? ["scripts/offline/start.sh","scripts/offline/lib/hub-port-config.sh"] : [];
  for (const file of [script,...macFiles].filter(Boolean)) {
    try { files[file] = digest(regular(contained(state.root,path.join(state.root,file)),2097152)); }
    catch { blockers.push("REVIEWED_ENTRYPOINT_MISSING_OR_UNSUPPORTED"); }
  }
  const env = path.join(state.root,".env.offline");
  const stat = fs.existsSync(env) ? fs.lstatSync(env) : null;
  const nativeEnvironment = ["mac-hub","hub-and-pis"].includes(options.profile) ? {
    PORT:state.api ? new URL(state.api).port || "80" : "",
    NUCLEUS_ENCODER_PORT:String(state.encoderPort),NUCLEUS_DECODER_PORT:String(state.decoderPort),
    GUARDIAN_PORT:state.config.GUARDIAN_PORT || "5173",...(state.config.CORE_ONLY ? {CORE_ONLY:state.config.CORE_ONLY} : {})
  } : {};
  const snapshot = {root:state.root,rootInode:fs.statSync(state.root).ino,profile:options.profile,action,script,args,files,nativeEnvironment,
    api:state.api,config:state.config,configFile:stat ? {ino:stat.ino,size:stat.size,mtimeMs:stat.mtimeMs} : null,
    contractHash:digest(contract),listener,blockers:[...new Set(blockers)]};
  const approvalHash = digest(snapshot);
  return {schema:contract.schema,mode:"PLAN_ONLY",...snapshot,approvalHash,
    eligible:snapshot.blockers.length === 0,productionReady:false,mutations:[],
    approvalScope:"Exact planned delegation and observed state only. Not a release signature, loaded-code attestation, backup proof or production acceptance.",
    execution:"Existing native script only. Native checks/prompts remain in force. No implicit sudo, campaign execution or automatic restart/cutover."};
}

export function executePlan(contract, options, dependencies = {}) {
  const plan = buildPlan(contract,options,dependencies);
  if (!plan.eligible || options.approvePlan !== plan.approvalHash) throw Error("PLAN_BLOCKED_OR_APPROVAL_MISMATCH");
  if (process.platform !== contract.profiles[options.profile].platform || process.arch !== contract.profiles[options.profile].arch) throw Error("NATIVE_EXECUTION_REQUIRED");
  const rootOwner = fs.statSync(plan.root).uid;
  if (rootOwner !== process.getuid?.()) throw Error("OWNED_ROOT_REQUIRED");
  if (["pi1","pi2"].includes(options.profile) && process.getuid?.() !== 0) throw Error("ROLE_INSTALL_REQUIRES_EXPLICIT_PRIVILEGED_OPERATOR");
  const home = dependencies.lockHome || os.homedir(), directory = path.join(home,".guardianposse-workflow");
  if (!fs.existsSync(directory)) fs.mkdirSync(directory,{mode:0o700});
  const stat = fs.lstatSync(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== process.getuid?.() || (stat.mode & 0o077)) throw Error("PRIVATE_OPERATOR_LOCK_REQUIRED");
  const lock = path.join(directory,"host-action.lock");
  fs.mkdirSync(lock,{mode:0o700}); // One operator-global action across all checkout roots.
  try {
    const rechecked = buildPlan(contract,options,dependencies);
    if (rechecked.approvalHash !== plan.approvalHash) throw Error("PLAN_DRIFTED");
    const env = {...process.env};
    if (Object.keys(plan.nativeEnvironment).length) {
      for (const key of ["PORT","NUCLEUS_ENCODER_PORT","NUCLEUS_DECODER_PORT","GUARDIAN_PORT","CORE_ONLY"]) delete env[key];
      Object.assign(env,plan.nativeEnvironment);
    }
    const run = dependencies.execute || ((program,args,cwd) => spawnSync(program,args,{cwd,stdio:"inherit",env}));
    const result = run("/bin/bash",[path.join(plan.root,plan.script),...plan.args],plan.root);
    return {schema:contract.schema,mode:"NATIVE_DELEGATION",action:plan.action,profile:plan.profile,
      exitCode:Number.isInteger(result.status) ? result.status : 1,productionReady:false,readiness:"NOT_READY",
      note:"Native script result only; run verify after activation. Interrupted/failed execution is not rolled back by deleting the controller lock."};
  } finally { fs.rmdirSync(lock); }
}
