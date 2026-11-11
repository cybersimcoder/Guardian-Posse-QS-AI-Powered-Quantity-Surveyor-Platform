"use strict";
// Deliver a source-pinned compilation command, never a startup or installer.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");

function ownerProfileRunner(run) {
  return (command, args, options) => {
    const nativeUI = ["guardian-qs-typecheck", "guardian-qs-build"].includes(options.step);
    return run(command, args, { ...options, env: {
      ...options.env,
      ...(nativeUI ? { VITE_GP_AUTH_MODE: "local", VITE_GP_LOCAL_OPERATOR_ACCESS: "loopback" } : {}),
    } });
  };
}

function nativeOwnerBuild(context) {
  const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
  const sha = b => crypto.createHash("sha256").update(b).digest("hex");
  const stop = code => { throw Object.assign(Error(code), { code }); };
  let stage;
  try {
    if (process.platform !== "darwin" || process.arch !== "arm64" ||
        process.getuid?.() === 0 || Number(process.versions.node.split(".")[0]) !== 22)
      stop("NATIVE_NODE22_USER_REQUIRED");
    process.umask(0o077);
    const home = process.env.HOME, uid = process.getuid();
    if (!path.isAbsolute(home || "")) stop("INVALID_HOME");
    const hs = fs.lstatSync(home);
    if (!hs.isDirectory() || hs.isSymbolicLink() || hs.uid !== uid) stop("UNSAFE_HOME");
    const source = path.join(home, "GuardianPosseHub-owner-review");
    const ss = fs.lstatSync(source);
    if (!ss.isDirectory() || ss.isSymbolicLink() || ss.uid !== uid ||
        fs.realpathSync(source) !== source) stop("UNSAFE_OWNER_REVIEW");
    function read(root, relative) {
      if (typeof relative !== "string" || path.isAbsolute(relative) ||
          /[\\\x00-\x1f\x7f]/.test(relative) ||
          relative.split("/").some(p => !p || p === "." || p === ".."))
        stop("UNSAFE_BUILD_INPUT");
      const parts = relative.split("/");
      for (let i = 1; i <= parts.length; i++) {
        const s = fs.lstatSync(path.join(root, ...parts.slice(0, i)));
        if (s.isSymbolicLink() || s.uid !== uid ||
            (i < parts.length ? !s.isDirectory() : !s.isFile()))
          stop("UNSAFE_BUILD_INPUT");
      }
      return fs.readFileSync(path.join(root, relative));
    }
    for (const file of [...context.manifest.files, ...context.helpers])
      if (sha(read(source, file.path)) !== file.sha256) stop("REVIEW_SOURCE_CHANGED");

    // Verify the retained local manager again; execute neither it nor its shims yet.
    const tools = path.join(home, "GuardianPosseHub-governance-stage-pnpm10/private-pnpm-10.26.1");
    const ts = fs.lstatSync(tools);
    if (!ts.isDirectory() || ts.isSymbolicLink() || ts.uid !== uid ||
        fs.realpathSync(tools) !== tools) stop("UNSAFE_PRIVATE_MANAGER");
    const bytes = read(tools, "inventory.json"), rows = JSON.parse(bytes);
    const receipt = JSON.parse(read(tools, "receipt.json"));
    if (receipt.status !== "PRIVATE_BUILD_MANAGER_PREPARED" || receipt.pnpm !== "10.26.1" ||
        receipt.inventorySha256 !== sha(bytes) || !Array.isArray(rows) ||
        !rows.length || rows.length > 10000 || rows.length !== receipt.extractedFiles)
      stop("PRIVATE_MANAGER_INVENTORY_CHANGED");
    const names = new Set();
    for (const row of rows) {
      if (!Array.isArray(row) || row.length !== 2 || typeof row[0] !== "string" ||
          !row[0].startsWith("package/") || !/^[a-f0-9]{64}$/.test(row[1]) ||
          names.has(row[0]) || sha(read(tools, row[0])) !== row[1])
        stop("PRIVATE_MANAGER_FILE_CHANGED");
      names.add(row[0]);
    }
    // Unlisted executable inputs are not covered by the retained inventory.
    const seen = new Set();
    function walk(relative) {
      const s = fs.lstatSync(path.join(tools, relative));
      if (s.isSymbolicLink() || s.uid !== uid) stop("UNSAFE_PRIVATE_MANAGER");
      if (s.isDirectory()) {
        for (const name of fs.readdirSync(path.join(tools, relative))) walk(relative + "/" + name);
      } else if (s.isFile() && names.has(relative)) seen.add(relative);
      else stop("UNINVENTORIED_MANAGER_INPUT");
    }
    walk("package");
    if (seen.size !== names.size || !names.has("package/bin/pnpm.cjs") ||
        !names.has("package/package.json")) stop("PRIVATE_MANAGER_INCOMPLETE");
    const pkg = JSON.parse(read(tools, "package/package.json"));
    if (pkg.name !== "pnpm" || pkg.version !== "10.26.1") stop("PRIVATE_MANAGER_VERSION_CHANGED");

    const inspector = require(path.join(source, "scripts/offline/mac-isolated-build-source.cjs"));
    const builder = require(path.join(source, "scripts/offline/build-isolated-mac-hub.cjs"));
    const snapshot = inspector.inspectSource(source, context.manifest.reviewCommit, home);
    const space = fs.statfsSync(home);
    if (Number(space.bavail) * Number(space.bsize) < 10 * 1024 ** 3) stop("INSUFFICIENT_BUILD_SPACE");
    const run = ownerProfileRunner((command, args, options) => {
      console.log("BUILD_STEP: " + options.step);
      return builder.runner(command, args, options);
    });
    const result = builder.build({
      snapshot, home, pnpm: path.join(tools, "package/bin/pnpm.cjs"), run,
    });
    stage = result.stage;
    if (result.status !== "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED") {
      console.log(JSON.stringify({
        status: "NATIVE_BUILD_FAILED", stageFolder: "$HOME/" + path.basename(stage),
        failedTargets: result.targets.filter(t => t.status === "FAILED").map(t => t.id),
        failedSteps: result.steps.filter(s => s.status === "FAILED").map(s => s.id),
        ownerCandidateAudit: "NOT_RUN", productionReady: false,
      }));
      process.exitCode = 1;
      return;
    }
    const output = builder.runner(process.execPath, [
      path.join(stage, "source/scripts/offline/check-mac-owner-candidate.mjs"),
      "--output", path.join(stage, "owner-candidate-receipt.json"),
    ], { cwd: path.join(stage, "source"), env: builder.childEnvironment(stage),
      log: path.join(stage, "logs/owner-candidate-audit.log"), capture: true,
      step: "owner-candidate-audit" });
    const audit = JSON.parse(output);
    if (audit.status !== "BUILD_AND_DELIVERY_CHECKED_NATIVE_ACCEPTANCE_PENDING" ||
        audit.installationReady !== false || !/^[a-f0-9]{64}$/.test(audit.inventorySha256))
      stop("OWNER_CANDIDATE_AUDIT_REFUSED");
    console.log(JSON.stringify({
      status: "NATIVE_OWNER_BUILDS_AND_AUDIT_COMPLETED_NOT_ACCEPTED",
      sourceCommit: result.sourceCommit, node: result.node, pnpm: result.pnpm,
      stageFolder: "$HOME/" + path.basename(stage),
      frontendCount: result.frontendCount, artifactCount: result.artifactCount,
      ownerCandidateInventorySha256: audit.inventorySha256,
      nativeOwnerFrontend: "BUILD_PROFILE_CHECKED",
      privateManagerTrust: "LOCAL_INVENTORY_ONLY_NOT_INDEPENDENT_SIGNATURE",
      installHooks: result.installHooks, signing: result.signing,
      nativeAcceptance: "NOT_VERIFIED", installationReady: false,
      servicesRestarted: false, ownerEnrollment: "NOT_RUN", databaseAccessed: false,
      nativeFieldBinaries: "NOT_BUILT_BY_THIS_COMPILER",
      productionReady: false,
    }));
  } catch (e) {
    stage ||= e.stage;
    const safeStage = typeof stage === "string" &&
      path.dirname(stage) === process.env.HOME &&
      /^GuardianPosseHub-isolated-build\.[A-Za-z0-9]+$/.test(path.basename(stage));
    console.log(JSON.stringify({
      status: "NATIVE_OWNER_BUILD_STOPPED",
      reason: typeof e.code === "string" && /^[A-Z][A-Z0-9_]{0,99}$/.test(e.code) ?
        e.code : "KEEP_PRIVATE_STAGE_AND_REVIEW",
      ...(safeStage ? { stageFolder: "$HOME/" + path.basename(stage) } : {}),
      partialBuildMayRemain: true, automaticRetry: false, productionReady: false,
    }));
    process.exitCode = 1;
  }
}

