"use strict";
function collectHubSupervisorSource(deps = {}) {
  const fs = deps.fs || require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
  const home = deps.home || require("node:os").homedir(), uid = deps.uid ?? process.getuid?.();
  const out = { status: "READ_ONLY_HUB_SUPERVISOR_SOURCE", writesPerformed: false, servicesChanged: false,
    databaseConnected: false, applicationCodeExecuted: false, envFilesRead: false, logContentsRead: false };
  if ((deps.platform || process.platform) !== "darwin" || !Number.isInteger(uid) || uid <= 0 ||
      typeof home !== "string" || !path.isAbsolute(home) || home === "/" || /[\x00-\x1f\x7f]/.test(home))
    return { ...out, status: "HUB_SOURCE_CHECK_STOPPED", reason: "MAC_NORMAL_USER_REQUIRED" };
  const root = path.join(home, "GuardianPosseHub");
  const scripts = ["scripts/offline/start.sh", "scripts/offline/start-hub-full.sh"];
  let r;
  try { r = (deps.execute || require("node:child_process").spawnSync)("/bin/launchctl",
    ["print", "gui/" + uid + "/com.guardianposse.hub"], {
      env: { HOME: home, PATH: "/usr/bin:/bin", LANG: "C", LC_ALL: "C" },
      encoding: "utf8", timeout: 3000, maxBuffer: 131072, stdio: ["ignore", "pipe", "pipe"],
    }); } catch { r = {}; }
  if (r.error || r.signal || r.status !== 0 || typeof r.stdout !== "string")
    return { ...out, status: "HUB_SOURCE_CHECK_STOPPED", reason: "LOADED_HUB_DEFINITION_UNAVAILABLE" };
  const text = r.stdout;
  out.workingDirectoryMatchesExpectedRoot = /^\tworking directory = (.*)$/m.exec(text)?.[1] === root;
  const program = /^\tprogram = (.*)$/m.exec(text)?.[1];
  out.loadedProgram = program === "/bin/bash" ? "SYSTEM_BASH" :
    program === "/opt/homebrew/bin/node" ? "HOMEBREW_NODE_PATH" : "OTHER_OR_NOT_REPORTED";
  const block = /^\targuments = \{\r?\n([\s\S]*?)^\t\}/m.exec(text);
  const args = block ? block[1].split(/\r?\n/).map(s => s.trim()) : [];
  out.argumentBlockObserved = !!block;
  out.recognizedScriptArguments = scripts.filter(s => args.includes(path.join(root, s)));
  out.recognizedFlags = ["--no-open", "--keep-running-not-ready"].filter(s => args.includes(s));
  out.shellInlineCommandOptionObserved = args.includes("-c");
  out.otherArgumentsWithheld = true;
  out.recognizedArgumentsDoNotProveChildStartup = true;
  const same = (a, b) => ["dev","ino","uid","mode","nlink","size","mtimeMs","ctimeMs"].every(k => a[k] === b[k]);
  out.sourceFiles = scripts.map(relative => {
    const file = path.join(root, relative), row = { location: "$HOME/GuardianPosseHub/" + relative };
    let fd;
    try {
      fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      const before = fs.fstatSync(fd);
      if (!before.isFile() || before.uid !== uid || before.nlink !== 1 ||
          !Number.isSafeInteger(before.size) || before.size <= 0 || before.size > 131072)
        return { ...row, status: "NOT_BOUNDED_OWNED_REGULAR_FILE" };
      const bytes = Buffer.alloc(before.size); let position = 0;
      while (position < bytes.length) {
        const n = fs.readSync(fd, bytes, position, bytes.length - position, position);
        if (!Number.isInteger(n) || n <= 0 || n > bytes.length - position) throw Error("STOP");
        position += n;
      }
      if (!same(before, fs.fstatSync(fd)) || !same(before, fs.lstatSync(file))) throw Error("STOP");
      return { ...row, status: "FINGERPRINT_OBSERVED", bytes: before.size,
        groupOrOtherWritable: !!(before.mode & 0o022), sha256: crypto.createHash("sha256").update(bytes).digest("hex") };
    } catch (e) { return { ...row, status: e.code === "ENOENT" ? "MISSING" : "UNAVAILABLE_OR_CHANGED" }; }
    finally { if (fd !== undefined) try { fs.closeSync(fd); } catch {} }
  });
  out.sourceInspectionIsNotExecutionApproval = true;
  return out;
}
function nativeCommand() {
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" node - <<\'GP_HUB_SOURCE_CHECK\'\n' +
    collectHubSupervisorSource.toString() + '\ntry { console.log(JSON.stringify(collectHubSupervisorSource(), null, 2)); } catch { console.log(JSON.stringify({status:"HUB_SOURCE_CHECK_STOPPED",rawErrors:"WITHHELD",servicesChanged:false})); }\nGP_HUB_SOURCE_CHECK\n';
}
module.exports = { collectHubSupervisorSource, nativeCommand };
if (require.main === module) console.log(JSON.stringify(collectHubSupervisorSource(), null, 2));
