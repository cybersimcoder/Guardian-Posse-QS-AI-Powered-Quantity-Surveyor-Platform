"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const escape = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function build({ candidateBinding } = {}) {
  if (candidateBinding !== undefined && (!candidateBinding ||
      !/^[a-f0-9]{40}$/.test(candidateBinding.sourceCommit || "") ||
      !/^GuardianPosseHub-isolated-build\.[A-Za-z0-9]+$/.test(candidateBinding.stageFolder || "") ||
      candidateBinding.buildParentFolder !== undefined ||
      !["receiptSha256", "sourceInventorySha256", "postbuildSourceInventorySha256",
        "artifactInventorySha256"].every(k => /^[a-f0-9]{64}$/.test(candidateBinding[k] || ""))))
    throw Error("INVALID_INSTALLATION_PREFLIGHT_BINDING");
  const bytes = fs.readFileSync(path.join(__dirname, "mac-installation-preflight-readonly.cjs"));
  const digest = crypto.createHash("sha256").update(bytes).digest("hex");
  const dependencies = {};
  if (candidateBinding) for (const name of ["mac-generated-timestamp-guard.cjs", "mac-nucleus-postbuild-readonly.cjs"]) {
    const content = fs.readFileSync(path.join(__dirname, name));
    dependencies["./" + name] = { base64: content.toString("base64"),
      sha256: crypto.createHash("sha256").update(content).digest("hex") };
  }
  const context = candidateBinding ? { sourceCommit: candidateBinding.sourceCommit,
    stageFolder: candidateBinding.stageFolder } : undefined;
  const script = `const source = Buffer.from('${bytes.toString("base64")}', 'base64');
if (require('node:crypto').createHash('sha256').update(source).digest('hex') !== '${digest}')
  throw Error('STOP: preflight delivery checksum mismatch');
const dependencies=${JSON.stringify(dependencies)}, loaded={};
function trustedRequire(name){
  if(!Object.hasOwn(dependencies,name))return require(name);
  if(Object.hasOwn(loaded,name))return loaded[name].exports;
  const entry=dependencies[name], bytes=Buffer.from(entry.base64,'base64');
  if(require('node:crypto').createHash('sha256').update(bytes).digest('hex')!==entry.sha256)
    throw Error('STOP: preflight dependency checksum mismatch');
  const item={exports:{}};
  new Function('require','module','exports',bytes.toString('utf8'))(trustedRequire,item,item.exports);
  loaded[name]=item;return item.exports;
}
const module = { exports: {} };
new Function('require', 'module', 'exports', source.toString('utf8'))(trustedRequire, module, module.exports);
try {
  ${candidateBinding ? `const candidateMetadata=trustedRequire('./mac-nucleus-postbuild-readonly.cjs').collect({
    binding:${JSON.stringify(candidateBinding)},captureBindingsOnly:true,budgetBytes:96*1024**2,budgetMs:30000});` : ""}
  const report=module.exports.collect(${context ? `{candidateContext:${JSON.stringify(context)}}` : ""});
  ${candidateBinding ? `report.candidateMetadata=candidateMetadata;
  report.candidatePayloadAudit="PREVIOUS_OPERATOR_RETURNED_COMPLETENESS_NOT_REPEATED";
  report.metadataHashCorrespondenceIsReleaseSigning=false;` : ""}
  console.log(JSON.stringify(report));process.exitCode = 20;
} catch(e) {
  const reason=typeof e.code==="string"&&/^[A-Z][A-Z0-9_]{0,99}$/.test(e.code)?e.code:"PREFLIGHT_OBSERVATION_FAILED";
  console.log(JSON.stringify({status:"STOPPED",reason,writesPerformed:false,productionReady:false}));process.exitCode=21;
}`;
  const command = `/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node --input-type=commonjs <<'GP_MAC_INSTALL_PREFLIGHT'\n${script}\nGP_MAC_INSTALL_PREFLIGHT\n`;
  return { digest, script, command, commandSha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render(options = {}) {
  const { digest, command, commandSha256 } = build(options), candidate = options.candidateBinding;
  const reference = candidate?.sourceCommit || require("./mac-installation-preflight-readonly.cjs").SOURCE_REFERENCE;
  const stage = candidate?.stageFolder || "GuardianPosseHub-isolated-build.P9N64Y";
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac installation — read-only preflight</title><style>body{font:16px/1.55 system-ui,sans-serif;max-width:960px;margin:40px auto;padding:0 22px;color:#17263a;background:#f6f8fb}h1{line-height:1.2}section{background:white;border:1px solid #d9e0ea;padding:22px;margin:20px 0;border-radius:10px}textarea{width:100%;height:300px;box-sizing:border-box;font:12px/1.5 monospace}button{padding:10px 18px;background:#173e6c;color:white;border:0;border-radius:5px;cursor:pointer}code{overflow-wrap:anywhere}.warning{border-left:5px solid #bd7c16}</style>
<h1>Mac installation: read-only preflight</h1><p>Observation only — not installation authorization. This supplements <code>docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md</code>, the operator starting point.</p>
<section class="warning"><strong>Protect the working Mac.</strong><p>Run only in Mac Terminal, as your normal user, without sudo. Use your existing trusted Node 22+; do not install or upgrade tools for this check. Preserve completed stage <code>${escape(stage)}</code> and its receipts. It must not be rebuilt, resumed, moved or used as a mutable installation directory.</p><p>Source reference: <code>${escape(reference)}</code>. ${candidate ? "This is your verified candidate, not a claim about live master or the installed runtime." : "This is a historical reference, not a claim about live master."}</p></section>
<section><h2>Numbered operator procedure</h2><ol><li>Use the same physical Mac where the retained build was verified. Leave the working Hub and services running.</li><li>Copy and run the complete command below once; no helper files need to be installed.</li><li>Return only its one sanitized JSON line. Do not return configuration files, logs or database archives.</li><li>Preserve everything on <code>STOPPED</code>, <code>UNKNOWN</code>, <code>UNSAFE</code> or <code>DIFFERENT_PRESERVE</code>; do not repair, update, restart or delete anything to bypass the observation.</li></ol></section>
<section><h2>Configuration-management evidence checklist</h2><ul>
${candidate ? `<li>Reads only the four fixed build metadata files, checks all four inventory/receipt hashes against your returned bindings, and rereads metadata for stability. At most 96 MiB with a 30-second budget checked during metadata collection. Source/output payloads are not rehashed and candidate code is never imported.</li>` : ""}
<li>Apple Silicon, normal-user context and current Node version.</li><li>Conventional working Hub location <code>$HOME/GuardianPosseHub</code> and known review/recovery folder metadata; application configuration permissions without reading its contents.</li><li>Free disk space, FileVault status, and bounded read-only Git checkout/commit identity. Git status/diff is not run.</li><li>Hub-linked source folder presence and passive local listener metadata for reference ports 8080 and 18080 only—not all twelve frontend ports.</li></ul><p>The conventional Hub folder is not discovered process identity. Listener presence does not identify a service or prove a port is configured, free or reserved. Folder presence does not prove applications work or backups exist. Working-tree changes, launchd ownership, effective ACL access and database/recovery readiness remain unverified. A different working commit must be preserved, never automatically updated.</p><p>At most five OS observation subprocesses run, each capped at ten seconds and 64 KiB output; they receive a minimal environment without operational credentials. No fallback, sudo retry or service mutation.</p></section>
<section><h2>What it never does</h2><p>No builds, resume attempts, package-manager calls, application-code execution, HTTP requests, database queries, backups/restores, service changes, private-key/application-configuration-body reads, Pi contact or target file writes. Git may read its own repository metadata/configuration; no credential values are requested or emitted. Worktree status/diff is omitted to avoid repository-defined filter execution. Native observation subprocesses may run; they are not application startup. No raw subprocess errors, private filenames, usernames, process IDs or credentials are returned.</p></section>
<section><h2>Copy into Mac Terminal</h2><p>Copy the entire command below. It carries the observers in memory, so no newer helper needs to exist on the Mac. The embedded SHA-256 catches delivery changes; it is not a release signature.</p><button id="copy">Copy preflight command</button> <span id="copy-status" role="status"></span><p><textarea id="command" readonly spellcheck="false" aria-label="Complete read-only Mac preflight command">${escape(command)}</textarea></p><p>Observer SHA-256: <code>${digest}</code><br>Complete-command SHA-256: <code>${commandSha256}</code></p></section>
<section><h2>Return only the sanitized JSON</h2><p>The expected report remains <code>NOT_READY</code> even when all metadata checks succeed. Exit code 20 is intentional. <code>MISSING</code>, <code>UNSAFE</code>, <code>UNKNOWN</code> and <code>DIFFERENT_PRESERVE</code> are observations to review — not permission to repair, delete or update anything. A cloud or non-Apple-Silicon invocation stops before native probes.</p><p>Paste only the final JSON into the chat. Do not send <code>.env</code> files, credentials, private keys, database archives or raw service logs.</p></section>
<section><h2>Remaining installation and commissioning evidence</h2><p>Review applicable toolchain/release qualification, recovery and schema review, exact runtime and selected-port ownership, and the proposed installation/rollback plan before any host changes. Login, data, application workflows and native Nucleus/PCM behavior require separately authorized runtime qualification. Preserve Pi identities; no device contact is part of this check. Previously passed build/completeness checks stay recorded and are not repeated here. This preflight does not authorize installation, activation, schema changes or cutover.</p></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("copy-status").textContent="Copied"}catch{e.focus();e.select();document.getElementById("copy-status").textContent="Selected; use your system Copy shortcut."}});</script></html>`;
}
module.exports = { build, render };
