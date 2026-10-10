import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const escape = text => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const names = [
  "scripts/offline/mac-hub-codebook.mjs",
  "scripts/offline/publish-nucleus-codebook.mjs",
  "lib/nucleus-sdk/dist/codebookBuilder.js",
  "lib/nucleus-sdk/dist/codec.js",
  "lib/nucleus-sdk/dist/fastCodec.js",
  "lib/nucleus-sdk/dist/roundtripEvidence.js",
];

export function renderHandoff({ root = workspace, output = path.join(workspace, "docs/offline-edition/generated/MAC_HUB_CODEBOOK_SOURCE_HANDOFF.html") } = {}) {
  const payload = names.map(name => {
    const file = path.join(root, name);
    if (!fs.lstatSync(file).isFile() || fs.lstatSync(file).isSymbolicLink()) throw Error(`Missing regular source file: ${name}`);
    return { name, bytes: fs.readFileSync(file) };
  });
  // Imported .js files are ESM even without a monorepo or pnpm installation.
  payload.push({ name: "lib/nucleus-sdk/dist/package.json", bytes: Buffer.from('{"type":"module","private":true}\n') });
  payload.push({
    name: "README.md",
    bytes: fs.readFileSync(path.join(root, "scripts/offline/MAC-HUB-CODEBOOK-PUBLICATION.md")),
  });
  const manifest = {
    schema: "gp.mac-hub-codebook-source-snapshot.v1",
    status: "UNSIGNED_OPERATOR_REVIEW_SOURCE_NOT_A_RELEASE",
    signature: "NOT_PROVIDED", productionReady: false,
    custody: "NO_CORPUS_CREDENTIALS_PRIVATE_KEYS_OR_INSTALLED_STATE",
    runtime: "Node 20+; preparation additionally requires native macOS ARM64",
    scope: "Isolated tools only; no installer, service restart, database write or activation",
    files: payload.map(({ name, bytes }) => ({ name, bytes: bytes.length, sha256: hash(bytes) })),
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2) + "\n");
  const snapshotDigest = hash(manifestBytes);
  payload.push({ name: "source-manifest.json", bytes: manifestBytes });
  const archiveName = `GP_MAC_HUB_CODEBOOK_SOURCE_${snapshotDigest.slice(0, 16)}.zip`;
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "gp-codebook-handoff-build-"));
  let archive;
  try {
    const stage = path.join(temporary, "payload");
    fs.mkdirSync(stage);
    for (const { name, bytes } of payload) {
      const target = path.join(stage, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, bytes, { flag: "wx" });
    }
    const destination = path.join(temporary, "snapshot.zip");
    // Standard-library ZIP, fixed timestamps/modes, explicit file list, no external source.
    const pack = spawnSync("python3", ["-c",
      "import sys,json,pathlib,zipfile\nroot=pathlib.Path(sys.argv[1])\nwith zipfile.ZipFile(sys.argv[2],'w') as z:\n for name in json.loads(sys.argv[3]):\n  i=zipfile.ZipInfo('gp-nucleus-codebook-tools/'+name,(1980,1,1,0,0,0));i.create_system=3;i.external_attr=0o100600<<16;i.compress_type=zipfile.ZIP_DEFLATED\n  z.writestr(i,(root/name).read_bytes())",
      stage, destination, JSON.stringify(payload.map(row => row.name))], { encoding: "utf8" });
    if (pack.error || pack.status !== 0) throw Error(`Source ZIP generation failed: ${pack.error?.message ?? pack.stderr}`);
    archive = fs.readFileSync(destination);
  } finally { fs.rmSync(temporary, { recursive: true, force: true }); }
  const archiveDigest = hash(archive);
  const command = `/bin/bash <<'GP_CODEBOOK_SOURCE_STAGE'
archive="$HOME/Downloads/${archiveName}"
expected="${archiveDigest}"
if [ ! -f "$archive" ] || [ -L "$archive" ]; then
  printf 'STOP: save the ZIP from the handoff document into Downloads with its original filename.\\n' >&2
  exit 1
fi
actual="$(/usr/bin/shasum -a 256 "$archive")" || exit 1
actual="\${actual%% *}"
if [ "$actual" != "$expected" ]; then
  printf 'STOP: source archive checksum mismatch; nothing extracted.\\n' >&2
  exit 1
fi
umask 077
stage="$(/usr/bin/mktemp -d "$HOME/gp-nucleus-codebook-tools.XXXXXX")" || exit 1
if ! /usr/bin/unzip -q "$archive" -d "$stage"; then
  printf 'STOP: extraction failed; inspect the new stage only.\\n' >&2
  exit 1
fi
printf '\\nSource snapshot staged only. No codebook created or activated.\\n'
printf 'Review README.md and source-manifest.json under:\\n%s\\n' "$stage/gp-nucleus-codebook-tools"
printf '\\nAfter reviewing and approving this evaluation source, run:\\n'
printf 'node "%s/gp-nucleus-codebook-tools/scripts/offline/mac-hub-codebook.mjs" --approval-id MAC-HUB-OS-TRAINING-20261007 --out /Users/Shared/nucleus-hub-candidate-20261007\\n' "$stage"
GP_CODEBOOK_SOURCE_STAGE`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub codebook — isolated source handoff</title>
<style>body{font:16px/1.55 system-ui,sans-serif;margin:0;background:#f5f7fa;color:#17212b}main{max-width:900px;margin:30px auto;padding:30px;background:white;border:1px solid #d7dfe7;border-radius:10px}h1{font-size:28px;line-height:1.2}h2{font-size:21px}.notice{padding:16px;background:#fff7e6;border-left:4px solid #9a5b00}a.download,button{display:inline-block;font:inherit;padding:12px 18px;border:0;border-radius:6px;background:#174b73;color:white;text-decoration:none;cursor:pointer;margin:8px 0}a:focus-visible,button:focus-visible{outline:3px solid #d77b00;outline-offset:3px}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f0f3f6;padding:16px;font:13px/1.5 ui-monospace,monospace}code{overflow-wrap:anywhere}td,th{text-align:left;vertical-align:top;padding:8px;border-bottom:1px solid #ddd;font-size:13px}table{width:100%;border-collapse:collapse}#copy-status{min-height:24px}@media(max-width:650px){main{margin:0;padding:18px;border:0;border-radius:0}}</style>
</head><body><main>
<h1>Mac Hub codebook: deliver the missing tools</h1>
<p>The preparation script was not present on your Mac. This document contains the exact source snapshot and its compiled JavaScript dependencies. No repository checkout, npm installation or Hub update is needed.</p>
<div class="notice"><strong>Unsigned source for operator review — not a signed release.</strong> SHA-256 identifies the bytes delivered with this document; it is not an independent signature or release approval. Review the source before running it. This snapshot is not production acceptance and must not be redistributed as approved customer release media.</div>
<h2>1. Save the source snapshot</h2>
<p>Save the separately delivered ZIP into your Mac's <strong>Downloads</strong> folder with its original filename. The embedded button below is optional: if it does not work in the document preview, use the separate ZIP download instead. If the browser opens this document as text, download the HTML and open it in a browser first.</p>
<a class="download" href="data:application/zip;base64,${archive.toString("base64")}" download="${archiveName}">Download isolated evaluation source ZIP</a>
<p><strong>Filename:</strong> <code>${archiveName}</code><br><strong>Archive SHA-256:</strong> <code>${archiveDigest}</code><br><strong>Manifest SHA-256:</strong> <code>${snapshotDigest}</code></p>
<h2>2. Verify and stage — does not run the tools</h2>
<p>Copy this command into Terminal. It checks the exact archive hash and extracts into a fresh private folder under your home directory. It does not read Hub configuration, change Clerk, modify installed files, restart services, call APIs or collect telemetry.</p>
<button type="button" id="copy">Copy verify-and-stage command</button><p id="copy-status" role="status" aria-live="polite"></p>
<pre id="command">${escape(command)}</pre>
<h2>3. Review, then prepare the candidate</h2>
<p>The staging command prints the <strong>actual absolute preparation command</strong>. Review the new stage's README and source manifest, then run that printed command only if you approve this evaluation source and the limited telemetry scope. Your earlier label is used as an operator-declared record reference; its authority is not independently validated. If the candidate destination exists, choose a new destination—never delete or overwrite the working codebook.</p>
<p>Preparation takes about 31 seconds, requires native Apple Silicon macOS and Node 20+, and does not change your Node installation. The current Terminal runtime is not an attestation of the Hub's runtime. It creates an unsigned candidate from actual OS telemetry and checks restoration on held-out samples. It does not contact or repair the Hub endpoint currently returning HTTP 500.</p>
<p>After preparation, share only <strong>preparation-report.json</strong> for assessment. No raw telemetry, configuration, credentials or private keys are needed. Codebook signing, signed distribution, independent PCM acceptance and activation remain separate actions. SpiderClaw/LSOA receipt coverage and sub-1 ms Governor verification remain unverified.</p>
<h2>Included source files</h2><table><thead><tr><th>File</th><th>Bytes</th><th>SHA-256</th></tr></thead><tbody>
${manifest.files.map(file => `<tr><td><code>${escape(file.name)}</code></td><td>${file.bytes}</td><td><code>${file.sha256}</code></td></tr>`).join("\n")}
</tbody></table></main><script>
document.getElementById("copy").addEventListener("click",async()=>{
 const text=document.getElementById("command").textContent,status=document.getElementById("copy-status");
 try{await navigator.clipboard.writeText(text);status.textContent="Copied. Paste into Terminal to verify and stage only.";}
 catch{status.textContent="Clipboard unavailable. Select and copy the command shown below.";const range=document.createRange();range.selectNodeContents(document.getElementById("command"));const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);}
});
</script></body></html>`;
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const archivePath = path.join(path.dirname(output), archiveName);
  fs.writeFileSync(archivePath, archive);
  fs.writeFileSync(output, html);
  return { output, archivePath, archiveName, archiveDigest, snapshotDigest, archive, manifest, command };
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = renderHandoff();
  console.log(JSON.stringify({ output: result.output, archivePath: result.archivePath, archiveName: result.archiveName, archiveDigest: result.archiveDigest, status: result.manifest.status }));
}