function build(context) {
  if (!context?.manifest || context.manifest.reviewFolder !== "GuardianPosseHub-owner-review" ||
      !/^[a-f0-9]{40}$/.test(context.manifest.reviewCommit || "") ||
      !Array.isArray(context.helpers) || context.helpers.length !== 2)
    throw Error("INVALID_OWNER_BUILD_CONTEXT");
  const body = `"use strict";\nconst ownerProfileRunner = ${ownerProfileRunner.toString()};\n` +
    `(${nativeOwnerBuild.toString()})(${JSON.stringify(context)});\n`;
  const command = `/usr/bin/env -i HOME="$HOME" PATH="/usr/bin:/bin:/usr/sbin:/sbin" ` +
    `/opt/homebrew/opt/node@22/bin/node --input-type=commonjs <<'GP_OWNER_COMPILE_ONLY'\n` +
    body + "GP_OWNER_COMPILE_ONLY\n";
  return { command, body, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}

function render(context) {
  const { command, sha256 } = build(context);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook owner-access candidate — isolated compilation</title>
<style>body{font:16px/1.6 system-ui;max-width:1000px;margin:36px auto;padding:0 24px;color:#172331}section{border:1px solid #d0d9e2;padding:20px;margin:20px 0;border-radius:8px}.warning{background:#fff3da;padding:18px;border-left:5px solid #aa6400}code{overflow-wrap:anywhere}textarea{width:100%;box-sizing:border-box;height:440px;font:12px/1.5 monospace;padding:12px}button{padding:12px 18px;background:#14548c;color:white;border:0;border-radius:6px;font:inherit}</style>
<h1>MacBook Pro: isolated owner-access compilation</h1>
<p class="warning">This step downloads frozen dependencies and runs compilers in a NEW private build stage. It is not an installation, owner enrollment, signing operation or service cutover.</p>
<section><h2>Scope and prerequisites</h2><ul>
<li>Run on the MacBook Pro, without sudo, using the already verified Node 22.23.1 and private pnpm 10.26.1. Their global counterparts are not changed.</li>
<li>Rechecks the admitted <code>$HOME/GuardianPosseHub-owner-review</code> source and retained manager files before package-manager execution. Stops on changed or unlisted manager inputs.</li>
<li>Source pin: <code>${esc(context.manifest.reviewCommit)}</code>.</li>
<li>Needs at least 10 GiB free and network access for third-party dependencies. No network sandbox is promised.</li>
<li>Creates a unique <code>$HOME/GuardianPosseHub-isolated-build.*</code> folder. Preserves the review, earlier stages, working installations and global tools.</li>
<li>Uses frozen, hook-disabled dependency installation with private configuration, cache and package-manager shims. Application credentials and signing authority are not inherited.</li>
<li>The maintained compiler attempts shared declarations, the Nucleus SDK, API, repository frontends and governance monitor. Guardian QS alone receives the explicit native-loopback owner frontend profile; other applications retain their usual build profiles.</li>
<li>May take a while. <code>BUILD_STEP</code> lines show progress; detailed logs remain private in the new stage. Do not run this command twice concurrently.</li></ul></section>
<section><h2>Run the complete command</h2><button id="copy" type="button">Copy complete build command</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Complete isolated MacBook build command">${esc(command)}</textarea></section>
<section><h2>Report and remaining gates</h2><p>Return only the final sanitized JSON. On failure, preserve the stage and do not retry, patch its source, reinstall tools or upload private logs.</p>
<p>Success inventories compiled outputs and checks the owner-enabled frontend profile, compiled API gates and desktop-source inclusion. It does not build native field binaries or an Apple-signed package, grant an owner identity, verify Keychain, start an API, touch a database, restart a service, qualify all workflows or establish installation readiness.</p>
<p>Retain the generic build receipt/inventories and separate <code>owner-candidate-receipt.json</code>. These are unsigned candidate records. Native runtime acceptance, recovery, signing/notarization and the mini's separate acceptance remain required.</p>
<p>Command checksum (not a signature): <code>${sha256}</code>.</p></section>
<script>document.getElementById("copy").onclick=async()=>{const t=document.getElementById("command");try{await navigator.clipboard.writeText(t.value);document.getElementById("status").textContent=" Copied";}catch{t.focus();t.select();document.getElementById("status").textContent=" Select the entire command and copy it manually.";}};</script></html>`;
}

module.exports = { ownerProfileRunner, nativeOwnerBuild, build, render };
