"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const esc = s => String(s).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build({ discoveryBinding, configTargetBinding } = {}) {
  if (discoveryBinding && configTargetBinding) throw Error("ONE_APPROVED_MODE_REQUIRED");
  const source = fs.readFileSync(path.join(__dirname, "mac-api-account-custody-readonly.cjs"), "utf8");
  let extension = "", invocation = "observer.exports.collect()";
  let reporter = "observer";
  const marker = configTargetBinding ? "GP_PROTECTED_HUB_CONFIG_TARGET_READONLY" :
    discoveryBinding ? "GP_SAME_CLUSTER_ACCOUNT_DISCOVERY_READONLY" : "GP_API_ACCOUNT_CUSTODY_READONLY";
  if (discoveryBinding || configTargetBinding) {
    const approval = require("./mac-same-cluster-account-discovery-readonly.cjs")
      .validateApprovalBinding(configTargetBinding || discoveryBinding);
    const extraSource = fs.readFileSync(path.join(__dirname, "mac-same-cluster-account-discovery-readonly.cjs"), "utf8");
    extension = `const discovery={exports:{}};\n(function(require,module,exports){\n${extraSource}\n})` +
      `(name=>name==="./mac-api-account-custody-readonly.cjs"?observer.exports:require(name),discovery,discovery.exports);\n`;
    reporter = "discovery";
    if (configTargetBinding) {
      const configSource = fs.readFileSync(path.join(__dirname, "mac-protected-hub-config-target-readonly.cjs"), "utf8");
      extension += `const comparison={exports:{}};\n(function(require,module,exports){\n${configSource}\n})` +
        `(name=>name==="./mac-api-account-custody-readonly.cjs"?observer.exports:` +
        `name==="./mac-same-cluster-account-discovery-readonly.cjs"?discovery.exports:require(name),comparison,comparison.exports);\n`;
      reporter = "comparison";
    }
    invocation = `${reporter}.exports.collect({approvalBinding:${JSON.stringify(approval)}})`;
  }
  const command = `node --input-type=commonjs <<'${marker}'\n` +
    `const observer={exports:{}};\n(function(require,module,exports){\n${source}\n})(require,observer,observer.exports);\n` +
    extension + `${invocation}.then(v=>console.log(JSON.stringify(v))).catch(e=>{\n` +
    `console.log(JSON.stringify(${reporter}.exports.failure(e)));process.exitCode=1;});\n` +
    `${marker}\n`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render(options = {}) {
  const { command, sha256 } = build(options), wider = !!options.discoveryBinding, config = !!options.configTargetBinding;
  const title = config ? "protected Hub configuration-target comparison" :
    wider ? "same-cluster account discovery" : "API account custody";
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac ${title} — read-only CPWEAEO</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:36px auto;padding:0 24px;color:#172331;background:#f6f8fb}section{background:white;padding:22px;border:1px solid #ced8e2;border-radius:10px;margin:20px 0}code{overflow-wrap:anywhere}.warning{padding:16px;background:#fff3da;border-left:5px solid #aa6400}button{font:inherit;border:0;border-radius:6px;background:#14548c;color:white;padding:12px 18px;cursor:pointer}textarea{width:100%;height:430px;box-sizing:border-box;font:12px/1.5 monospace;padding:14px;margin-top:14px}</style>
<h1>Mac ${title}</h1><p>CPWEAEO: ${config ? "locally parsed target, match flags and fingerprints only." : "metadata and aggregate account counts only."}</p>
<div class="warning"><strong>Preserve the existing accounts.</strong> An empty setup response does not prove deletion. Do not initialize accounts, add Clerk keys, retry Encode, rebuild, restart, migrate or restore.</div>
<section><h2>1. Prerequisites and scope</h2>
<p>Run only on your Mac, as the existing service owner, without sudo. Requires an already installed <code>psql</code>. No tools are installed.</p>
<p>The command identifies the owned API listener on 18080 and owned PostgreSQL listener on 5432, verifies its Unix socket, and matches the API's existing TCP sessions to PostgreSQL session metadata. It uses the existing OS-user identity, not app secrets, passwords or cloud Clerk.</p>
${config ? `<p><strong>Approved configuration-file read:</strong> after verifying the supplied cluster/API fingerprints, read only the existing protected <code>$HOME/GuardianPosseHub/.env.offline</code> file locally on the Mac. The file can contain credentials. Parse only its database target; do not extract or use the configured username/password. Do not upload or paste the file.</p>
<p>Require an owned directory and an owned, private, single-link regular file; reject symlinks or changed file bytes. Literal configuration only: no shell evaluation or overrides. Compare against only the pinned cluster's database catalog. A different configured endpoint is NOT connected to or inspected. Only localhost may be resolved, and only to verify loopback.</p>
<p>The original API-bound metadata/count preflight is rechecked first. The comparison returns match flags and a configured-database fingerprint when present on the pinned cluster. It returns no database names, credential values or file contents; it never opens a connection using the configuration's credentials.</p>` : wider ? `<p><strong>Separately approved wider scope:</strong> after matching the supplied cluster and API-database fingerprints, inspect other non-template databases on this SAME cluster, including the maintenance database if it is not the API target. Inspect only <code>platform_users</code> table metadata and aggregate counts. Every wider SQL connection verifies the cluster identifier before table inspection. No other clusters or other account tables are searched.</p>
<p>Maximum 12 other databases; exceeding this stops the command rather than silently truncating the search. Non-connectable databases, unsafe names, ambiguous tables, views, partitions, inheritance and row-level-security tables remain uncounted and explicit. A denied SQL read stops the command without changing authentication.</p>` :
`<p>A maintenance connection to <code>postgres</code> reads only cluster/session binding metadata. Account-table metadata and the aggregate count are queried only in the uniquely API-bound database. No other databases are searched for accounts.</p>`}
<p>All SQL transactions are read-only and rolled back. Existing PostgreSQL may log these connections/queries; reads acquire normal database locks. ${config ? "Only the approved protected configuration file is read locally. Its read-attempt/read flags are reported accurately; credential values are never returned or used for authentication. No account contents or separate signing-key files are inspected." : "No credential/configuration files, account contents or signing keys are inspected."} If local access is denied, the command stops without prompting or changing permissions.</p></section>
${wider ? "<p>The API binding is rechecked at preflight. The database list and counts are subsequent individual observations, not a cross-database atomic snapshot or identity recovery proof.</p>" : ""}
<section><h2>2. Copy, then paste into Mac Terminal</h2>
<button id="copy" type="button">Copy read-only command</button><span id="copy-status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Read-only Mac command">${esc(command)}</textarea>
<p>Transport checksum: <code>${sha256}</code>. This checksum is not a release signature or production qualification.</p></section>
<section><h2>3. Expected output</h2>
<p>One sanitized JSON line: <code>${config ? "PROTECTED_HUB_CONFIG_TARGET_COMPARED" : wider ? "SAME_CLUSTER_ACCOUNT_METADATA_OBSERVED" : "BOUND_DATABASE_ACCOUNT_METADATA_OBSERVED"}</code>. ${config ? "The targetComparison field distinguishes a configured target matching the API, another database on this cluster, a database absent from this cluster, and a different endpoint left unqueried. A configuration match is not recovery or historical-identity acceptance." : "Includes cluster/database fingerprints, account-table presence and aggregate counts."}${wider ? " A PARTIAL status identifies databases whose counts were not safe to obtain. Positive counts are possible store leads, not confirmation of your historical accounts. Database names and account contents are not returned." : config ? "" : " An unavailable cluster fingerprint remains null."}</p>
<p>Alternatively <code>STOPPED</code> with a fixed reason. Examples: local SQL access unavailable, no visible API database session, ambiguous binding or account table, or an unsupported table shape. Do not install tools, supply credentials, change access rules or rerun Encode to bypass a stop.</p>
<p>Return only that JSON line. Zero accounts, a missing table and a denied read are different outcomes. Even a successful observation does not prove this is the intended historical account store, which build is loaded, or PCM acceptance.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{const box=document.getElementById('command');try{await navigator.clipboard.writeText(box.value);document.getElementById('copy-status').textContent=' Copied. Paste into Mac Terminal.';}catch{box.focus();box.select();document.getElementById('copy-status').textContent=' Command selected. Press Command+C.';}});</script></html>`;
}
if (require.main === module) {
  const wider = process.argv[2] === "--same-cluster", config = process.argv[2] === "--config-target";
  const options = wider || config ? { [config ? "configTargetBinding" : "discoveryBinding"]: {
    expectedClusterFingerprint: process.argv[3],
    expectedBoundDatabaseFingerprint: process.argv[4]
  } } : {};
  const output = path.resolve(config ? "exports/mac-hub/mac-protected-hub-config-target-readonly.html" :
    wider ? "exports/mac-hub/mac-same-cluster-account-discovery-readonly.html" :
    "exports/mac-hub/mac-api-account-custody-readonly.html");
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, render(options));
  console.log(output);
}
module.exports = { build, render };
