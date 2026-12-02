"use strict";
// No renderer bridge. Only an explicit native menu action starts the bundled
// agent, in its OWN Electron process/session with its original .lsoa custody.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFile, spawn } = require("node:child_process");
const { promisify } = require("node:util");
const run = promisify(execFile);
const MANIFEST = "desktop/jacob-native-agent/payload.json";

function confined(root, relative) {
  if (typeof relative !== "string" || relative.includes("\\") || relative.includes(":") ||
      relative.split("/").some(p => !p || p === "." || p === "..")) throw Error("Unsafe native resource");
  let file = root;
  for (const part of relative.split("/")) {
    file = path.join(file, part);
    if (fs.lstatSync(file).isSymbolicLink()) throw Error("Linked native resource");
  }
  return file;
}
async function validateNativeAgent(root, platform = process.platform, architecture = process.arch) {
  const expected = {
    darwin: { architecture: "arm64", entry: "Guardian Posse LSOA.app",
      compiled: "Guardian Posse LSOA.app/Contents/Resources/app.asar" },
    win32: { architecture: "x64", entry: "Guardian Posse LSOA.exe", compiled: "resources/app.asar" },
  }[platform];
  if (!expected || architecture !== expected.architecture) throw Error("Unsupported native agent host");
  const manifestFile = confined(root, MANIFEST);
  if (fs.statSync(manifestFile).size > 32 * 1024 * 1024) throw Error("Native inventory too large");
  const m = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  if (m.schema !== "gp.jacob.native-agent.v1" || m.platform !== platform ||
      m.architecture !== architecture || m.entry !== expected.entry ||
      m.bundleId !== "com.guardianposse.lsoa" || m.version !== "0.1.0" ||
      !Array.isArray(m.files) || !m.files.length || m.files.length > 100000 ||
      !m.files.some(row => row.path === expected.compiled && row.size > 0)) throw Error("Incomplete native agent");
  const base = confined(root, "desktop/jacob-native-agent/app");
  const observed = [];
  let total = 0;
  async function walk(folder, prefix = "") {
    for (const name of (await fs.promises.readdir(folder)).sort()) {
      const relative = prefix + name, file = path.join(folder, name);
      const st = await fs.promises.lstat(file);
      if (st.isSymbolicLink()) {
        const target = await fs.promises.readlink(file), resolved = await fs.promises.realpath(file);
        if (path.isAbsolute(target) || !resolved.startsWith(base + path.sep)) throw Error("Escaping native link");
        observed.push({ path: relative, type: "symlink", target });
      } else if (st.isDirectory()) await walk(file, relative + "/");
      else if (st.isFile() && st.nlink === 1) {
        total += st.size;
        if (total > 16 * 1024 ** 3) throw Error("Native byte bound exceeded");
        const hash = crypto.createHash("sha256");
        for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
        const after = await fs.promises.lstat(file);
        if (st.ino !== after.ino || st.size !== after.size || st.mtimeMs !== after.mtimeMs) throw Error("Native file changed");
        observed.push({ path: relative, type: "file", size: st.size, sha256: hash.digest("hex") });
      } else throw Error("Unsafe native file");
      if (observed.length > 100000) throw Error("Native inventory bound exceeded");
    }
  }
  await walk(base);
  const sort = rows => rows.sort((a, b) => Buffer.compare(Buffer.from(a.path), Buffer.from(b.path)));
  // Compare fields explicitly, not object insertion order from two languages.
  if (JSON.stringify(sort(observed).map(r => [r.path, r.type, r.size, r.sha256, r.target])) !==
      JSON.stringify(sort(m.files).map(r => [r.path, r.type, r.size, r.sha256, r.target])))
    throw Error("Native agent inventory changed");
  return { entry: confined(base, expected.entry), manifest: m };
}
function windowsVerifierPath(resourcesPath) {
  if (typeof resourcesPath !== "string" || !path.isAbsolute(resourcesPath))
    throw Error("Packaged verifier resources required");
  const file = confined(resourcesPath, "jacob-desktop/verify-windows-signatures.ps1");
  const st = fs.lstatSync(file);
  if (!st.isFile() || st.nlink !== 1 || !st.size || st.size > 256 * 1024)
    throw Error("Invalid external signature verifier");
  // The archived original remains inside app.asar with this trusted module.
  // PowerShell receives a REAL file, only after exact equality with that copy.
  const expected = fs.readFileSync(path.join(__dirname, "verify-windows-signatures.ps1"));
  if (!fs.readFileSync(file).equals(expected)) throw Error("External signature verifier changed");
  return file;
}
async function openNativeAgent({ root, packaged, resourcesPath, platform = process.platform, architecture = process.arch, execute = run, start = spawn }) {
  if (!packaged) throw Error("Bundled native skills require a prepared desktop package");
  const { entry, manifest } = await validateNativeAgent(root, platform, architecture);
  const env = {};
  for (const key of ["HOME", "USER", "LOGNAME", "SystemRoot", "WINDIR", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "TEMP", "TMP"])
    if (process.env[key]) env[key] = process.env[key];
  env.PATH = platform === "darwin" ? "/usr/bin:/bin:/usr/sbin:/sbin" :
    path.join(process.env.SystemRoot || "C:\\Windows", "System32");
  const options = { timeout: 60000, maxBuffer: 65536, windowsHide: true, env };
  if (platform === "darwin") {
    await execute("/usr/bin/codesign", ["--verify", "--deep", "--strict", "-R",
      'anchor apple generic and identifier "com.guardianposse.lsoa"', entry], options);
    // LaunchServices retains the native agent's own application/Keychain/session
    // identity. Do not import its IPC or network session into the Hub process.
    await execute("/usr/bin/open", ["-n", "-a", entry], options);
  } else {
    if (typeof manifest.publisherName !== "string" || !manifest.publisherName.trim() || manifest.publisherName.length > 200)
      throw Error("Approved native publisher required");
    const ps = path.join(process.env.SystemRoot || "C:\\Windows", "System32/WindowsPowerShell/v1.0/powershell.exe");
    await execute(ps, ["-NoProfile", "-NonInteractive", "-File",
      windowsVerifierPath(resourcesPath), "-Root", path.dirname(entry),
      "-MainExecutable", path.basename(entry), "-ExpectedPublisher", manifest.publisherName], options);
    // No inherited Replit/cloud/CI credentials or arbitrary command-line options.
    await new Promise((resolve, reject) => {
      const child = start(entry, [], { env, detached: true, stdio: "ignore", windowsHide: false });
      child.once("error", reject);
      child.once("spawn", () => { child.unref(); resolve(); });
    });
  }
}
module.exports = { validateNativeAgent, openNativeAgent, windowsVerifierPath };
