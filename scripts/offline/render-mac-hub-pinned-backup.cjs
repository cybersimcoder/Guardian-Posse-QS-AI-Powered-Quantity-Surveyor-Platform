"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const esc = s => String(s).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MARKER = "GP_PINNED_MAC_DATABASE_BACKUP";
function executionSettings(execution = {}) {
  const serverVersion = execution.serverVersion ?? "160014";
  const relative = execution.relativeApiWorkingDirectory;
  if (!["160014", "150018"].includes(serverVersion) ||
      (relative !== undefined && (typeof relative !== "string" ||
       !/^GuardianPosseHub-install\.[A-Za-z0-9]+\/source-inventory-corrected\/artifacts\/api-server$/.test(relative))) ||
      (serverVersion === "150018" && !relative))
    throw Error("EXPLICIT_BACKUP_SERVER_AND_API_PROFILE_REQUIRED");
  return { serverVersion, relativeApiWorkingDirectory: relative };
}
function build(approvalBinding, execution = {}) {
  const approval = require("./mac-same-cluster-account-discovery-readonly.cjs").validateApprovalBinding(approvalBinding);
  const settings = executionSettings(execution);
  const modules = [
    ["custody", "mac-api-account-custody-readonly.cjs"],
    ["shared", "mac-same-cluster-account-discovery-readonly.cjs"],
    ["core", "mac-hub-local-db-preflight.cjs"],
    ["storage", "mac-hub-recovery-preflight.cjs"],
    ["backup", "mac-hub-pinned-backup.cjs"]
  ];
  const sources = Object.fromEntries(modules.map(([, file]) => {
    const text = fs.readFileSync(path.join(__dirname, file), "utf8");
    return ["./" + file, { text, sha256: crypto.createHash("sha256").update(text).digest("hex") }];
  }));
  // Legacy recovery helpers auto-run when argv.length===1: suppress their CLI
  // entry points; ONLY the approved pinned backup collector is invoked.
  const command = `/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node --input-type=commonjs <<'${MARKER}'\n` +
    `process.argv=[process.argv[0],"gp-pinned-mac-backup"];\n` +
    `const sources=${JSON.stringify(sources)};\n` +
    `const cache=new Map(),allowed=new Set(["node:fs","node:os","node:path","node:crypto","node:dns/promises","node:child_process"]);\n` +
    `function load(name){if(allowed.has(name))return require(name);if(!Object.prototype.hasOwnProperty.call(sources,name))throw Error("Unapproved import");if(cache.has(name))return cache.get(name).exports;const item={exports:{}};cache.set(name,item);new Function("require","module","exports",sources[name].text)(load,item,item.exports);return item.exports;}\n` +
    `(async()=>{let backup;try{\n` +
    `for(const item of Object.values(sources))if(require("node:crypto").createHash("sha256").update(item.text).digest("hex")!==item.sha256)throw Error("Delivery check");\n` +
    `backup=load("./mac-hub-pinned-backup.cjs");\n` +
    `const result=await backup.collect({approvalBinding:${JSON.stringify(approval)},serverVersion:${JSON.stringify(settings.serverVersion)}` +
    (settings.relativeApiWorkingDirectory ? `,expectedApiWorkingDirectory:require("node:path").join(require("node:os").homedir(),${JSON.stringify(settings.relativeApiWorkingDirectory)}),clientPath:"/opt/homebrew/opt/postgresql@16/bin/psql"` : "") +
    `});console.log(JSON.stringify(result));process.exitCode=20;\n` +
    `}catch(error){console.log(JSON.stringify(backup?backup.failure(error):{status:"STOPPED",reason:"DELIVERY_CHECK_FAILED",localFilesWritten:false,productionReady:false,activationAuthorized:false}));process.exitCode=1;}})();\n${MARKER}\n`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render(approval, execution = {}) {
  const { command, sha256 } = build(approval, execution);
  const settings = executionSettings(execution);
  const version = settings.serverVersion === "150018" ? "15.18" : "16.14";
  const clientMajor = version.split(".")[0];
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac recovery qualification — pinned backup and archive review preparation</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:36px auto;padding:0 24px;color:#172331;background:#f6f8fb}section{background:white;padding:22px;border:1px solid #ced8e2;border-radius:10px;margin:20px 0}code{overflow-wrap:anywhere}.warning{padding:16px;background:#fff3da;border-left:5px solid #aa6400}button{font:inherit;border:0;border-radius:6px;background:#14548c;color:white;padding:12px 18px;cursor:pointer}textarea{width:100%;height:430px;box-sizing:border-box;font:12px/1.5 monospace;padding:14px;margin-top:14px}</style>
<h1>Mac recovery qualification: backup first</h1><p>Guardian Posse Operations Manual diagnostic supplement — writes new private recovery files, not the working database.</p>
<div class="warning"><strong>Approved scope: fresh local backup only.</strong> Creates the archive and local review material. It does <strong>not</strong> authorize or execute a restore, create a test database, initialize an account, upgrade PostgreSQL, restart, cut over or call Encode.</div>
<section><h2>1. Prerequisites and effects</h2>
<p>Run only on the Apple Silicon Mac as the existing service owner, without sudo, using the same existing Node 22+ selection. The selected API/PostgreSQL profile is 18080/5432, PostgreSQL ${version}. Both supplied cluster and API-database fingerprints must match before backup.${settings.relativeApiWorkingDirectory ? " The observed API working directory and database identity are rechecked after local confirmation and around the dump. No diagnostic account counts are collected." : ""}</p>
<p>Uses OS-user PostgreSQL authentication only, with password/service files disabled. Does not read <code>.env.offline</code>, copy signing keys or use configured database passwords. Selects already installed, owned, non-writable Homebrew PostgreSQL ${clientMajor} dump/restore clients with matching actual versions. A working psql query is not proof of dump/restore compatibility. No installation, major-version substitution or global link changes.</p>
<p>Requires FileVault startup protection, a protected target volume, adequate free space and safe directory ownership/permissions/ACLs. The command asks for the non-secret confirmation <code>MAC_LOCAL_BACKUP_ONLY</code>. Type it only after confirming <code>$HOME/GuardianPosseHub-recovery</code> is excluded from cloud sync and external backup/export. This is your attestation, not independent proof of sync exclusion. Do not type a password.</p>
<p>Creates a new owner-only random directory under <code>$HOME/GuardianPosseHub-recovery</code>, never overwriting existing files. Writes <code>database.dump</code>, <code>archive-list.txt</code>, <code>schema-review.sql</code> and private intent/result receipts. These files contain sensitive database data or schema: <strong>keep all of them on the Mac; do not upload or paste them</strong>.</p>
<p>The database dump uses its own consistent snapshot and normal read locks, adding read/disk load. Ownership and grant metadata are retained in the archive and full schema-review extraction. Existing services may log metadata/backup queries. The working database receives no DML/schema writes. Guarded source metadata and socket identity are rechecked around the dump; observations are non-atomic and not cryptographic attestation of the dump connection. Cluster role definitions, application files, models and signing keys are not included.</p>
<p>Each dump/extraction tool is bounded to five minutes. On failure, retain private partial files and return the sanitized result. Do not delete artifacts, change permissions, install clients, retry automatically or restore to bypass a stop.</p></section>
<section><h2>2. Copy and paste once into Mac Terminal</h2>
<button id="copy" type="button">Copy approved backup command</button><span id="copy-status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Pinned Mac database backup command">${esc(command)}</textarea>
<p>After pasting, wait for the confirmation prompt, type <code>MAC_LOCAL_BACKUP_ONLY</code> yourself and press Return. Ordinary spaces/tabs around the phrase are accepted; words and capitalization must still match exactly. Leading blank lines from paste are ignored, never accepted as approval. An incorrect nonempty answer or Ctrl+C stops the operation. If you cannot confirm the exclusion, stop.</p>
<p>Transport checksum: <code>${sha256}</code>. Not a release signature or evidence of recoverability.</p></section>
<section><h2>3. Expected output and restore gate</h2>
<p><code>BACKUP_RETAINED_ARCHIVE_REVIEW_PENDING</code> with the two source fingerprints, a generated private location and SHA-256/size for the archive and review files. <code>pg_restore --list</code> and SQL extraction establish readability only; the extracted schema is <strong>not executed</strong>.</p>
<p>Success still exits with code 20 because recovery is not accepted. Alternatively <code>STOPPED</code> exits 1, with a fixed reason and whether private partial files may exist. Return only the JSON line, not terminal prompts, records, schema SQL, archives or raw errors.</p>
<p><strong>Restore remains blocked and separately authorized:</strong> review the actual retained archive's executable schema before requesting isolated-restore approval. A later restore must bind these exact bytes and target only a new recovery-test database. Backup existence or readability is not accepted recovery. Never point restore at the original database.</p>
<p>No local account creation, source activation, service restart, Encode retry or PCM acceptance follows from this backup receipt.</p></section>
<section><h2>Configuration-management evidence checklist</h2><ul><li>Approved source fingerprints and exact selected server version matched guarded metadata.</li><li>Existing same-major dump/restore tools passed executable metadata and matching-version checks.</li><li>FileVault, source/backup volumes, ownership, permissions, ACLs and free space passed; local storage exclusion was explicitly attested, not independently proven.</li><li>New private paths only; prior backups preserved; dump/list/schema hashes and observed versions retained in the unsigned result receipt.</li><li>No restore, schema execution, upgrade, service activation or production acceptance authorized. Keep any partial files on a stop.</li></ul></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{const box=document.getElementById('command');try{await navigator.clipboard.writeText(box.value);document.getElementById('copy-status').textContent=' Copied. Paste into Mac Terminal.';}catch{box.focus();box.select();document.getElementById('copy-status').textContent=' Command selected. Press Command+C.';}});</script></html>`;
}
if (require.main === module) {
  const approval = { expectedClusterFingerprint: process.argv[2], expectedBoundDatabaseFingerprint: process.argv[3] };
  const output = path.resolve("exports/mac-hub/mac-hub-pinned-backup-space-tolerant.html");
  fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, render(approval)); console.log(output);
}
module.exports = { build, render, MARKER, executionSettings };
