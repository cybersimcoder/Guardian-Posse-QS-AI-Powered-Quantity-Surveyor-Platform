"use strict";
// Observation to stdout only. No persistence, lifecycle action, key use or queue open.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), cp = require("node:child_process");
const { pathToFileURL } = require("node:url");
const { collect: postedit, EDITED_HASH, PLIST_HASH } = require("./mac-telemetry-postedit-readonly.cjs");
const { LIFECYCLE_FILES, PINS } = require("./mac-telemetry-activation-preflight.cjs");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const fail = code => { throw Object.assign(Error(code), { code }); };
const command = (file, args) => cp.execFileSync(file, args, {
  encoding: "utf8", timeout: 2500, maxBuffer: 4096, stdio: ["ignore", "pipe", "pipe"],
});
function bootObservation(run, now) {
  const uuid = run("/usr/sbin/sysctl", ["-n", "kern.bootsessionuuid"]).trim();
  const time = run("/usr/sbin/sysctl", ["-n", "kern.boottime"]).trim();
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(uuid)) fail("BOOT_SESSION_UNVERIFIED");
  const parts = time.match(/^\{\s*sec\s*=\s*(\d+),\s*usec\s*=\s*(\d+)\s*\}[^\r\n]*$/);
  if (!parts) fail("BOOT_TIME_UNVERIFIED");
  const seconds = Number(parts[1]), micros = Number(parts[2]);
  const started = seconds * 1000 + Math.floor(micros / 1000);
  if (!Number.isSafeInteger(seconds) || seconds < 1 || !Number.isSafeInteger(micros) ||
      micros > 999999 || !Number.isSafeInteger(started) || started > now) fail("BOOT_TIME_UNVERIFIED");
  return { sessionSha256: hash("gp-local-boot-session/v1:" + uuid.toLowerCase()),
    bootTimeSha256: hash(`gp-local-boot-time/v1:${seconds}:${micros}`),
    uptimeSeconds: Math.floor((now - started) / 1000), scope: "LOCAL_OS_REPORT_NOT_HARDWARE_ATTESTATION" };
}
function processSnapshot(state, boot, uid) {
  if (!state || Object.prototype.toString.call(state.members) !== "[object Map]" ||
      state.members.size < 1 || state.members.size > 512 || !Array.isArray(state.supervisors) ||
      state.supervisors.length !== 1 || !Array.isArray(state.agents) || state.agents.length !== 1 ||
      state.agents[0].label !== "com.guardianposse.hub" || state.agents[0].loaded !== true ||
      !Array.isArray(state.unknownListeners) || state.unknownListeners.length) fail("OWNED_PROCESS_BASELINE_UNVERIFIED");
  const identify = row => {
    if (!row || !Number.isSafeInteger(row.pid) || row.pid < 1 || row.uid !== uid ||
        typeof row.birth !== "string" || !/^[A-Za-z]{3} [A-Za-z]{3} \d{1,2} \d{2}:\d{2}:\d{2} \d{4}$/.test(row.birth) ||
        typeof row.state !== "string" || !row.state || row.state.startsWith("Z") ||
        typeof row.executable !== "string" || !row.executable || row.executable.length > 8192)
      fail("PROCESS_BIRTH_IDENTITY_UNVERIFIED");
    return hash(JSON.stringify(["gp-process-birth/v1", boot.sessionSha256, row.pid, uid, row.birth, hash(row.executable)]));
  };
  const all = [...state.members].map(([pid, row]) => {
    if (pid !== row.pid) fail("PROCESS_MEMBERSHIP_UNVERIFIED");
    return identify(row);
  }).sort();
  const supervisor = identify(state.supervisors[0]), startupJob = identify(state.agents[0].identity);
  if (!all.includes(supervisor) || !all.includes(startupJob)) fail("PROCESS_MEMBERSHIP_UNVERIFIED");
  return { ownedProcessCount: all.length, supervisorIdentitySha256: supervisor,
    startupJobIdentitySha256: startupJob, memberIdentitySha256: all,
    scope: "CURRENT_OWNED_PROCESS_BIRTHS_NOT_SIGNER_OR_HISTORICAL_RESTART_PROOF" };
}
function staticFiles(root, home, uid, lifecycleHashes, expectedEditedHash, expectedPlistHash) {
  const selected = [...LIFECYCLE_FILES.map(file => [path.join(root, file), lifecycleHashes?.[file]]),
    [path.join(root, "scripts/offline/start.sh"), expectedEditedHash],
    [path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist"), expectedPlistHash]];
  return selected.map(([file, digest]) => {
    if (!/^[a-f0-9]{64}$/.test(digest || "") || !file.startsWith(home + path.sep)) fail("STATIC_SOURCE_PIN_REQUIRED");
    let parent = home;
    for (const part of path.relative(home, path.dirname(file)).split(path.sep).filter(Boolean)) {
      parent = path.join(parent, part); const st = fs.lstatSync(parent);
      if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== uid || (st.mode & 0o7022)) fail("UNSAFE_BASELINE_SOURCE");
    }
    const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
      const st = fs.fstatSync(fd);
      if (!st.isFile() || st.uid !== uid || st.nlink !== 1 || (st.mode & 0o7022) ||
          st.size > 2 * 1024 * 1024) fail("UNSAFE_BASELINE_SOURCE");
      const bytes = Buffer.alloc(st.size + 1), length = fs.readSync(fd, bytes, 0, bytes.length, 0);
      const after = fs.fstatSync(fd), current = fs.lstatSync(file);
      const fields = ["dev", "ino", "uid", "gid", "mode", "nlink", "size", "mtimeMs", "ctimeMs"];
      if (length !== st.size || hash(bytes.subarray(0, length)) !== digest ||
          fields.some(key => st[key] !== after[key] || st[key] !== current[key])) fail("BASELINE_SOURCE_DRIFT");
      return { sha256: digest, metadataSha256: hash(JSON.stringify(fields.map(key => st[key]))) };
    } finally { fs.closeSync(fd); }
  });
}
async function collect({ home = os.homedir(), lifecycleHashes, posteditOptions = {},
  loadLifecycle = file => import(pathToFileURL(file).href), run = command, clock = Date.now,
  host = { platform: process.platform, arch: process.arch, uid: process.getuid?.(),
    node: Number(process.versions.node.split(".")[0]) } } = {}) {
  const report = { schema: "gp.mac.telemetry.reboot-baseline.v1", status: "BASELINE_NOT_CAPTURED",
    filesWritten: false, servicesChanged: false, launcherChanged: false, startupRegistrationsChanged: false,
    keychainAccessed: false, privateCredentialContentsRead: false, journalContentsRead: false,
    telemetrySent: false, hostedRequestsMade: false, locksCreatedOrRemoved: false,
    restartAuthorized: false, rebootAuthorized: false, outageAuthorized: false, productionReady: false,
    rebootAcceptance: "NOT_VERIFIED", signingKeyAvailability: "NOT_CHECKED",
    queuePreservation: "NOT_VERIFIED_METADATA_ONLY", retainedReceiverEvidence: "NOT_COLLECTED" };
  try {
    if (host.platform !== "darwin" || host.arch !== "arm64" || !Number.isInteger(host.uid) ||
        host.uid <= 0 || !Number.isInteger(host.node) || host.node < 22) fail("NATIVE_MAC_NODE22_NONROOT_REQUIRED");
    const start = clock();
    if (!Number.isSafeInteger(start)) fail("OBSERVATION_CLOCK_UNVERIFIED");
    const boot = bootObservation(run, start);
    let lifecycle, root, first, pinned;
    const observation = await postedit({ ...posteditOptions, home, host, lifecycleHashes, now: start,
      loadLifecycle: async file => {
        lifecycle = await loadLifecycle(file);
        if (typeof lifecycle.inventory !== "function" || typeof lifecycle.execute !== "function") fail("LIFECYCLE_OBSERVER_UNAVAILABLE");
        return { execute: async options => {
          if (options.action !== "status" || Object.keys(options).sort().join(",") !== "action,root") fail("ONLY_STATUS_ALLOWED");
          root = options.root;
          pinned = staticFiles(root, home, host.uid, lifecycleHashes,
            posteditOptions.expectedEditedHash ?? EDITED_HASH, posteditOptions.expectedPlistHash ?? PLIST_HASH);
          first = processSnapshot(lifecycle.inventory(root), boot, host.uid);
          return lifecycle.execute(options); // The maintained status-only path, never apply.
        } };
      } });
    report.observation = observation;
    if (observation.status !== "READ_ONLY_POST_EDIT_OBSERVATION" || observation.blockers.length || !first)
      fail("POST_EDIT_GATE_INCOMPLETE");
    const final = processSnapshot(lifecycle.inventory(root), boot, host.uid);
    const checked = staticFiles(root, home, host.uid, lifecycleHashes,
      posteditOptions.expectedEditedHash ?? EDITED_HASH, posteditOptions.expectedPlistHash ?? PLIST_HASH);
    if (JSON.stringify(pinned) !== JSON.stringify(checked)) fail("BASELINE_SOURCE_DRIFT");
    const finish = clock(), afterBoot = bootObservation(run, finish);
    if (finish < start || finish - start > 120000 || afterBoot.sessionSha256 !== boot.sessionSha256 ||
        afterBoot.bootTimeSha256 !== boot.bootTimeSha256) fail("BOOT_OR_CLOCK_CHANGED_DURING_OBSERVATION");
    if (first.supervisorIdentitySha256 !== final.supervisorIdentitySha256 ||
        first.startupJobIdentitySha256 !== final.startupJobIdentitySha256) fail("SUPERVISION_CHANGED_DURING_OBSERVATION");
    const st = fs.lstatSync(root);
    report.capturedAt = new Date(finish).toISOString();
    report.observationDurationMs = finish - start;
    report.installationBindingSha256 = hash(JSON.stringify(["gp-local-installation/v1", home, root, host.uid, st.dev, st.ino]));
    report.installationBindingScope = "LOCAL_PATH_OWNER_AND_DIRECTORY_METADATA_NOT_MACHINE_IDENTITY";
    report.boot = afterBoot;
    report.processes = final;
    report.memberSetChangedDuringObservation = JSON.stringify(first.memberIdentitySha256) !== JSON.stringify(final.memberIdentitySha256);
    report.publicFingerprints = { ...(posteditOptions.pins ?? PINS) };
    report.staticSourceSnapshotSha256 = hash(JSON.stringify(checked));
    report.status = "READ_ONLY_BASELINE_CAPTURED_NOT_REBOOT_ACCEPTANCE";
    report.note = "Retain this unsigned JSON privately. It is a future comparison baseline, not permission to reboot or proof of key/queue survival.";
  } catch (error) {
    report.reason = /^[A-Z][A-Z0-9_]{0,99}$/.test(error.code || "") ? error.code : "BASELINE_OBSERVATION_UNVERIFIED";
    report.note = "Stop and share only sanitized JSON. No restart, reboot, repair, lock removal or retry is authorized.";
  }
  return report;
}
module.exports = { collect, bootObservation, processSnapshot, staticFiles };
