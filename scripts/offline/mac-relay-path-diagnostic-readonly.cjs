"use strict";
const fs = require("node:fs"), path = require("node:path");
const { spawnSync } = require("node:child_process");

function collect(deps = {}) {
  const host = deps.host || { platform: process.platform, arch: process.arch, uid: process.getuid?.() };
  const result = { status: "NOT_READY", scope: "NATIVE_METADATA_ONLY",
    writesPerformed: false, applicationCodeExecuted: false, configBodiesRead: false,
    httpRequests: false, piContact: false };
  if (host.platform !== "darwin" || host.arch !== "arm64" || !Number.isInteger(host.uid) || host.uid <= 0)
    return { ...result, reason: "NATIVE_APPLE_SILICON_NORMAL_USER_REQUIRED" };
  const io = deps.fs || fs, execute = deps.execute || spawnSync, home = deps.home || process.env.HOME;
  if (typeof home !== "string" || !path.isAbsolute(home) || /[\x00-\x1f\x7f]/.test(home))
    return { ...result, reason: "HOME_UNAVAILABLE" };
  function meta(file) {
    try {
      const s = io.lstatSync(file);
      return { observed: true, directory: s.isDirectory(), symlink: s.isSymbolicLink(),
        ownerMatches: s.uid === host.uid, groupOrOtherWritable: Boolean(s.mode & 0o022) };
    } catch (e) { return { observed: false, reason: e.code === "ENOENT" ? "MISSING" : "UNKNOWN" }; }
  }
  const safe = m => m.observed && m.directory && !m.symlink && m.ownerMatches && !m.groupOrOtherWritable;
  try { if (!safe(meta(home)) || io.realpathSync(home) !== home)
    return { ...result, reason: "HOME_NOT_SAFE" }; }
  catch { return { ...result, reason: "HOME_NOT_VERIFIED" }; }
  const root = path.join(home, "GuardianPosseHub"), hub = meta(root);
  result.hub = hub;
  result.artifactParent = safe(hub) ? meta(path.join(root, "artifacts")) : { reason: "PARENT_NOT_SAFE" };
  result.listeners = {};
  for (const port of [8080, 18080]) {
    try {
      const r = execute("/usr/sbin/lsof", ["-nP", "-iTCP:" + port, "-sTCP:LISTEN", "-Fpu"],
        { env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C" },
          encoding: "utf8", timeout: 10000, maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"] });
      const lines = typeof r.stdout === "string" ? r.stdout.trim().split(/\r?\n/).filter(Boolean) : [];
      const users = lines.filter(s => /^u\d+$/.test(s));
      result.listeners[port] = {
        exitStatus: Number.isInteger(r.status) ? r.status : null,
        errorOrSignal: Boolean(r.error || r.signal), stderrPresent: Boolean(r.stderr?.trim()),
        fieldCodes: [...new Set(lines.map(s => /^[a-zA-Z]/.test(s) ? s[0] : "?"))].sort(),
        processCount: lines.filter(s => /^p\d+$/.test(s)).length,
        ownerFields: users.length, otherOwnerObserved: users.some(s => Number(s.slice(1)) !== host.uid),
        runtimeIdentity: "NOT_VERIFIED",
      };
    } catch { result.listeners[port] = { reason: "PROBE_UNAVAILABLE", runtimeIdentity: "NOT_VERIFIED" }; }
  }
  return result;
}
module.exports = { collect };
if (require.main === module) console.log(JSON.stringify(collect(), null, 2));
