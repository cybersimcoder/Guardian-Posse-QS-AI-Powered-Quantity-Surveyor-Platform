"use strict";
function inspectHubLogAvailability(deps = {}) {
  const fs = deps.fs || require("node:fs"), uid = deps.uid ?? process.getuid?.();
  const out = { status: "READ_ONLY_HUB_LOG_AVAILABILITY", logBytesRead: 0, writesPerformed: false,
    servicesChanged: false, databaseConnected: false, envFilesRead: false, applicationCodeExecuted: false };
  if ((deps.platform || process.platform) !== "darwin" || !Number.isInteger(uid) || uid <= 0)
    return { ...out, status: "LOG_AVAILABILITY_STOPPED", reason: "MAC_NORMAL_USER_REQUIRED" };
  const safeCode = e => ["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR","EMFILE","ENFILE"].includes(e?.code) ? e.code : "UNAVAILABLE";
  if (fs.realpathSync("/tmp") !== "/private/tmp" || fs.realpathSync("/private/tmp") !== "/private/tmp")
    return { ...out, status: "LOG_AVAILABILITY_STOPPED", reason: "EXPECTED_MAC_TEMP_LAYOUT_REQUIRED" };
  out.files = [["STDOUT","guardianposse-hub.log"],["STDERR","guardianposse-hub-err.log"]].map(([role, name]) => {
    const row = { role }; let fd, stage = "PATH_METADATA";
    try {
      const s = fs.lstatSync("/private/tmp/" + name);
      Object.assign(row, { pathStatus: "PRESENT", regularFile: s.isFile(), symlink: s.isSymbolicLink(),
        ownerMatches: s.uid === uid, linkCount: s.nlink, groupOrOtherWritable: !!(s.mode & 0o022) });
      if (!s.isFile() || s.isSymbolicLink()) return { ...row, openStatus: "NON_REGULAR_PATH_NOT_OPENED" };
      stage = "READ_ONLY_OPEN_WITHOUT_READING";
      fd = fs.openSync("/private/tmp/" + name, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      return { ...row, openStatus: "OPENABLE_WITHOUT_READING" };
    } catch (e) { return { ...row, stage, errorCode: safeCode(e) }; }
    finally { if (fd !== undefined) try { fs.closeSync(fd); } catch {} }
  });
  const execute = deps.execute || require("node:child_process").spawnSync;
  const run = (file, args) => {
    try {
      const r = execute(file, args, { env: { PATH: "/usr/bin:/bin", LANG: "C", LC_ALL: "C" },
        encoding: "utf8", timeout: 3000, maxBuffer: 131072, stdio: ["ignore","pipe","pipe"] });
      return !r.error && !r.signal && r.status === 0 && typeof r.stdout === "string" ? r.stdout : null;
    } catch { return null; }
  };
  const currentPid = () => {
    const text = run("/bin/launchctl", ["list"]);
    const rows = text === null ? [] : text.split(/\r?\n/).map(s => s.trim().split(/\s+/))
      .filter(a => a.length === 3 && a[2] === "com.guardianposse.hub" && /^\d+$/.test(a[0]));
    const pid = rows.length === 1 ? Number(rows[0][0]) : 0;
    return Number.isSafeInteger(pid) && pid > 0 ? pid : null;
  };
  const pid = currentPid(); out.queriedHubPid = pid;
  if (!pid) return { ...out, descriptorProbeStatus: "CURRENT_HUB_PID_UNAVAILABLE" };
  const text = run("/usr/sbin/lsof", ["-nP","+L","-a","-p",String(pid),"-d","1,2","-Fpfkt"]);
  if (text === null) return { ...out, descriptorProbeStatus: "LSOF_UNAVAILABLE" };
  out.pidStableDuringProbe = currentPid() === pid;
  if (!out.pidStableDuringProbe) return { ...out, descriptorProbeStatus: "HUB_PID_CHANGED_OR_UNAVAILABLE" };
  const rows = []; let matchingProcess = false, row;
  for (const line of text.split(/\r?\n/)) {
    if (/^p\d+$/.test(line)) { matchingProcess = Number(line.slice(1)) === pid; row = undefined; }
    else if (/^f/.test(line)) {
      row = undefined;
      if (matchingProcess && /^f[12](?:[rwu])?$/.test(line)) {
        row = { role: line[1] === "1" ? "STDOUT" : "STDERR", fileType: "NOT_REPORTED", linkCount: null };
        rows.push(row);
      }
    } else if (row && /^t/.test(line)) row.fileType = ["REG","FIFO","PIPE","CHR","unix","IPv4","IPv6"].includes(line.slice(1)) ? line.slice(1) : "OTHER";
    else if (row && /^k\d+$/.test(line) && Number.isSafeInteger(Number(line.slice(1)))) row.linkCount = Number(line.slice(1));
  }
  out.descriptorProbeStatus = rows.length ? "DESCRIPTOR_METADATA_OBSERVED" : "DESCRIPTOR_METADATA_NOT_REPORTED";
  out.descriptors = rows.map(r => ({ ...r, unlinkedOpenRegularFile:
    r.linkCount === null || ["NOT_REPORTED","OTHER"].includes(r.fileType) ? null : r.fileType === "REG" && r.linkCount === 0 }));
  return out;
}
function nativeCommand() {
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" node - <<\'GP_HUB_LOG_AVAILABILITY\'\n' +
    inspectHubLogAvailability.toString() + '\ntry { console.log(JSON.stringify(inspectHubLogAvailability(), null, 2)); } catch { console.log(JSON.stringify({status:"LOG_AVAILABILITY_STOPPED",logBytesRead:0,rawErrors:"WITHHELD",servicesChanged:false})); }\nGP_HUB_LOG_AVAILABILITY\n';
}
module.exports = { inspectHubLogAvailability, nativeCommand };
if (require.main === module) {
  try { console.log(JSON.stringify(inspectHubLogAvailability(), null, 2)); }
  catch { console.log(JSON.stringify({ status: "LOG_AVAILABILITY_STOPPED", logBytesRead: 0, rawErrors: "WITHHELD" })); }
}
