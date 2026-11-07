"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const sha=s=>crypto.createHash("sha256").update(s).digest("hex");
const escape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function build(){
  const source=fs.readFileSync(path.join(__dirname,"mac-hub-filename-inspection.py"),"utf8");
  const refusal=JSON.stringify({status:"PREPARATION_ONLY_NOT_ARMED",filenameInspectionExecuted:false,
    databaseConnections:0,configContentsRead:false,localFilesWritten:false,catalogHelperArmed:false});
  // No arming option: another explicit approval and a newly reviewed handoff
  // are required. Even the embedded Python entrypoint remains disabled.
  const command=`if [ 'PREPARATION_ONLY' = 'SEPARATELY_APPROVED' ]; then
/usr/bin/env -i HOME="$HOME" PATH="/usr/bin:/bin" /usr/bin/python3 -I -S -B - <<'GP_FILENAME_PREPARATION_ONLY'
${source}
GP_FILENAME_PREPARATION_ONLY
else
/usr/bin/printf '%s\\n' '${refusal}'
fi
`;
  return {command,armed:false,sourceSha256:sha(source),commandSha256:sha(command)};
}
function render(){
  const b=build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub — Filename Inspection Preparation Only</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 22px;font:16px/1.6 system-ui;color:#182332;background:#f6f8fa}section{background:white;border:1px solid #ccd5df;padding:20px;margin:20px 0}.notice{padding:18px;background:#fff3d9;border-left:4px solid #a56c00}textarea{width:100%;height:340px;font:12px/1.5 monospace;box-sizing:border-box}code{overflow-wrap:anywhere}</style>
<h1>Filename inspection — preparation only</h1>
<p class="notice"><strong>NOT ARMED. Do not run this as an inspection.</strong> Preparation was approved; Mac execution was not. No directory on the Mac has been inspected. The command below only prints a disabled status.</p>
<section><h2>1. Numbered operator SOP</h2><ol>
<li>Start from the existing Operations Manual archive-review work instruction and catalog-review scope, section 8. This is a companion review sheet, not an installer.</li>
<li>Keep execution paused until filename-only inspection is separately approved and an existing Python 3.8+ interpreter is confirmed. Its availability and the Mac execution path have not been witnessed here. Do not install tools or accept a developer-tool provisioning prompt.</li>
<li>A future approved inspection covers only <code>$HOME/GuardianPosseHub</code> in the OS account's home. Stop if absent, not a directory, a symlink, inaccessible, changed during inspection, or larger than 64 immediate entries. Never search another location.</li>
<li>Names and file types stay in the local terminal. No recursion, followed child symlinks, opened entry contents, sourced settings, database connection, file write or service change. Ordinary directory access times may update.</li>
<li>Return only an operator-selected existing configuration-file path relative to home, or a fixed STOP reason. Do not upload the listing or file contents. The inspector does not identify a configuration file automatically.</li>
</ol></section>
<section><h2>2. Configuration-management evidence</h2>
<p>Maintained source SHA-256: <code>${b.sourceSha256}</code></p>
<p>Exact disabled command SHA-256: <code>${b.commandSha256}</code></p>
<p>Checksums are not signatures. Synthetic workspace tests do not establish witnessed Mac execution.</p></section>
<section><h2>3. Visible disabled command</h2>
<p>No copy/run button is provided. Both the shell gate and embedded Python entrypoint are disabled. There is no command-line arming option.</p>
<textarea readonly aria-label="Disabled filename-inspection command" spellcheck="false">${escape(b.command)}</textarea></section>
<section><h2>4. Authority remains unchanged</h2>
<p>Catalog helper NOT ARMED; semantic approval NOT_ESTABLISHED; restore approval NOT_GRANTED; recovery NOT_VERIFIED. No activation, restart, Encode or Pi action is authorized.</p></section></html>`;
}
module.exports={build,render};
