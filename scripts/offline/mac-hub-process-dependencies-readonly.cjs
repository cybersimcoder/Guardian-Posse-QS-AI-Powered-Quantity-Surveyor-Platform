"use strict";

function inspectHubProcessesAndDependencies(deps = {}) {
  const fs = deps.fs || require("node:fs"), path = require("node:path");
  const execute = deps.execute || require("node:child_process").spawnSync;
  const home = deps.home || require("node:os").homedir(), uid = deps.uid ?? process.getuid?.();
  const root = path.join(home, "GuardianPosseHub");
  const out = { status: "READ_ONLY_PROCESS_AND_DEPENDENCY_CHECK", filesWritten: false,
    servicesChanged: false, databaseConnected: false, configRead: false, logsRead: false,
    processArgumentsRead: false, environmentRead: false, applicationCodeExecuted: false,
    startupCause: "NOT_ESTABLISHED" };
  const check = (ok, code) => { if (!ok) throw Object.assign(new Error("STOP"), { safeCode: code }); };
  const safe = e => e?.safeCode || (["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR"].includes(e?.code) ? e.code : "CHECK_UNAVAILABLE");
  const same = (a, b) => ["dev","ino","uid","mode","size","mtimeMs","ctimeMs","nlink"].every(k => a[k] === b[k]);
  const run = (tool, args) => {
    const r = execute(tool, args, { env: { HOME: home, PATH: "/usr/bin:/bin", LANG: "C", LC_ALL: "C" },
      timeout: 3000, maxBuffer: 524288, encoding: "utf8", stdio: ["ignore","pipe","pipe"] });
    check(!r.error && !r.signal && r.status === 0 && typeof r.stdout === "string", "PROCESS_METADATA_UNAVAILABLE");
    return r.stdout;
  };
  const hubPid = () => {
    const rows = run("/bin/launchctl", ["list"]).split(/\r?\n/).map(s => s.trim().split(/\s+/))
      .filter(a => a.length === 3 && a[2] === "com.guardianposse.hub" && /^\d+$/.test(a[0]));
    check(rows.length === 1 && Number.isSafeInteger(Number(rows[0][0])) && Number(rows[0][0]) > 0, "CURRENT_HUB_PID_UNAVAILABLE");
    return Number(rows[0][0]);
  };
  const source = relative => {
    let parent = root;
    for (const part of relative.split("/").slice(0, -1)) {
      parent = path.join(parent, part); const s = fs.lstatSync(parent);
      check(s.isDirectory() && !s.isSymbolicLink() && s.uid === uid && !(s.mode & 0o022), "WRAPPER_PARENT_REQUIRES_REVIEW");
    }
    const target = path.join(root, relative); let fd;
    try {
      fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      const s = fs.fstatSync(fd);
      check(s.isFile() && s.uid === uid && s.nlink === 1 && !(s.mode & 0o022) &&
        s.size > 0 && s.size <= 32768, "WRAPPER_METADATA_REQUIRES_REVIEW");
      const b = Buffer.alloc(s.size); let p = 0;
      while (p < b.length) { const n = fs.readSync(fd, b, p, b.length - p, p);
        check(Number.isInteger(n) && n > 0, "WRAPPER_CHANGED"); p += n; }
      check(same(s, fs.fstatSync(fd)) && same(s, fs.lstatSync(target)), "WRAPPER_CHANGED");
      return b.toString("utf8");
    } finally { if (fd !== undefined) fs.closeSync(fd); }
  };
  try {
    check((deps.platform || process.platform) === "darwin" && Number.isInteger(uid) && uid > 0 &&
      path.isAbsolute(home) && home !== "/" && !/[\x00-\x1f\x7f]/.test(home), "NATIVE_MAC_USER_REQUIRED");
    const rs = fs.lstatSync(root);
    check(rs.isDirectory() && !rs.isSymbolicLink() && rs.uid === uid && !(rs.mode & 0o022), "HUB_ROOT_REQUIRES_REVIEW");
    const pid = hubPid();
    const text = run("/bin/ps", ["-axo","pid=,ppid=,uid=,comm="]), lines = text.split(/\r?\n/);
    check(lines.length <= 8192, "PROCESS_TABLE_BOUND_EXCEEDED");
    const rows = lines.map(s => /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(s)).filter(Boolean)
      .filter(m => Number(m[3]) === uid).map(m => ({ pid: Number(m[1]), parent: Number(m[2]), exe: path.basename(m[4]) }));
    check(rows.some(r => r.pid === pid), "HUB_PROCESS_NOT_IN_CURRENT_USER_SNAPSHOT");
    const selected = [{ ...rows.find(r => r.pid === pid), depth: 0 }], seen = new Set([pid]);
    for (let depth = 1; depth <= 8; depth++) {
      const parents = new Set(selected.filter(r => r.depth === depth - 1).map(r => r.pid));
      const next = rows.filter(r => parents.has(r.parent) && !seen.has(r.pid));
      for (const row of next) { if (selected.length >= 48) { out.processListTruncated = true; break; }
        selected.push({ ...row, depth }); seen.add(row.pid); }
    }
    if (rows.some(r => seen.has(r.parent) && !seen.has(r.pid))) out.processListTruncated = true;
    out.hubPid = pid; out.processSnapshotIsNotHistoricalFailureEvidence = true;
    let cwdChecks = 0;
    out.processes = selected.map(r => {
      const row = { pid: r.pid, parentPid: r.parent, depth: r.depth,
        executableClass: /^(?:node|bash|sh|zsh|pnpm|npm|sleep|caffeinate)$/.test(r.exe) ? r.exe.toUpperCase() : "OTHER_WITHHELD" };
      if (cwdChecks++ >= 16) return { ...row, workingDirectory: "NOT_QUERIED_BOUND_REACHED" };
      try {
        const cwd = run("/usr/sbin/lsof", ["-a","-p",String(r.pid),"-d","cwd","-Fn"])
          .split(/\r?\n/).filter(s => s.startsWith("n")).map(s => s.slice(1));
        row.workingDirectory = cwd.length !== 1 ? "NOT_UNIQUE_OR_NOT_REPORTED" :
          cwd[0] === root ? "EXPECTED_HUB_ROOT" : cwd[0] === path.join(root, "artifacts/api-server") ? "EXPECTED_API_DIRECTORY" :
          cwd[0].startsWith(root + "/") ? "OTHER_PATH_WITHIN_HUB" :
          cwd[0].startsWith(path.join(home, "Builds") + "/") ? "PATH_UNDER_BUILDS_WITHHELD" : "OTHER_PATH_WITHHELD";
      } catch { row.workingDirectory = "UNAVAILABLE"; }
      return row;
    });
    out.hubPidStableDuringProcessProbe = hubPid() === pid;
    out.processRowsMayExitOrChangeAfterSnapshot = true;
  } catch (e) { out.processProbe = { status: "STOPPED", reason: safe(e) }; }
  try {
    check((deps.platform || process.platform) === "darwin" && Number.isInteger(uid) && uid > 0, "NATIVE_MAC_USER_REQUIRED");
    const rs = fs.lstatSync(root);
    check(rs.isDirectory() && !rs.isSymbolicLink() && rs.uid === uid && !(rs.mode & 0o022), "HUB_ROOT_REQUIRES_REVIEW");
    const wrapper = source("artifacts/api-server/node_modules/.bin/tsx");
    out.tsxWrapper = { status: "STATIC_WRAPPER_OBSERVED", shellHeader: /^#!\/bin\/sh(?:\r?\n|$)/.test(wrapper),
      knownRelativeCliReference: wrapper.includes('"$basedir/../tsx/dist/cli.mjs"'),
      usesWrapperLocalNodeIfExecutable: wrapper.includes('"$basedir/node"'),
      usesPathNodeFallback: /\bexec\s+node\s/.test(wrapper),
      referencesCurrentHubRoot: wrapper.includes(root + "/"),
      referencesBuildsPath: wrapper.includes(path.join(home, "Builds") + "/"),
      referencesDownloadsPath: wrapper.includes(path.join(home, "Downloads") + "/"),
      rawWrapperTextReturned: false, referencesDoNotProveExecutionOrFailure: true };
    out.dependencyPaths = ["artifacts/api-server/node_modules/tsx/dist/cli.mjs",
      "artifacts/api-server/node_modules/.bin/node",
      "lib/nucleus-sdk/dist/index.js"].map(relative => {
      try { const target = path.join(root, relative), real = fs.realpathSync(target), s = fs.statSync(real);
        return { relative, status: "RESOLVES", withinExpectedHub: real.startsWith(root + "/"),
          regularFile: s.isFile(), directory: s.isDirectory(), ownerMatches: s.uid === uid,
          groupOrOtherWritable: !!(s.mode & 0o022) }; }
      catch (e) { return { relative, status: "UNRESOLVED", reason: safe(e) }; }
    });
    out.wrapperLocalNodeIsOptionalWhenPathFallbackExists = true;
    out.pathPresenceDoesNotEstablishImportability = true;
    check(wrapper === source("artifacts/api-server/node_modules/.bin/tsx") && same(rs, fs.lstatSync(root)), "WRAPPER_CHANGED");
  } catch (e) { out.dependencyProbe = { status: "STOPPED", reason: safe(e) }; }
  return out;
}
function nativeCommand() {
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_PROCESS_DEPENDENCY_CHECK\'\n' +
    inspectHubProcessesAndDependencies.toString() + '\nconsole.log(JSON.stringify(inspectHubProcessesAndDependencies(), null, 2));\nGP_PROCESS_DEPENDENCY_CHECK\n';
}
function inspectHubListenerOwnership(deps = {}) {
  const path = require("node:path"), home = deps.home || require("node:os").homedir();
  const uid = deps.uid ?? process.getuid?.(), root = path.join(home, "GuardianPosseHub");
  const execute = deps.execute || require("node:child_process").spawnSync;
  const out = { status: "READ_ONLY_HUB_PROCESS_AND_LISTENER_OWNERSHIP", filesWritten: false,
    servicesChanged: false, configRead: false, logsRead: false, databaseConnected: false,
    applicationRequestsMade: false, processArgumentsRead: false, processEnvironmentRead: false };
  const check = (ok, code) => { if (!ok) throw Object.assign(new Error("STOP"), { safeCode: code }); };
  const run = (tool, args, allowEmpty = false) => {
    const r = execute(tool, args, { env: { HOME: home, PATH: "/usr/bin:/bin", LANG: "C", LC_ALL: "C" },
      timeout: 4000, maxBuffer: 524288, encoding: "utf8", stdio: ["ignore","pipe","pipe"] });
    if (allowEmpty && !r.error && !r.signal && r.status === 1 && r.stdout === "" && r.stderr === "") return null;
    check(!r.error && !r.signal && r.status === 0 && typeof r.stdout === "string", "PROCESS_METADATA_UNAVAILABLE");
    return r.stdout;
  };
  const currentPid = () => {
    const rows = run("/bin/launchctl", ["list"]).split(/\r?\n/).map(s => s.trim().split(/\s+/))
      .filter(a => a.length === 3 && a[2] === "com.guardianposse.hub" && /^\d+$/.test(a[0]));
    check(rows.length === 1 && Number.isSafeInteger(Number(rows[0][0])) && Number(rows[0][0]) > 0, "CURRENT_HUB_PID_UNAVAILABLE");
    return Number(rows[0][0]);
  };
  try {
    check((deps.platform || process.platform) === "darwin" && Number.isInteger(uid) && uid > 0 &&
      path.isAbsolute(home) && home !== "/" && !/[\x00-\x1f\x7f]/.test(home), "NATIVE_MAC_USER_REQUIRED");
    const pid = currentPid(), text = run("/bin/ps", ["-axo","pid=,ppid=,uid="]);
    check(text.split(/\r?\n/).length <= 8192, "PROCESS_TABLE_BOUND_EXCEEDED");
    const rows = text.split(/\r?\n/).map(s => /^\s*(\d+)\s+(\d+)\s+(\d+)\s*$/.exec(s)).filter(Boolean)
      .filter(m => Number(m[3]) === uid).map(m => ({ pid: Number(m[1]), parent: Number(m[2]) }));
    check(rows.some(r => r.pid === pid), "HUB_PROCESS_NOT_IN_SNAPSHOT");
    const selected = new Set([pid]);
    for (let depth = 0; depth < 8; depth++) {
      const parents = new Set(selected);
      for (const row of rows) if (parents.has(row.parent)) selected.add(row.pid);
      check(selected.size <= 64, "HUB_CHILD_BOUND_EXCEEDED");
    }
    check(!rows.some(r => selected.has(r.parent) && !selected.has(r.pid)), "HUB_DEPTH_BOUND_EXCEEDED");
    const cwd = run("/usr/sbin/lsof", ["-a","-p",[...selected].join(","),"-d","cwd","-Fpn"]);
    const observed = new Map(); let active = null;
    for (const line of cwd.split(/\r?\n/)) {
      if (/^p\d+$/.test(line)) active = selected.has(Number(line.slice(1))) ? Number(line.slice(1)) : null;
      else if (active !== null && line.startsWith("n")) {
        if (!observed.has(active)) observed.set(active, []);
        observed.get(active).push(line.slice(1));
      }
    }
    const apps = ["api-server","guardian-qs","guardianposse-grid","verified-legal-ai","ai-governance-evidence",
      "forward-plan-engine","guardian-crm","sovereign-wl-composer","kojie-talent-scout","kojie-tools","lsoa-desktop-agent"];
    const classify = names => !names || names.length !== 1 ? "UNAVAILABLE_OR_AMBIGUOUS" :
      names[0] === root ? "HUB_ROOT" : names[0] === path.join(root,"lib/nucleus-sdk") ? "NUCLEUS_SDK" :
      apps.find(app => names[0] === path.join(root,"artifacts",app)) || "OTHER_DIRECTORY_WITHHELD";
    out.hubPid = pid;
    out.processes = [...selected].map(pid => ({ pid, workingDirectory: classify(observed.get(pid)) }));
    out.listeners = [8080,18080].map(port => {
      try {
        const text = run("/usr/sbin/lsof", ["-nP","-iTCP:" + port,"-sTCP:LISTEN","-Fp"], true);
        const pids = text === null ? [] : [...new Set(text.split(/\r?\n/).filter(s => /^p\d+$/.test(s)).map(s => Number(s.slice(1))))];
        return { port, status: pids.length ? "LISTENER_OWNERS_OBSERVED" : "NO_MATCH_REPORTED_NOT_HEALTH_PROOF",
          owners: pids.map(pid => ({ pid, inHubSnapshot: selected.has(pid), workingDirectory: classify(observed.get(pid)) })) };
      } catch { return { port, status: "LISTENER_QUERY_UNAVAILABLE" }; }
    });
    out.hubPidStableDuringProbe = currentPid() === pid;
    out.observationScope = "SEPARATE_NON_ATOMIC_PROCESS_AND_SOCKET_SNAPSHOTS";
    out.noApiDirectoryMatchDoesNotProveNoApiProcess = true;
    return out;
  } catch (e) { return { ...out, status: "PROCESS_OWNERSHIP_CHECK_STOPPED",
    reason: e?.safeCode || "CHECK_UNAVAILABLE" }; }
}
function ownershipCommand() {
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_HUB_LISTENER_OWNERSHIP\'\n' +
    inspectHubListenerOwnership.toString() + '\nconsole.log(JSON.stringify(inspectHubListenerOwnership(), null, 2));\nGP_HUB_LISTENER_OWNERSHIP\n';
}
function inspectPort8080OwnerClasses(deps = {}) {
  const out = { status: "READ_ONLY_PORT_8080_OWNER_CLASSES", servicesChanged: false,
    filesWritten: false, argumentsRead: false, environmentRead: false, configurationRead: false };
  if ((deps.platform || process.platform) !== "darwin" || !(Number.isInteger(deps.uid ?? process.getuid?.())) ||
    (deps.uid ?? process.getuid?.()) <= 0) return { ...out, status: "STOPPED", reason: "NATIVE_MAC_USER_REQUIRED" };
  try {
    const r = (deps.execute || require("node:child_process").spawnSync)("/usr/sbin/lsof",
      ["-nP","-iTCP:8080","-sTCP:LISTEN","-Fpc"], {
        env: { PATH: "/usr/bin:/bin", LANG: "C", LC_ALL: "C" },
        encoding: "utf8", timeout: 4000, maxBuffer: 32768, stdio: ["ignore","pipe","pipe"]
      });
    if (r.error || r.signal || r.status !== 0 || typeof r.stdout !== "string")
      return { ...out, status: "LISTENER_OWNER_QUERY_UNAVAILABLE", absenceNotEstablished: true };
    const owners = []; let row;
    for (const line of r.stdout.split(/\r?\n/)) {
      if (/^p[1-9]\d{0,9}$/.test(line)) {
        if (owners.length >= 16) return { ...out, status: "OWNER_BOUND_EXCEEDED" };
        row = { pid: Number(line.slice(1)), executableClass: "NOT_REPORTED" }; owners.push(row);
      } else if (row && line.startsWith("c")) {
        const name = line.slice(1);
        row.executableClass = ["nginx","node","httpd","caddy"].includes(name) ? name.toUpperCase() : "OTHER_WITHHELD";
      }
    }
    return { ...out, owners, observation: "CURRENT_SOCKET_OWNER_NAMES_NOT_GATEWAY_CONFIGURATION_OR_API_HEALTH" };
  } catch { return { ...out, status: "LISTENER_OWNER_QUERY_UNAVAILABLE", rawErrors: "WITHHELD" }; }
}
function portOwnerClassCommand() {
  return '/usr/bin/env -i PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_PORT_8080_OWNERS\'\n' +
    inspectPort8080OwnerClasses.toString() + '\nconsole.log(JSON.stringify(inspectPort8080OwnerClasses(), null, 2));\nGP_PORT_8080_OWNERS\n';
}
module.exports = { inspectHubProcessesAndDependencies, nativeCommand, inspectHubListenerOwnership, ownershipCommand,
  inspectPort8080OwnerClasses, portOwnerClassCommand };
if (require.main === module) console.log(JSON.stringify(inspectHubProcessesAndDependencies(), null, 2));
