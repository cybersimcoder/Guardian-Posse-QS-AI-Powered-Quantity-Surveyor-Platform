"use strict";
// Native observation only: no process arguments, environment, configuration or credentials.
const path = require("node:path");
const { spawnSync } = require("node:child_process");
function insist(ok, code) { if (!ok) throw Error(code); }
function program(name) {
  return /^(node|nginx|postgres|ollama|Electron|electron|python3?|ruby|java)$/.test(name)
    ? name : "OTHER";
}
function sockets(text, uid) {
  const processes = new Map();
  let current;
  for (const line of text.split("\n")) {
    if (/^p[1-9]\d*$/.test(line)) {
      const pid = Number(line.slice(1));
      insist(Number.isSafeInteger(pid), "INVALID_PROCESS_ID");
      current = { pid, uid: null, program: "OTHER", sockets: [] };
      insist(!processes.has(pid), "DUPLICATE_PROCESS_RECORD");
      processes.set(pid, current);
    } else if (line.startsWith("c")) {
      insist(current, "UNBOUND_PROCESS_NAME");
      current.program = program(line.slice(1));
    } else if (/^u\d+$/.test(line)) {
      insist(current, "UNBOUND_PROCESS_OWNER");
      current.uid = Number(line.slice(1));
    } else if (line.startsWith("n")) {
      insist(current, "UNBOUND_SOCKET");
      const port = line.match(/:(\d+)$/)?.[1];
      insist(port && Number(port) > 0 && Number(port) <= 65535, "UNRECOGNIZED_SOCKET");
      const item = { port: Number(port), binding: /^n(?:127\.0\.0\.1|\[::1\]):/.test(line)
        ? "LOOPBACK" : "OTHER_OR_WILDCARD" };
      if (!current.sockets.some(s => s.port === item.port && s.binding === item.binding))
        current.sockets.push(item);
    } else insist(line === "" || /^f/.test(line), "UNRECOGNIZED_LISTENER_FIELD");
  }
  const result = [...processes.values()];
  insist(result.length <= 64, "TOO_MANY_VISIBLE_PROCESSES");
  insist(result.every(p => p.uid === uid && p.sockets.length > 0), "PROCESS_OWNER_OR_SOCKET_UNVERIFIED");
  return result.sort((a, b) => a.pid - b.pid);
}
function location(text, pid, home, folder) {
  const lines = text.split("\n").filter(Boolean);
  insist(lines.filter(x => x.startsWith("p")).length === 1 &&
    lines.includes("p" + pid), "CWD_PROCESS_ID_MISMATCH");
  const names = lines.filter(x => x.startsWith("n"));
  insist(names.length === 1 && path.isAbsolute(names[0].slice(1)), "CWD_UNAVAILABLE");
  const cwd = names[0].slice(1);
  const relative = path.relative(home, cwd);
  if (relative === "" || relative.startsWith("..") || path.isAbsolute(relative))
    return { location: relative === "" ? "HOME" : "OUTSIDE_HOME", application: "UNKNOWN" };
  const parts = relative.split(path.sep);
  const at = parts.lastIndexOf("artifacts");
  const apps = ["api-server", "ai-governance-evidence", "guardianposse-grid", "autospec",
    "bfs-recruiter-guide-reference", "forward-plan-engine", "guardian-crm", "guardian-qs",
    "kojie-talent-scout", "kojie-tools", "lsoa-desktop-agent", "sovereign-wl-composer",
    "verified-legal-ai"];
  const application = at >= 0 && apps.includes(parts[at + 1]) ? parts[at + 1] : "UNKNOWN";
  const approvedRoot = /^GuardianPosseHub[A-Za-z0-9._-]*$/.test(parts[0]);
  return { location: parts[0] === folder ? "COMPLETED_CANDIDATE"
    : parts[0] === "GuardianPosseHub-owner-master-review" ? "STAGED_REVIEW"
      : approvedRoot ? "OTHER_HUB_CHECKOUT" : "OTHER_HOME_DIRECTORY",
    application, ...(approvedRoot ? { checkoutFolder: parts[0] } : {}) };
}
function collect({ home, folder, host = {
  platform: process.platform, arch: process.arch, uid: process.getuid?.(),
}, execute = spawnSync }) {
  insist(host.platform === "darwin" && host.arch === "arm64" && host.uid > 0,
    "NATIVE_MAC_USER_REQUIRED");
  insist(path.isAbsolute(home || "") &&
    /^GuardianPosseHub-isolated-build\.[A-Za-z0-9]+$/.test(folder), "INVALID_TARGET_BINDING");
  const env = { HOME: home, PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C" };
  const call = (args, noMatch = false) => {
    const r = execute("/usr/sbin/lsof", args, { env, cwd: "/", encoding: "utf8",
      timeout: 5000, maxBuffer: 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    insist(!r.error && !r.signal && typeof r.stdout === "string" &&
      !String(r.stderr || "").trim() &&
      (r.status === 0 || (noMatch && r.status === 1 && r.stdout === "")),
      "NATIVE_OBSERVATION_INCOMPLETE");
    return r.stdout;
  };
  const query = ["-nP", "-a", "-u", String(host.uid), "-iTCP", "-sTCP:LISTEN", "-Fpcun"];
  const before = sockets(call(query, true), host.uid);
  const observed = before.map(p => {
    try {
      return { ...p, cwd: location(call(["-nP", "-a", "-p", String(p.pid), "-d", "cwd", "-Fn"]),
        p.pid, home, folder) };
    } catch {
      return { ...p, cwd: { location: "UNVERIFIED", application: "UNKNOWN" } };
    }
  });
  insist(JSON.stringify(sockets(call(query, true), host.uid)) === JSON.stringify(before),
    "LISTENERS_CHANGED_DURING_OBSERVATION");
  const gaps = observed.some(p => p.cwd.location === "UNVERIFIED");
  return { schema: "gp.mac-hub.service-identity-observation.v1",
    status: gaps ? "PROCESS_IDENTITIES_OBSERVED_WITH_GAPS" : "PROCESS_IDENTITIES_OBSERVED",
    scope: "Current-user-visible TCP listeners; program and cwd observations are not release or service acceptance.",
    candidateFolder: "$HOME/" + folder, processes: observed,
    serviceIdentityAccepted: false, releaseSignaturesVerified: false,
    processArgumentsRead: false, environmentRead: false, configurationRead: false,
    keysAccessed: false, databaseAccessed: false, servicesChanged: false,
    writesPerformed: false, productionReady: false };
}
function main(binding) {
  try { console.log(JSON.stringify(collect({ ...binding, home: process.env.HOME }))); }
  catch (error) {
    console.log(JSON.stringify({ status: "READONLY_SERVICE_IDENTITY_STOPPED",
      reason: /^[A-Z_]+$/.test(error.message) ? error.message : "OBSERVATION_UNAVAILABLE",
      writesPerformed: false, servicesChanged: false, productionReady: false }));
    process.exitCode = 1;
  }
}
module.exports = { sockets, location, collect, main };
