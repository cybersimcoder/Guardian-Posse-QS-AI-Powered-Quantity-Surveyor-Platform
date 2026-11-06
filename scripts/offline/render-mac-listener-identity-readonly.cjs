"use strict";
const build = () => require("./render-mac-ownership-diagnostic-readonly.cjs").build({ runtimeIdentity: true });
const escape = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function render() {
  const { command, digest, commandSha256 } = build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac — read-only 8080 listener identity</title>
<style>body{font:16px/1.55 system-ui,sans-serif;max-width:960px;margin:40px auto;padding:0 22px;color:#17263a;background:#f6f8fb}section{background:white;border:1px solid #d9e0ea;padding:22px;margin:20px 0;border-radius:10px}textarea{width:100%;height:260px;box-sizing:border-box;font:12px/1.5 monospace}button{padding:10px 18px;background:#173e6c;color:white;border:0;border-radius:5px}code{overflow-wrap:anywhere}</style>
<h1>Read-only 8080 listener identity</h1>
<p>Guardian Posse Operations Manual supplement. Preparation and observation only; not installation, repair or startup authority.</p>
<section><h2>1. Preserve the working Mac</h2><p>Use the same Apple Silicon Mac as your normal user, without sudo, using existing trusted Node 22+. Leave all services running. Do not install tools or change permissions. The retained build is not inspected or re-audited.</p></section>
<section><h2>2. Copy and run once in Mac Terminal</h2><p>The maintained observer runs in memory; no helper installation is required.</p>
<button id="copy">Copy read-only command</button> <span id="copy-status" role="status"></span>
<p><textarea id="command" readonly spellcheck="false" aria-label="Complete read-only listener identity command">${escape(command)}</textarea></p>
<p>Observer SHA-256: <code>${digest}</code><br>Complete-command SHA-256: <code>${commandSha256}</code></p><p>Checksums are delivery integrity checks, not signatures.</p></section>
<section><h2>3. Return only the final JSON</h2><p>NOT_READY and exit code 20 are intentional. Preserve everything on UNKNOWN, CHANGED_PRESERVE or any refusal. Do not paste raw process output, configuration, logs or credentials.</p></section>
<section><h2>Configuration-management evidence checklist</h2><ul><li>Passive lsof observation of port 8080, accepting Darwin file-descriptor fields. At most eight process records.</li><li>Only for operator-owned listener records: ps PID/parent/owner/comm metadata (not arguments), followed by a narrowly selected lsof working-directory observation.</li><li>Returns allowlisted executable classes and coarse directory associations only. No PIDs, owner IDs, raw executable paths, working-directory paths, command arguments or environments are emitted.</li><li>Rechecks the listener PID/owner set for changes. At most eighteen subprocesses, five seconds and 64 KiB each, with a thirty-second collection budget and minimal environment. No sudo, retries or alternate probe.</li></ul></section>
<section><h2>Interpretation limits</h2><p>A reported nginx executable class would identify a likely gateway process, not its upstream or loaded configuration. A node class or Hub working directory does not prove which source or compiled bundle is loaded. A parent PID of 1 does not establish which launchd job supervises it. Snapshots are non-atomic: an unchanged listener set cannot exclude PID reuse or prove binary identity. Unknown records remain unknown; other-user processes are not inspected. NONE_OBSERVED is not a port reservation.</p></section>
<section><h2>Explicit exclusions</h2><p>No file-body reads, filesystem scans, configuration dumps, launchctl inspection, application execution, writes, service changes, permission changes, HTTP, database access, Pi contact, Git, source promotion, build audit, installation or cutover. Source identity, supervisor identity and gateway upstream stay separately unverified.</p></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("copy-status").textContent="Copied"}catch{e.focus();e.select();document.getElementById("copy-status").textContent="Selected; use your system Copy shortcut."}});</script></html>`;
}
module.exports = { build, render };
