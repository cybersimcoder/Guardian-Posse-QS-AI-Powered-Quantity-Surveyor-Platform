"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { validate } = require("./mac-nucleus-source-stage.cjs");
function build(manifest) {
  validate(manifest);
  if (manifest.reviewFolder !== "GuardianPosseHub-local-enrollment-review") throw Error("Wrong review folder");
  const helper = fs.readFileSync(path.join(__dirname, "mac-nucleus-source-stage.cjs"), "utf8");
  const script = `${helper}
try {
  process.umask(0o077);
  if (process.platform !== "darwin" || process.arch !== "arm64" ||
      process.version !== "v22.23.3" || process.getuid() === 0)
    throw Object.assign(Error(), {code:"NATIVE_MAC_MINI_NODE_REQUIRED"});
  const model = require("node:child_process").execFileSync("/usr/sbin/sysctl", ["-n","hw.model"],
    {encoding:"utf8",timeout:5000,env:{PATH:"/usr/bin:/bin:/usr/sbin:/sbin"}}).trim();
  if (model !== "Mac16,11") throw Object.assign(Error(),{code:"EXPECTED_MAC_MINI_MODEL_REQUIRED"});
  const manifest = ${JSON.stringify(manifest)};
  const pm = path.join(process.env.HOME, ".gp-mini-toolchain/corepack/v1/pnpm/10.26.1/bin/pnpm.cjs");
  const metadata = fs.lstatSync(pm);
  if (!metadata.isFile() || metadata.isSymbolicLink() || metadata.uid !== process.getuid())
    throw Object.assign(Error(),{code:"EXISTING_PNPM_ENTRY_REQUIRED"});
  stageSource({manifest});
  const source = path.join(process.env.HOME, manifest.reviewFolder);
  const builder = require(path.join(source,"scripts/offline/build-isolated-mac-hub.cjs"));
  console.log("SOURCE_STAGED_ISOLATED_NATIVE_BUILD_RUNNING — keep Terminal open; do not rerun.");
  const result = builder.main(["--build","--source",source,"--expected-commit",manifest.reviewCommit,"--pnpm",pm]);
  if (result.status !== "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED" || result.buildProfile !== "native-local")
    throw Object.assign(Error(),{code:"NATIVE_BUILD_PROFILE_OR_RESULT_REQUIRES_REVIEW"});
  const stage = result.stage, builtSource = path.join(stage,"source");
  const receiptPath = path.join(stage,"build-receipt.json");
  const receiptHash = sha(fs.readFileSync(receiptPath));
  const inventoryPath = path.join(stage,"build-artifact-inventory.json");
  const inventoryBytes = fs.readFileSync(inventoryPath);
  if (sha(inventoryBytes) !== result.artifactInventorySha256) throw Error("Inventory changed");
  const environment = {...builder.childEnvironment(stage,{}, "native-local"), NODE_ENV:"test",
    DATABASE_URL:"postgresql://gp_fixture:gp_fixture@127.0.0.1:1/gp_fixture"};
  const tool = builder.tool(pm), regressionFolder = fs.mkdtempSync(path.join(stage,"local-enrollment-regressions."));
  for (const name of ["test:mac-nucleus-build","test:mac-nucleus-enrollment"]) {
    builder.runner(tool.command,[...tool.prefix,"--config.ignore-pnpmfile=true","run",name],
      {cwd:builtSource,env:environment,log:path.join(regressionFolder,name.replaceAll(":","-")+".log")});
  }
  builder.runner(tool.command,[...tool.prefix,"--config.ignore-pnpmfile=true","exec","node","--test",
    "scripts/offline/test-mac-mini-local-enrollment-guide.cjs"],
    {cwd:builtSource,env:environment,log:path.join(regressionFolder,"guide-selfcheck.log")});
  const artifacts = JSON.parse(inventoryBytes);
  for (const row of artifacts) {
    if (typeof row.path !== "string" || path.isAbsolute(row.path) ||
        row.path.split("/").some(p=>!p||p==="."||p==="..")) throw Error("Unsafe output");
    let current = builtSource;
    for (const part of row.path.split("/")) {
      current = path.join(current,part);
      if (fs.lstatSync(current).isSymbolicLink()) throw Error("Linked output");
    }
    const bytes = fs.readFileSync(current);
    if (bytes.length !== row.bytes || sha(bytes) !== row.sha256) throw Error("Output changed");
  }
  if (sha(fs.readFileSync(receiptPath)) !== receiptHash ||
      !fs.readFileSync(inventoryPath).equals(inventoryBytes)) throw Error("Build record changed");
  const report = {schema:"gp.mac-mini.local-enrollment-native-build.v1",
    status:"NATIVE_BUILD_AND_REGRESSIONS_PASSED_NOT_ACCEPTED",
    capturedAt:new Date().toISOString(),clockIndependentlyVerified:false,
    sourceCommit:manifest.reviewCommit,sourceTree:manifest.reviewTree,
    sourceReviewFolder:manifest.reviewFolder,stageFolder:path.basename(stage),
    buildProfile:"native-local",buildReceiptSha256:receiptHash,
    artifactInventorySha256:result.artifactInventorySha256,artifactsReverified:artifacts.length,
    regressionLogFolder:path.basename(regressionFolder),regressions:"BOTH_GROUP_EXIT_CODES_PASSED",
    regressionCounts:"RETAINED_IN_PRIVATE_LOGS_NOT_SUMMARIZED",unlistedFiles:"NOT_SCANNED",
    originalBuildReceiptUnchanged:true,sourcePayloadsAfterTests:"NOT_ALL_REHASHED",
    installedFilesChanged:false,servicesChanged:false,databaseMigrationOrEnrollmentInvoked:false,
    existingDeviceKeysOrKeychainRead:false,hostedRelayAttempted:false,
    trustedHubIdentity:"NOT_VERIFIED",liveExecutionAcceptance:"NOT_VERIFIED",
    signing:"NOT_VERIFIED",productionReady:false};
  fs.writeFileSync(path.join(stage,"local-enrollment-qualification.json"),JSON.stringify(report,null,2)+"\\n",
    {flag:"wx",mode:0o600});
  console.log(JSON.stringify(report,null,2));
} catch(e) {
  console.log(JSON.stringify({status:"NATIVE_ENROLLMENT_BUILD_STOPPED",
    reason:/^[A-Z][A-Z0-9_]{0,99}$/.test(e?.code||"")?e.code:"BUILD_OR_TEST_PREREQUISITE_FAILED",
    preserveAllFolders:true,doNotRetry:true,installedFilesChanged:false,
    servicesChanged:false,productionReady:false}));
  process.exitCode=1;
}
`;
  const command = `env -i HOME="$HOME" PATH="/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin" /opt/homebrew/opt/node@22/bin/node <<'GP_MINI_LOCAL_ENROLLMENT_BUILD'\n${script}\nGP_MINI_LOCAL_ENROLLMENT_BUILD\n`;
  return { command, script, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render(manifest) {
  const output = build(manifest), esc = s => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Mac mini · isolated local enrollment build</title>
<style>body{max-width:960px;margin:40px auto;padding:0 22px;font:16px/1.55 system-ui;color:#182434}h1{line-height:1.2}textarea{width:100%;height:340px;box-sizing:border-box;font:12px/1.4 monospace}section{border:1px solid #c9d4df;padding:18px;margin:20px 0}button{background:#123c62;color:white;border:0;padding:12px 18px;border-radius:5px}code{overflow-wrap:anywhere}</style>
<h1>Mac mini: build the local enrollment fix</h1><p><strong>Target: Mac mini Mac16,11 only—not the original Hub.</strong></p>
<section><h2>Scope</h2><p>This fetches the exact private source candidate, builds it in a new isolated folder, then runs the source and enrollment regression groups. The compiler uses explicit local identity, loopback operator access and an empty Clerk key. Test fixtures use test mode and a deliberately unusable fixture database address, not the installed Hub database.</p>
<p>It does not update, restart or uninstall the installed Hub. It does not enroll or replace either existing key, read their private files or Keychain entries, change counters/queues, contact the hosted relay, or alter Pi 1 or Pi 2. The existing local administrator will approve public-key enrollment only after a separately reviewed update.</p>
<p>Source pin: <code>${manifest.reviewCommit}</code><br>Source tree: <code>${manifest.reviewTree}</code><br>New source folder: <code>$HOME/${manifest.reviewFolder}</code></p></section>
<section><h2>Run once</h2><p>Copy the complete command into Terminal on the Mac mini. Keep Terminal open until the final JSON result. This is one foreground invocation, not a detached launcher or watcher. Do not interrupt or rerun it. Downloads and all native product builds may take several minutes. Existing services stay running; compilation still consumes CPU, memory and disk.</p>
<p>Requires the existing Node 22.23.3 and pnpm 10.26.1, working private GitHub fetch access, and at least 10 GiB free. It never upgrades tools. An occupied source destination is a stop, not permission to delete it.</p>
<button id="copy">Copy complete build command</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false">${esc(output.command)}</textarea></section>
<section><h2>Return only the final result</h2><p><code>NATIVE_BUILD_AND_REGRESSIONS_PASSED_NOT_ACCEPTED</code> qualifies compiled files and fixture checks only. On <code>STOPPED</code> or interruption, preserve all folders and report the first result; do not retry over them. Private logs remain under the build stage.</p>
<p>Native signatures, independently trusted Hub identity, real roundtrip/continuity, integrated SpiderClaw, PCM/VeriGate disposition, fresh owner-bound Pi 1 evidence and receiver acknowledgement remain unverified. No certification or production readiness is claimed.</p>
<p>Command checksum: <code>${output.sha256}</code>. This is a checksum, not a release signature.</p></section>
<script>document.getElementById("copy").onclick=async()=>{const t=document.getElementById("command");try{await navigator.clipboard.writeText(t.value);document.getElementById("status").textContent=" Command copied."}catch{t.focus();t.select();document.getElementById("status").textContent=" Selected; use Copy."}};</script></html>`;
}
module.exports = {build, render};
if (require.main === module) fs.writeFileSync(process.argv[3], render(JSON.parse(fs.readFileSync(process.argv[2],"utf8"))), {flag:"wx",mode:0o600});
