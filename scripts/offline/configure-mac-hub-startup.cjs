#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const HUB = "com.guardianposse.hub";
const TRAY = "com.guardianposse.tray";
const digest = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

/** launchctl versions render boolean overrides either as booleans or words. */
function parseDisabledFlags(output) {
  const text = String(output).trim();
  const map = text.match(/^disabled services\s*=\s*\{([\s\S]*?)\}\s*$/);
  const lines = (map ? map[1] : text).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const values = new Map();
  for (const line of lines) {
    const row = line.match(/^"([^"]+)"\s*=>\s*(true|false|enabled|disabled)\s*,?$/);
    if (!row || values.has(row[1])) throw new Error("Unrecognized or duplicate launchctl policy output.");
    values.set(row[1], row[2] === "true" || row[2] === "disabled");
  }
  // An absent override means enabled only in a complete, recognized map.
  if (!map && (!values.has(HUB) || !values.has(TRAY)))
    throw new Error("Incomplete launchctl policy output.");
  return { hubDisabled: values.get(HUB) ?? false, trayDisabled: values.get(TRAY) ?? false };
}

/** Next-login policy only: never bootout, kill, restart or rewrite the Hub. */
function configureStartup(options = {}) {
  if ((options.platform || process.platform) !== "darwin") throw new Error("This operation requires the native Mac Hub.");
  const uid = options.uid === undefined ? process.getuid() : options.uid;
  if (!Number.isInteger(uid) || uid <= 0) throw new Error("Run as the Hub's signed-in user, not root or sudo.");
  const home = fs.realpathSync(options.home || os.homedir());
  const execute = options.execute || execFileSync;
  const command = (tool, args) => String(execute(tool, args, {
    encoding: "utf8", timeout: 5000, maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"],
  })).trim();
  const agents = path.join(home, "Library/LaunchAgents");
  const hubFile = path.join(agents, `${HUB}.plist`);
  const trayFile = path.join(agents, `${TRAY}.plist`);
  const ownedFile = (file) => {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.uid !== uid || stat.size > 65536)
      throw new Error("Expected a regular owner-controlled service configuration.");
  };
  // Refuse parent symlinks; a service policy change may touch only this user's
  // literal LaunchAgents directory and private recovery folder.
  for (const file of [path.join(home, "Library"), agents]) {
    const stat = fs.lstatSync(file);
    if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== uid) throw new Error("Unsafe service directory.");
  }
  ownedFile(hubFile);
  const extract = (file, key) => command("/usr/bin/plutil", ["-extract", key, "raw", "-o", "-", file]);
  if (extract(hubFile, "Label") !== HUB || extract(hubFile, "RunAtLoad") !== "true")
    throw new Error("The existing automatic Hub service must be confirmed before changing Electron startup.");
  const runtimeRoot = fs.realpathSync(extract(hubFile, "WorkingDirectory"));
  for (const restricted of ["Downloads", "Desktop", "Documents", "Library/Mobile Documents", "Library/CloudStorage"]) {
    const prefix = path.join(home, restricted);
    if (runtimeRoot === prefix || runtimeRoot.startsWith(prefix + path.sep))
      throw new Error("Hub startup points into a macOS protected folder. Perform a reviewed state-preserving migration first; do not disable the working GUI fallback.");
  }
  const hubHash = digest(fs.readFileSync(hubFile));
  const trayExists = fs.existsSync(trayFile);
  if (trayExists) { ownedFile(trayFile); if (extract(trayFile, "Label") !== TRAY) throw new Error("Unexpected tray service label."); }
  const disabledOutput = command("/bin/launchctl", ["print-disabled", `gui/${uid}`]);
  const before = parseDisabledFlags(disabledOutput);
  if (!options.apply) return { mode: "READ_ONLY", ...before, trayPlistPresent: trayExists, changes: "none" };
  const recoveryParent = path.join(home, "Library/Application Support/Guardian Posse");
  for (const folder of [path.join(home, "Library/Application Support"), recoveryParent]) {
    if (!fs.existsSync(folder)) fs.mkdirSync(folder, { mode: 0o700 });
    const stat = fs.lstatSync(folder);
    if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== uid || (stat.mode & 0o022)) throw new Error("Unsafe recovery directory.");
  }
  const recovery = fs.mkdtempSync(path.join(recoveryParent, "startup-recovery-"));
  fs.chmodSync(recovery, 0o700);
  const original = trayExists ? fs.readFileSync(trayFile) : null;
  if (original) fs.writeFileSync(path.join(recovery, "tray.plist"), original, { mode: 0o600, flag: "wx" });
  const recordFile = path.join(recovery, "policy.json");
  const record = { ...before, trayPlistPresent: trayExists, traySha256: original ? digest(original) : null, applied: false };
  fs.writeFileSync(recordFile, JSON.stringify(record, null, 2), { mode: 0o600, flag: "wx" });
  let stage = "disable_tray";
  try {
    command("/bin/launchctl", ["disable", `gui/${uid}/${TRAY}`]);
    stage = "enable_hub";
    command("/bin/launchctl", ["enable", `gui/${uid}/${HUB}`]);
    stage = "verify_login_flags";
    const after = parseDisabledFlags(command("/bin/launchctl", ["print-disabled", `gui/${uid}`]));
    if (!after.trayDisabled || after.hubDisabled) throw new Error("Startup flags could not be verified.");
    stage = "verify_hub_configuration";
    if (digest(fs.readFileSync(hubFile)) !== hubHash) throw new Error("Hub configuration changed.");
    stage = "remove_backed_up_tray";
    if (original) {
      ownedFile(trayFile);
      if (digest(fs.readFileSync(trayFile)) !== record.traySha256) throw new Error("Tray configuration changed concurrently.");
      fs.unlinkSync(trayFile);
    }
    stage = "write_completion_record";
    record.applied = true;
    fs.writeFileSync(recordFile, JSON.stringify(record, null, 2), { mode: 0o600 });
    return { mode: "CONFIGURED_FOR_NEXT_LOGIN", recovery, currentElectron: "left_running", hub: "not_restarted", hardwareAcceptance: "NOT_VERIFIED" };
  } catch (error) {
    // Restore only the two policy flags and byte-identical tray configuration.
    // Do not turn failed recovery into an apparent successful configuration.
    let restored = true;
    for (const [label, disabled] of [[TRAY, before.trayDisabled], [HUB, before.hubDisabled]]) {
      try { command("/bin/launchctl", [disabled ? "disable" : "enable", `gui/${uid}/${label}`]); } catch { restored = false; }
    }
    if (original && !fs.existsSync(trayFile)) {
      try { fs.writeFileSync(trayFile, original, { mode: 0o600, flag: "wx" }); } catch { restored = false; }
    }
    // Successful rollback commands alone are not evidence of restored state.
    try {
      const flags = parseDisabledFlags(command("/bin/launchctl", ["print-disabled", `gui/${uid}`]));
      if (flags.hubDisabled !== before.hubDisabled || flags.trayDisabled !== before.trayDisabled)
        restored = false;
      ownedFile(hubFile);
      if (digest(fs.readFileSync(hubFile)) !== hubHash) restored = false;
      if (original) {
        ownedFile(trayFile);
        if (digest(fs.readFileSync(trayFile)) !== record.traySha256) restored = false;
      } else if (fs.existsSync(trayFile)) restored = false;
    } catch { restored = false; }
    record.applied = false;
    record.failureStage = stage;
    record.commandExitStatus = Number.isInteger(error.status) ? error.status : null;
    record.recoveryVerified = restored;
    try { fs.writeFileSync(recordFile, JSON.stringify(record, null, 2), { mode: 0o600 }); } catch { restored = false; }
    throw new Error(`Startup policy failed at ${stage}; recovery ${restored ? "verified" : "requires operator review"} at ${recovery}.`);
  }
}
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && !["--status", "--apply"].includes(args[0]))) {
    console.error("Usage: node configure-mac-hub-startup.cjs [--status|--apply]"); process.exitCode = 1;
  } else {
    try { console.log(JSON.stringify(configureStartup({ apply: args[0] === "--apply" }), null, 2)); }
    catch (error) { console.error(error.message); process.exitCode = 1; }
  }
}
module.exports = { configureStartup, parseDisabledFlags };