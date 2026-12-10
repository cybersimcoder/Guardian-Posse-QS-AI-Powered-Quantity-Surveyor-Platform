"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const sha = text => crypto.createHash("sha256").update(text).digest("hex");
const escape = text => text.replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function build(options) {
  if (!Array.isArray(options?.relativeBackups) || options.relativeBackups.length !== 4 ||
      new Set(options.relativeBackups).size !== 4 ||
      options.relativeBackups.some(value => typeof value !== "string" ||
        !/^(?:Builds\/)?GuardianPosseHub-recovery\/backup_[a-f0-9]{24}$/.test(value)) ||
      typeof options.relativeCheckout !== "string" ||
      !/^GuardianPosseHub-install\.[A-Za-z0-9]+\/source-inventory-corrected$/.test(options.relativeCheckout))
    throw Error("EXPLICIT_OBSERVED_BACKUP_AND_CHECKOUT_BINDINGS_REQUIRED");
  const names = ["mac-api-account-custody-readonly.cjs", "mac-hub-retained-backup-integrity.cjs"];
  const sources = Object.fromEntries(names.map(name => {
    const text = fs.readFileSync(path.join(__dirname, name), "utf8");
    return ["./" + name, { text, sha256: sha(text) }];
  }));
  const script = `"use strict";
const sources = ${JSON.stringify(sources)};
const selection = ${JSON.stringify(options)};
const allowed = new Set(["node:fs","node:path","node:os","node:crypto","node:child_process"]);
const cache = new Map();
function load(name) {
  if (allowed.has(name)) return require(name);
  if (!Object.prototype.hasOwnProperty.call(sources,name)) throw Error("Unapproved import");
  if (cache.has(name)) return cache.get(name).exports;
  const item={exports:{}};cache.set(name,item);
  new Function("require","module","exports",sources[name].text)(load,item,item.exports);
  return item.exports;
}
(async()=>{
  let report;
  try {
    for (const item of Object.values(sources))
      if (require("node:crypto").createHash("sha256").update(item.text).digest("hex")!==item.sha256)
        throw Error("Delivery check");
    if (Number(process.versions.node.split(".")[0])<22) throw Error("Diagnostic Node");
    report=await load("./mac-hub-retained-backup-integrity.cjs").collectApiBoundRecovery({
      relativeBackups:selection.relativeBackups,
      expectedApiWorkingDirectory:require("node:path").join(require("node:os").homedir(),selection.relativeCheckout,"artifacts/api-server"),
      clientPath:"/opt/homebrew/opt/postgresql@16/bin/psql"
    });
  } catch {
    report={status:"DELIVERY_OR_OBSERVATION_STOPPED",rawErrorsReturned:false,filesWritten:false,
      servicesChanged:false,acceptedRecovery:"NOT_VERIFIED"};
  }
  report.productionReady=false;report.activationAuthorized=false;
  console.log(JSON.stringify(report,null,2));process.exitCode=20;
})();`;
  const command = `/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node --input-type=commonjs <<'GP_HUB_BACKUP_INTEGRITY'\n${script}\nGP_HUB_BACKUP_INTEGRITY\n`;
  return { command, script, commandSha256: sha(command) };
}

function render(options) {
  const delivery = build(options);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Jacob Hub — backup integrity and database binding</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:900px;margin:32px auto;padding:0 22px;color:#172331;background:#f7f9fc}h1{line-height:1.2}section{background:white;border:1px solid #d5deeb;border-radius:8px;padding:20px;margin:18px 0}textarea{width:100%;box-sizing:border-box;height:240px;font:12px/1.5 monospace}button{padding:12px 18px;background:#173e6c;color:white;border:0;border-radius:5px;font:inherit;cursor:pointer}code{overflow-wrap:anywhere}</style></head>
<body><h1>Jacob Hub: backup integrity and database binding</h1>
<p>Guardian Posse Operations Manual diagnostic supplement. Operator-approved read-only verification only; no backup creation, archive execution, restoration or installation.</p>
<section><h2>1. Preserve the working Mac</h2><p>Run on the same MacBook Pro, as your normal user without sudo, with the same existing Node 22+ selection. Leave the Hub running. Uses the existing Homebrew PostgreSQL 16 psql client; if missing or refused, stop. No tools, credentials or settings are installed or changed.</p></section>
<section><h2>2. Copy and run once in Terminal</h2><button id="copy">Copy read-only command</button><p id="status" role="status"></p>
<textarea id="command" readonly spellcheck="false" aria-label="Complete backup integrity command">${escape(delivery.command)}</textarea>
<p>Command SHA-256: <code>${delivery.commandSha256}</code>. These checksums are delivery checks, not independent release signatures.</p></section>
<section><h2>3. Return only final JSON</h2><p>Allow about two minutes. Exit 20 is intentional, including on refused checks. Keep files, services and permissions unchanged on any STOPPED, mismatch or unknown result. Return the JSON or error, never database contents, connection strings or client stderr.</p></section>
<section><h2>Configuration-management evidence checklist</h2><ul>
<li>Unique current-user Node listener on 18080 must have the previously observed API working directory before and after each identity collection. Uses only known local PostgreSQL port 5432 and an owned Unix socket. No port scan or .env read.</li>
<li>Correlates the API's existing loopback TCP sessions with PostgreSQL session metadata. Ambiguous databases, unavailable peer authentication, missing cluster identity or drift cause a stop. Does not search other account stores or choose a database from a conventional folder.</li>
<li>Uses current OS-user authentication with password files, services and rc files disabled. Each SQL session is noninteractive, read-only, bounded and rolled back. Queries only system/session/database identity metadata; no application tables or account counts.</li>
<li>Only the four previously observed backup sets are selected, without directory scans. Reads their receipt JSON and streams SHA-256 over the dump, archive list and schema-review bytes. Does not parse/execute SQL or invoke pg_restore. At most 64 KiB per receipt, 128 MiB per file and 256 MiB per run; time budget checked between file reads.</li>
<li>Checks observed owner/mode/type/link metadata, file/receipt/directory stability and selected paths. Returns only per-file comparison results and hashed database identity. No raw payload, role/database names, connection details or credentials are returned.</li>
<li>Repeats API/database binding after hashing. If it changes or fails, database-match claims are cleared while completed checksum results remain visible. These are separate observations, not an atomic snapshot, executable attestation or authenticated sensor evidence.</li>
</ul></section>
<section><h2>Selected retained backup sets</h2><ul>${options.relativeBackups.map(value => `<li><code>$HOME/${escape(value)}</code></li>`).join("")}</ul></section>
<section><h2>Limits</h2><p>Checksums matching an unsigned receipt do not authenticate its author. Matching database identity does not establish freshness, current record coverage, keys/configuration/model recovery or a successful restore. Normal OS/PostgreSQL logging and accounting may occur. No service restart, schema/application write, backup creation, restore, account initialization, model operation, telemetry capture or cutover is authorized. Recovery remains NOT_VERIFIED and productionReady remains false.</p></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const area=document.getElementById("command");try{await navigator.clipboard.writeText(area.value);document.getElementById("status").textContent="Copied — paste into Terminal on the MacBook Pro."}catch{area.focus();area.select();document.getElementById("status").textContent="Command selected — use Copy, then paste into Terminal."}});</script></body></html>`;
}
module.exports = { build, render };
