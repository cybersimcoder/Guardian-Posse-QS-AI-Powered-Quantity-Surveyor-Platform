"use strict";
// Generates a private operator document, not an installer or a runtime change.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const ROOT = path.resolve(__dirname, "../..");
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const escape = value => String(value).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function render(source) {
  if (!Buffer.isBuffer(source) || source.length > 65536 || source.length < 1024) throw Error("INVALID_OBSERVER_BYTES");
  const digest = sha(source);
  const command = `gp_train_node=""
for gp_train_probe in /opt/homebrew/bin/node /usr/local/bin/node; do
  if [ -x "$gp_train_probe" ]; then gp_train_node="$gp_train_probe"; break; fi
done
if [ -n "$gp_train_node" ]; then
  /usr/bin/env -i HOME="$HOME" PATH=/usr/bin:/bin:/usr/sbin:/sbin "$gp_train_node" - "$HOME/Downloads/gp-mac-training-preflight.html" <<'GP_TRAINING_PREFLIGHT'
"use strict";
try {
  const fs = require("node:fs"), crypto = require("node:crypto");
  const input = process.argv[2], before = fs.lstatSync(input);
  if (!before.isFile() || before.isSymbolicLink() || before.uid !== process.getuid() ||
      (before.mode & 0o022) || before.size > 262144) throw Error("UNSAFE_HANDOFF");
  const fd = fs.openSync(input, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  let html;
  try {
    const same = s => s.dev === before.dev && s.ino === before.ino && s.size === before.size &&
      s.mtimeMs === before.mtimeMs && s.ctimeMs === before.ctimeMs;
    if (!same(fs.fstatSync(fd))) throw Error("HANDOFF_CHANGED");
    const bytes = Buffer.alloc(before.size); let offset = 0;
    while (offset < bytes.length) {
      const count = fs.readSync(fd, bytes, offset, bytes.length - offset, offset);
      if (!count) throw Error("HANDOFF_CHANGED"); offset += count;
    }
    if (!same(fs.fstatSync(fd)) || !same(fs.lstatSync(input))) throw Error("HANDOFF_CHANGED");
    html = bytes.toString("utf8");
  } finally { fs.closeSync(fd); }
  const matches = [...html.matchAll(/<script id="gp-training-observer-data" type="application\\/octet-stream">([A-Za-z0-9+/=]+)<\\/script>/g)];
  if (matches.length !== 1) throw Error("HANDOFF_PAYLOAD_MISSING_OR_AMBIGUOUS");
  const bytes = Buffer.from(matches[0][1], "base64");
  if (crypto.createHash("sha256").update(bytes).digest("hex") !== "${digest}")
    throw Error("OBSERVER_HASH_MISMATCH");
  const observer = { exports: {} };
  new Function("require", "module", "process", bytes.toString("utf8"))(require, observer, process);
  console.log(JSON.stringify(observer.exports.collect(), null, 2));
  process.exitCode = 2;
} catch {
  console.error("STOPPED: handoff missing, unsafe, changed or unreadable. No training or repair was attempted.");
  process.exitCode = 64;
}
GP_TRAINING_PREFLIGHT
else
  /usr/bin/printf '%s\\n' "STOPPED: existing Node was not found at either standard location. Do not install or reconfigure it; request a command for the existing qualified Node executable."
fi`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Read-only Mac training preflight</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:960px;margin:40px auto;padding:0 24px;color:#17293d}h1,h2{line-height:1.25}h2{margin-top:36px}.notice{padding:18px;border-left:5px solid #a66a00;background:#fff7e5}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f4f7;padding:18px;font-size:12px}code{overflow-wrap:anywhere}li{margin-bottom:10px}a{color:#075899}@media print{body{margin:0;max-width:none}}</style>
</head><body><h1>Read-only Mac training preflight</h1>
<p>For Jacob and Kojie's GP specialist training preparation. This is a supplementary observation handoff, not an installation SOP or authorization to train.</p>
<div class="notice"><strong>Prepared, not run on your Mac.</strong> The observer always reports <code>NOT_READY</code>: local metadata is not a verified target, corpus approval, a training run or installed-agent acceptance.</div>
<h2>1. Save this exact handoff</h2>
<p>Download this document and save it as <code>gp-mac-training-preflight.html</code> in your Mac's <code>Downloads</code> folder. Do not run from the browser preview. No source checkout, update or installation is needed.</p>
<h2>2. Run the read-only command</h2>
<p>Use an ordinary user Terminal, not sudo. The command uses an existing Node at a standard location, clears Node preload environment settings, verifies the observer hash below, then runs only that observer in memory. It does not execute HTML scripts, write a script file or contact a server. If the existing Node is elsewhere, stop and request an exact command for that existing executable; do not install or relink tools.</p>
<p>Observer SHA-256 (unsigned integrity pin, not an identity signature):<br><code>${digest}</code></p>
<pre>${escape(command)}</pre>
<h2>3. Read the output</h2>
<p>Exit code <strong>2 is expected</strong>: it means training remains unaccepted, not that repairs should run. Exit 64 means the command stopped. A Linux run, an Intel/Rosetta Node process, or root stops before filesystem inspection.</p>
<p>Without optional selections, the observer reports the native process architecture, Node version, total memory and home-volume free space. Model, Python and MLX locations remain <code>NOT_SELECTED</code>; it does not search for them.</p>
<p>With separately selected canonical absolute paths, it can inspect Python executable metadata, four fixed model filenames and at most 2,049 entries in one site-packages directory. It reports only MLX/MLX-LM version metadata, not unrelated filenames. Symlinked, writable or unexpectedly owned paths are refused. Missing standard safetensors names mean an unestablished layout, not proof of a damaged model.</p>
<p>Python is never executed, MLX is never imported, and model weights are not read, hashed or loaded. Metadata cannot prove Python/Metal functionality, memory adequacy, exact model identity or a valid training target.</p>
<h2>4. Retain and review the report</h2>
<p>The observer prints JSON only. It does not save or transmit a report. You may copy that JSON back for interpretation. It omits usernames, home paths, hostnames, credentials and arbitrary exception text. Do not attach .env files, private keys, customer records or model files.</p>
<ul><li>No package installation, model download or training.</li><li>No application configuration, customer-document or credential-body reads.</li><li>No subprocess, Python startup hook, GPU initialization, HTTP or database query.</li><li>No permissions, services, listeners, identity, receipt history or agent settings changed.</li><li>All approval, target attestation, actual training, evaluation, rollback and activation gates remain separately unverified.</li></ul>
<h2>Optional observer source</h2>
<p>The download is optional; the verified command above works directly from this document. If the browser blocks this download, do not retry an unverified network command.</p>
<p><a download="mac-training-preflight-readonly.cjs" href="data:application/octet-stream;base64,${source.toString("base64")}">Download the readable observer source</a></p>
<details><summary>Read the exact observer source</summary><pre>${escape(source.toString("utf8"))}</pre></details>
<p>Maintained source: <code>scripts/training/mac-training-preflight-readonly.cjs</code>. Optional CLI selections are <code>--model-root</code>, <code>--site-packages</code> and <code>--python-binary</code>; supply only existing, explicitly chosen canonical absolute paths. Do not guess the working installation root or alter paths to make checks pass.</p>
<script id="gp-training-observer-data" type="application/octet-stream">${source.toString("base64")}</script>
</body></html>`;
  return { html, command, observerSha256: digest };
}
function writeHandoff(folder) {
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(folder || "")) throw Error("NEW_OUTPUT_FOLDER_REQUIRED");
  const source = fs.readFileSync(path.join(__dirname, "mac-training-preflight-readonly.cjs"));
  const rendered = render(source);
  const parent = path.join(ROOT, "generated-artifacts");
  if (fs.realpathSync(parent) !== parent) throw Error("UNSAFE_OUTPUT_PARENT");
  const output = path.join(parent, folder);
  fs.mkdirSync(output, { mode: 0o700 });
  const manifest = { schema: "gp.mac.training-preflight-handoff.v1",
    status: "PREPARED_NOT_EXECUTED_ON_MAC", observerSha256: rendered.observerSha256,
    handoffSha256: sha(Buffer.from(rendered.html)), commandSha256: sha(Buffer.from(rendered.command)),
    targetAttestation: null, trainingRun: null, productionReady: false };
  for (const [name, bytes] of [["gp-mac-training-preflight.html", rendered.html],
    ["command.txt", rendered.command], ["manifest.json", JSON.stringify(manifest, null, 2) + "\n"]])
    fs.writeFileSync(path.join(output, name), bytes, { flag: "wx", mode: 0o600 });
  return { output, ...manifest };
}
module.exports = { render, writeHandoff };
if (require.main === module) {
  try {
    if (process.argv.length !== 3) throw Error("NEW_OUTPUT_FOLDER_REQUIRED");
    console.log(JSON.stringify(writeHandoff(process.argv[2])));
  } catch { console.error("HANDOFF_PREPARATION_STOPPED"); process.exitCode = 1; }
}
