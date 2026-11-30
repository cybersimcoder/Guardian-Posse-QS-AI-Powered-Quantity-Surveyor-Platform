"use strict";

function collectNativeBaseline(deps = {}) {
  const fs = deps.fs || require("node:fs"), path = require("node:path");
  const crypto = require("node:crypto"), execute = deps.execute || require("node:child_process").spawnSync;
  const home = deps.home || require("node:os").homedir(), uid = deps.uid ?? process.getuid?.();
  const out = { status: "READ_ONLY_PATH_BUILD_OBSERVATIONS", writesPerformed: false,
    databaseConnected: false, envFilesRead: false, applicationCodeExecuted: false,
    servicesChanged: false, runtimeAccepted: false, apiStartupCause: "NOT_ESTABLISHED",
    dirtyWorktrees: "NOT_CHECKED", diagnosticNodeVersion: process.version };
  if ((deps.platform || process.platform) !== "darwin" || !Number.isInteger(uid) || uid <= 0)
    return { ...out, status: "BASELINE_CHECK_STOPPED", reason: "MAC_NORMAL_USER_REQUIRED" };
  if (!path.isAbsolute(home) || /[\x00-\x1f\x7f]/.test(home))
    return { ...out, status: "BASELINE_CHECK_STOPPED", reason: "HOME_NOT_VERIFIED" };
  const safePath = s => typeof s === "string" && !/[\x00-\x1f\x7f?=#]/.test(s) &&
    (s === home || s.startsWith(home + "/")) ? "$HOME" + s.slice(home.length) :
    typeof s === "string" && /^\/(?:opt\/homebrew|usr\/bin|usr\/sbin|bin|sbin)(?:\/|$)[A-Za-z0-9_./@+-]*$/.test(s) ? s : "PATH_WITHHELD";
  const metadata = file => {
    try { const s = fs.lstatSync(file); return { status: "PRESENT", directory: s.isDirectory(),
      symlink: s.isSymbolicLink(), ownerMatches: s.uid === uid, groupOrOtherWritable: !!(s.mode & 0o022) }; }
    catch (e) { return { status: e.code === "ENOENT" ? "MISSING" : "UNAVAILABLE" }; }
  };
  let commands = 0;
  const run = (file, args) => {
    if (commands >= 40) { out.commandLimitReached = true; return { ok: false, text: "", budgetExceeded: true }; }
    commands++;
    try { const r = execute(file, args, { env: { HOME: home, PATH: "/usr/bin:/bin:/usr/sbin:/sbin",
      LANG: "C", LC_ALL: "C", GIT_OPTIONAL_LOCKS: "0", GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: "/dev/null", GIT_TERMINAL_PROMPT: "0" }, encoding: "utf8",
      timeout: 3000, maxBuffer: 131072, stdio: ["ignore", "pipe", "pipe"] });
      return { ok: !r.error && !r.signal && r.status === 0, text: typeof r.stdout === "string" ? r.stdout : "" }; }
    catch { return { ok: false, text: "" }; }
  };
  const fingerprint = file => {
    let fd; try {
      fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      const s = fs.fstatSync(fd); if (!s.isFile() || s.size > 131072) return { status: "NOT_BOUNDED_REGULAR_FILE" };
      const b = Buffer.alloc(s.size); let p = 0;
      while (p < b.length) { const n = fs.readSync(fd, b, p, b.length - p, p); if (!n) throw Error(); p += n; }
      const after = fs.fstatSync(fd);
      if (["dev","ino","size","mtimeMs","ctimeMs"].some(k => s[k] !== after[k])) throw Error();
      return { status: "OBSERVED", sha256: crypto.createHash("sha256").update(b).digest("hex") };
    } catch (e) { return { status: e.code === "ENOENT" ? "MISSING" : "UNAVAILABLE" }; }
    finally { if (fd !== undefined) try { fs.closeSync(fd); } catch {} }
  };
  // Live observations take priority over optional historical-checkout inventory.
  const listed = run("/bin/launchctl", ["list"]);
  const serviceRows = listed.ok ? listed.text.split(/\r?\n/).map(s => s.trim().split(/\s+/))
    .filter(a => a.length === 3 && /^(?:-|\d+)$/.test(a[0]) && /^-?\d+$/.test(a[1]) &&
      /^[A-Za-z0-9_.-]{1,128}$/.test(a[2]) && /guardian|sovereign|kojie/i.test(a[2])) : [];
  out.serviceListStatus = listed.ok ? "OBSERVED_CURRENT_USER_DOMAIN" : "UNAVAILABLE";
  out.serviceListTruncated = serviceRows.length > 12;
  out.services = serviceRows.slice(0, 12).map(a => {
    const detail = run("/bin/launchctl", ["print", "gui/" + uid + "/" + a[2]]);
    const fields = {};
    for (const line of detail.ok ? detail.text.split(/\r?\n/) : []) {
      const m = /^\t(path|program|working directory) = (.*)$/.exec(line);
      if (m) fields[m[1]] = { location: safePath(m[2]), metadata: safePath(m[2]) !== "PATH_WITHHELD" ? metadata(m[2]) : { status: "NOT_INSPECTED" } };
    }
    return { label: a[2], pid: a[0] === "-" ? null : Number(a[0]), lastExitStatus: Number(a[1]),
      loadedDefinitionStatus: detail.ok ? "QUERIED_FIELDS_MAY_BE_ABSENT" : "UNAVAILABLE", fields };
  });
  out.listeners = [8080, 18080].map(port => {
    const r = run("/usr/sbin/lsof", ["-nP", "-iTCP:" + port, "-sTCP:LISTEN", "-Fp"]);
    return { port, status: r.ok ? "OBSERVED" : "NOT_CONFIRMED",
      pids: r.ok ? [...new Set(r.text.split(/\r?\n/).filter(s => /^p\d+$/.test(s)).map(s => Number(s.slice(1))))] : [] };
  });
  const pids = [...new Set([...out.listeners.slice().reverse().flatMap(s => s.pids),
    ...out.services.map(s => s.pid)])].filter(p => Number.isSafeInteger(p) && p > 0);
  out.processScopeTruncated = pids.length > 20;
  out.processWorkingDirectories = pids.slice(0, 20).map(pid => {
    const r = run("/usr/sbin/lsof", ["-a", "-p", String(pid), "-d", "cwd", "-Fn"]);
    return { pid, status: r.ok ? "OBSERVED" : "UNAVAILABLE",
      paths: r.ok ? r.text.split(/\r?\n/).filter(s => s.startsWith("n")).map(s => safePath(s.slice(1))) : [] };
  });
  out.scanScope = deps.scanFolders === false ? "SERVICE_AND_KNOWN_LISTENER_METADATA_ONLY" :
    "DIRECT_CHILD_HUB_FOLDERS_IN_HOME_AND_BUILDS_ONLY";
  out.folders = []; out.directoryScans = []; out.backupFoldersSkipped = 0;
  for (const parent of deps.scanFolders === false ? [] : [home, path.join(home, "Builds")]) {
    const m = metadata(parent);
    if (!m.directory || m.symlink) { out.directoryScans.push({ location: safePath(parent), status: "NOT_SCANNED", metadata: m }); continue; }
    try {
      const names = fs.readdirSync(parent).filter(n => /^GuardianPosseHub(?:[-_. ].*)?$/.test(n)).sort();
      out.directoryScans.push({ location: safePath(parent), status: "SCANNED", truncated: names.length > 40 });
      for (const name of names.slice(0, 40)) {
        if (/(?:^|[-_. ])(?:recovery|backups?)(?:[-_. ]|$)/i.test(name)) { out.backupFoldersSkipped++; continue; }
        const root = path.join(parent, name), m = metadata(root), row = { location: safePath(root), metadata: m };
        if (m.directory && !m.symlink && m.ownerMatches && !m.groupOrOtherWritable) {
          const g = run("/usr/bin/git", ["--no-pager", "-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-C", root, "rev-parse", "--show-toplevel", "HEAD"]);
          const lines = g.text.trim().split(/\r?\n/);
          row.head = g.ok && lines.length === 2 && lines[0] === root && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(lines[1]) ? lines[1] : "NOT_VERIFIED";
          if (g.budgetExceeded) {
            row.sourceInspection = "SKIPPED_COMMAND_BUDGET";
            out.folders.push(row);
            continue;
          }
          row.startScript = fingerprint(path.join(root, "scripts/offline/start.sh"));
          row.fullHubStartScript = fingerprint(path.join(root, "scripts/offline/start-hub-full.sh"));
          row.packageManifest = fingerprint(path.join(root, "package.json"));
          row.apiBuildEntrypoint = metadata(path.join(root, "artifacts/api-server/dist/index.mjs"));
        } else row.sourceInspection = "SKIPPED_UNSAFE_OR_NON_DIRECTORY";
        out.folders.push(row);
      }
    } catch { out.directoryScans.push({ location: safePath(parent), status: "UNAVAILABLE" }); }
  }
  out.commandsAttempted = commands;
  return out;
}

function nativeCommand() {
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" node - <<\'GP_PATH_BUILD_BASELINE\'\n' +
    collectNativeBaseline.toString() + '\ntry { console.log(JSON.stringify(collectNativeBaseline(), null, 2)); } catch { console.log(JSON.stringify({status:"BASELINE_CHECK_STOPPED",rawErrors:"WITHHELD",writesPerformed:false})); process.exitCode=1; }\nGP_PATH_BUILD_BASELINE\n';
}
module.exports = { collectNativeBaseline, nativeCommand };
if (require.main === module) console.log(JSON.stringify(collectNativeBaseline(), null, 2));
