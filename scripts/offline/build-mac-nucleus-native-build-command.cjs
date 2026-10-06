"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { validate } = require("./mac-nucleus-source-stage.cjs");
function build(manifest, { stageFirst = false } = {}) {
  validate(manifest);
  if (stageFirst && manifest.reviewFolder !== "GuardianPosseHub-codec-buildfix-review")
    throw Error("Combined retry requires the approved build-fix review folder");
  const read = p => fs.readFileSync(path.join(__dirname, p), "utf8");
  const minimal = { schema: manifest.schema, cloneUrl: manifest.cloneUrl,
    reviewFolder: manifest.reviewFolder,
    reviewCommit: manifest.reviewCommit, reviewTree: manifest.reviewTree,
    files: manifest.files.map(({ path, sha256, mode }) => ({ path, sha256, mode })) };
  const command = `node --input-type=commonjs <<'GP_NUCLEUS_ISOLATED_BUILD'\n` +
    `const staging = {exports:{}};\n(function(require,module,exports){\n${read("mac-nucleus-source-stage.cjs")}\n})(require,staging,staging.exports);\n` +
    `const building = {exports:{}};\n(function(require,module,exports){\n${read("mac-nucleus-native-build.cjs")}\n})((name)=>name==="./mac-nucleus-source-stage.cjs"?staging.exports:require(name),building,building.exports);\n` +
    `try { process.umask(0o077);\nconsole.log("Starting isolated native build; logs remain private in its new build stage.");\n` +
    `const result=building.exports.${stageFirst ? "stageAndBuild" : "nativeBuild"}({manifest:${JSON.stringify(minimal)}});console.log(JSON.stringify(result));if(result.status==="NATIVE_BUILD_FAILED")process.exitCode=1;\n` +
    `} catch(e) {const reason=typeof e.code==="string"&&/^[A-Z][A-Z0-9_]{0,99}$/.test(e.code)?e.code:"NATIVE_BUILD_PREREQUISITE_OR_IO_FAILED";\n` +
    `console.log(JSON.stringify({status:"STOPPED",reason,privateBuildStageMayRemain:true,productionReady:false}));process.exitCode=1;}\nGP_NUCLEUS_ISOLATED_BUILD\n`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render(manifest, { stageFirst = false } = {}) {
  const { command, sha256 } = build(manifest, { stageFirst }), esc = s => String(s).replace(/[&<>"']/g,
    c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mac codec — isolated native build</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:36px auto;padding:0 24px;color:#172331;background:#f6f8fb}section{background:white;padding:22px;border:1px solid #ced8e2;border-radius:10px;margin:20px 0}code{overflow-wrap:anywhere}.warning{padding:16px;background:#fff3da;border-left:5px solid #aa6400}button{font:inherit;border:0;border-radius:6px;background:#14548c;color:white;padding:12px 18px;cursor:pointer}textarea{width:100%;height:430px;box-sizing:border-box;font:12px/1.5 monospace;padding:14px;margin-top:14px}</style>
<h1>${stageFirst ? "Nucleus compression / PCM governance: stage fix and build" : "Mac codec: isolated native build"}</h1><p class="warning"><strong>Build only—not live activation.</strong> Run without sudo on the physical Apple Silicon Mac. It can download locked dependencies and consume significant CPU, disk and time. There is no network sandbox.</p>
${stageFirst ? `<section><h2>One approved retry</h2><p>First creates <code>$HOME/${esc(manifest.reviewFolder)}</code> exclusively, fetches the immutable candidate, checks its Git tree, ${manifest.files.length} selected hashes, file modes and clean checkout, and runs the source-only plan. Only a successful staging handoff permits the isolated build. An occupied path stops execution; it is never reset, reused or deleted.</p><p>Preserves the working Hub, fresh checkout, original codec review and failed build stage. Uses existing local GitHub authentication; it installs no tools. Requires existing Apple Silicon Node 22+, Git, private repository access, retained private pnpm 10.26.1 and at least 10 GiB free.</p><p>This prepares the intended Nucleus compression and PCM-governed data path. It does not route live data, grant PCM acceptance or demonstrate compression savings.</p></section>` : ""}
<section><h2>What this command does</h2><ul><li>Re-verifies the staged review source at <code>${esc(manifest.reviewCommit)}</code> before importing its builder.</li>
<li>Reuses only the previously prepared private pnpm 10.26.1 under <code>$HOME/GuardianPosseHub-governance-stage-pnpm10/private-pnpm-10.26.1</code>, after checking its retained inventory. Missing or changed tools stop execution; there is no automatic install, upgrade, Corepack fallback or global activation.</li>
<li>Uses the existing builder to create a new isolated source/build stage. It installs frozen-lockfile dependencies with install hooks disabled, then compiles shared libraries, SDK, API, product frontends and governance monitor. Explicit repository build scripts do run.</li>
<li>Keeps application secrets out of the build environment. Original and review source are re-verified; outputs, caches and private logs remain in the new stage. Do not send raw logs or private build receipts to chat.</li>
<li>Does not start the SDK/API, migrate state/schema, access Nucleus keys, enable mirroring, run hardware actions or restart the working Hub. This is not runtime-isolation acceptance.</li></ul></section>
<section><h2>Run the complete command</h2><p>Copy into Terminal on the Mac. Allow the build to finish. Share only the final sanitized JSON line.</p><button id="copy" type="button">Copy isolated-build command</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Complete isolated native build command">${esc(command)}</textarea></section>
<section><h2>Read the result correctly</h2><p><code>NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED</code> means compilation completed, not that the SDK was updated or that production is ready. Native tests, recovery, release verification, runtime acceptance, controlled cutover, receipt re-verification, transport measurements and VeriGate acceptance remain separate.</p>
<p>On <code>STOPPED</code> or <code>NATIVE_BUILD_FAILED</code>, preserve the review checkout and private build stage. Do not reset, delete, upgrade tools or run the candidate merely to bypass the failure.</p>
<p>Command checksum: <code>${sha256}</code>. A checksum and local tool inventory are not release or registry signatures.</p></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("status").textContent="Command copied."}catch{e.focus();e.select();document.getElementById("status").textContent="Command selected; use your system Copy shortcut."}});</script></html>`;
}
module.exports = { build, render };
if (require.main === module) {
  const [input, output, option] = process.argv.slice(2);
  if (!input || !output) throw Error("Usage: build-mac-nucleus-native-build-command.cjs VERIFIED_MANIFEST NEW_HTML");
  if (option && option !== "--stage-first") throw Error("Unknown command generation option");
  fs.writeFileSync(output, render(JSON.parse(fs.readFileSync(input, "utf8")), { stageFirst: option === "--stage-first" }), { flag: "wx", mode: 0o600 });
}
