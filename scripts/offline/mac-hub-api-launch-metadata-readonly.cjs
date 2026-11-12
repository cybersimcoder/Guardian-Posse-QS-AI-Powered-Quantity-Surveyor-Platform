"use strict";
function collectApiLaunchMetadata(deps = {}) {
  const fs = deps.fs || require("node:fs"), path = require("node:path");
  const home = deps.home || require("node:os").homedir(), uid = deps.uid ?? process.getuid?.();
  const result = { status: "READ_ONLY_API_LAUNCH_METADATA", writesPerformed: false, databaseConnected: false,
    applicationCodeExecuted: false, envFilesRead: false, logContentsRead: false, servicesChanged: false };
  if ((deps.platform || process.platform) !== "darwin" || !Number.isInteger(uid) || uid <= 0 ||
      !path.isAbsolute(home) || /[\x00-\x1f\x7f]/.test(home))
    return { ...result, status: "API_LAUNCH_CHECK_STOPPED", reason: "MAC_NORMAL_USER_REQUIRED" };
  const safe = s => typeof s === "string" && !/[\x00-\x1f\x7f?=#]/.test(s) &&
    (s === home || s.startsWith(home + "/")) ? "$HOME" + s.slice(home.length) :
    typeof s === "string" && /^\/(?:opt\/homebrew|usr\/bin|bin|private\/tmp|tmp)(?:\/|$)[A-Za-z0-9_./@+-]*$/.test(s) ? s : null;
  function inspect(file) {
    if (!safe(file)) return { location: "PATH_WITHHELD", status: "NOT_INSPECTED" };
    const row = { location: safe(file) };
    try {
      const s = fs.lstatSync(file);
      Object.assign(row, { status: "PRESENT", directory: s.isDirectory(), symlink: s.isSymbolicLink(),
        bytes: s.size, linkCount: s.nlink, ownerMatches: s.uid === uid, groupOrOtherWritable: !!(s.mode & 0o022) });
      if (s.isSymbolicLink()) {
        try { row.resolvedTarget = safe(fs.realpathSync(file)) || "PATH_WITHHELD"; }
        catch { row.resolvedTarget = "UNAVAILABLE"; }
      }
    } catch (e) { row.status = e.code === "ENOENT" ? "MISSING" : "UNAVAILABLE"; }
    return row;
  }
  const execute = deps.execute || require("node:child_process").spawnSync;
  let response;
  try { response = execute("/bin/launchctl", ["print", "gui/" + uid + "/com.guardianposse.api-server"],
    { env: { HOME: home, PATH: "/usr/bin:/bin", LANG: "C", LC_ALL: "C" }, encoding: "utf8",
      timeout: 3000, maxBuffer: 131072, stdio: ["ignore", "pipe", "pipe"] }); }
  catch { response = {}; }
  if (response.error || response.signal || response.status !== 0 || typeof response.stdout !== "string")
    return { ...result, status: "API_LAUNCH_CHECK_STOPPED", reason: "LOADED_API_DEFINITION_UNAVAILABLE" };
  const text = response.stdout;
  result.loadedFields = {};
  let cwd;
  for (const line of text.split(/\r?\n/)) {
    const m = /^\t(program|working directory|stdout path|stderr path) = (.*)$/.exec(line);
    if (!m) continue;
    result.loadedFields[m[1]] = inspect(m[2]);
    if (m[1] === "working directory" && safe(m[2])) cwd = m[2];
  }
  const block = /^\targuments = \{\r?\n([\s\S]*?)^\t\}/m.exec(text);
  result.argumentBlockObserved = !!block;
  result.candidateScriptArguments = [];
  for (const line of block ? block[1].split(/\r?\n/) : []) {
    const arg = line.trim();
    if (!/^(?:\/|\.\.?\/)[A-Za-z0-9_./@+ -]+\.(?:js|mjs|cjs|ts|sh)$/.test(arg)) continue;
    if (path.isAbsolute(arg)) result.candidateScriptArguments.push(inspect(arg));
    else if (cwd) result.candidateScriptArguments.push(inspect(path.resolve(cwd, arg)));
    else result.candidateScriptArguments.push({ status: "RELATIVE_SCRIPT_WITHOUT_REPORTED_CWD" });
    if (result.candidateScriptArguments.length >= 12) break;
  }
  result.candidateScriptsAreNotEntrypointAttestation = true;
  const nodes = [path.join(home, ".local/bin/node"), "/opt/homebrew/bin/node"];
  result.nodePaths = nodes.map(inspect);
  try { const [a, b] = nodes.map(n => fs.statSync(n)); result.nodePathsResolveToSameFile = a.dev === b.dev && a.ino === b.ino; }
  catch { result.nodePathsResolveToSameFile = "NOT_VERIFIED"; }
  result.actualStartupScripts = ["scripts/offline/start.sh", "scripts/offline/start-hub-full.sh"]
    .map(n => inspect(path.join(home, "GuardianPosseHub", n)));
  result.startupCause = "NOT_ESTABLISHED";
  return result;
}
module.exports = { collectApiLaunchMetadata };
if (require.main === module) console.log(JSON.stringify(collectApiLaunchMetadata(), null, 2));
