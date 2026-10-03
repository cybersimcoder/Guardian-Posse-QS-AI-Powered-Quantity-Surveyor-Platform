"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

/** Service registration is not health evidence. Never fall back on a query error. */
function inspectManagedHub(options = {}) {
  if ((options.platform || process.platform) !== "darwin") return { mode: "unmanaged" };
  const execute = options.execute || execFileSync;
  const home = options.home || os.homedir();
  const uid = options.uid === undefined ? process.getuid() : options.uid;
  const exists = options.exists || fs.existsSync;
  const read = options.read || ((file) => fs.readFileSync(file, "utf8"));
  const plist = path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist");
  const settings = { encoding: "utf8", timeout: 3000, maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"] };
  let loaded = false;
  try {
    execute("/bin/launchctl", ["print", `gui/${uid}/com.guardianposse.hub`], settings);
    loaded = true;
  } catch (error) {
    if (!/Could not find (?:specified )?service/i.test(String(error.stderr || "")))
      return { mode: "unknown", reason: "Cannot inspect the Hub supervisor. No second server will be started." };
  }
  if (!exists(plist)) return loaded
    ? { mode: "unknown", reason: "A Hub supervisor is registered but its configuration is missing." }
    : { mode: "unmanaged" };
  try {
    const extract = (key) => String(execute("/usr/bin/plutil", ["-extract", key, "raw", "-o", "-", plist], settings)).trim();
    if (extract("Label") !== "com.guardianposse.hub") throw new Error("unexpected_label");
    const root = extract("WorkingDirectory");
    if (!path.isAbsolute(root)) throw new Error("nonabsolute_root");
    let guardianPort = 5173;
    const envFile = path.join(root, ".env.offline");
    if (exists(envFile)) {
      // Parse only a literal local UI port; never evaluate configuration or log it.
      const matches = read(envFile).split(/\r?\n/).filter(line => /^\s*(?:export\s+)?GUARDIAN_PORT\s*=/.test(line));
      if (matches.length > 1) throw new Error("duplicate_port");
      if (matches.length) {
        const match = matches[0].match(/^\s*(?:export\s+)?GUARDIAN_PORT\s*=\s*(?:([0-9]+)|"([0-9]+)"|'([0-9]+)')\s*(?:#.*)?$/);
        const port = match ? Number(match[1] || match[2] || match[3]) : NaN;
        if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("invalid_port");
        guardianPort = port;
      }
    }
    return { mode: "managed", loaded, url: `http://localhost:${guardianPort}` };
  } catch {
    return { mode: "unknown", reason: "Hub configuration could not be verified. No second server will be started." };
  }
}
module.exports = { inspectManagedHub };