"use strict";

function reviewHubStartup(deps = {}) {
  const fs = deps.fs || require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
  const execute = deps.execute || require("node:child_process").spawnSync;
  const home = deps.home || require("node:os").homedir(), uid = deps.uid ?? process.getuid?.();
  const root = path.join(home, "GuardianPosseHub");
  const out = { status: "READ_ONLY_STARTUP_PATH_REVIEW", filesWritten: false, servicesChanged: false,
    envFilesRead: false, logsRead: false, databaseConnected: false, applicationCodeExecuted: false,
    staticSourceIsNotExecutedBranchEvidence: true, startupCause: "NOT_ESTABLISHED" };
  const stop = code => { throw Object.assign(new Error("STOP"), { safeCode: code }); };
  const check = (ok, code) => { if (!ok) stop(code); };
  const same = (a, b) => ["dev","ino","uid","mode","nlink","size","mtimeMs","ctimeMs"].every(k => a[k] === b[k]);
  const run = (tool, args) => {
    const r = execute(tool, args, { env: { HOME: home, PATH: "/usr/bin:/bin", LANG: "C", LC_ALL: "C",
      GIT_OPTIONAL_LOCKS: "0", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_NO_REPLACE_OBJECTS: "1", GIT_TERMINAL_PROMPT: "0", GIT_NO_LAZY_FETCH: "1" },
      timeout: 4000, maxBuffer: 262144, encoding: "utf8", stdio: ["ignore","pipe","pipe"] });
    check(!r.error && !r.signal && r.status === 0 && typeof r.stdout === "string", "METADATA_COMMAND_UNAVAILABLE");
    return r.stdout;
  };
  const read = relative => {
    let parent = root;
    for (const part of relative.split("/").slice(0, -1)) {
      parent = path.join(parent, part);
      const s = fs.lstatSync(parent);
      check(s.isDirectory() && !s.isSymbolicLink() && s.uid === uid, "SOURCE_PARENT_REQUIRES_REVIEW");
    }
    const target = path.join(root, relative); let fd;
    try {
      fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      const before = fs.fstatSync(fd);
      check(before.isFile() && before.uid === uid && before.nlink === 1 &&
        before.size > 0 && before.size <= 131072, "SOURCE_FILE_REQUIRES_REVIEW");
      const bytes = Buffer.alloc(before.size); let offset = 0;
      while (offset < bytes.length) {
        const n = fs.readSync(fd, bytes, offset, bytes.length - offset, offset);
        check(Number.isInteger(n) && n > 0, "SOURCE_CHANGED_DURING_READ"); offset += n;
      }
      check(same(before, fs.fstatSync(fd)) && same(before, fs.lstatSync(target)), "SOURCE_CHANGED_DURING_READ");
      return bytes;
    } finally { if (fd !== undefined) fs.closeSync(fd); }
  };
  const rules = [
    ["API_PNPM_DEV", /pnpm\s+--filter\s+['"]?@workspace\/api-server['"]?\s+run\s+dev/],
    ["API_COMPILED_ENTRY_REFERENCE", /(?:artifacts\/api-server\/dist\/index\.mjs|\.\/dist\/index\.mjs)/],
    ["API_SOURCE_ENTRY_REFERENCE", /(?:artifacts\/api-server\/src\/index\.ts|\.\/src\/index\.ts)/],
    ["RUNTIME_ENTRY_OVERRIDE_REFERENCE", /SOVEREIGN_RUNTIME_ENTRYPOINT/],
    ["SCHEMA_OR_BOOTSTRAP_REFERENCE", /drizzle|db:push|ensureSchema|bootstrap|init-schema|schema-init/i],
    ["NUCLEUS_BUILD_OR_IMPORT_REFERENCE", /nucleus-sdk|lib\/nucleus/],
    ["OLLAMA_REFERENCE", /ollama/i], ["ENV_SOURCE_REFERENCE", /\bsource\b.*(?:ENV_FILE|\.env)/],
    ["LEGACY_API_LAYOUT_REFERENCE", /\.guardian-posse\/api-server/],
    ["SUPERVISION_OR_READINESS_REFERENCE", /keep-running-not-ready|start_logged|API_PID|NOT_READY/]
  ];
  const classify = lines => Object.fromEntries(rules.map(([label, re]) =>
    [label, lines.filter(s => re.test(s)).length]));
  try {
    check((deps.platform || process.platform) === "darwin" && Number.isInteger(uid) && uid > 0 &&
      path.isAbsolute(home) && home !== "/" && !/[\x00-\x1f\x7f]/.test(home), "NATIVE_MAC_USER_REQUIRED");
    const rs = fs.lstatSync(root);
    check(rs.isDirectory() && !rs.isSymbolicLink() && rs.uid === uid && !(rs.mode & 0o022), "HUB_ROOT_REQUIRES_REVIEW");
    const loaded = run("/bin/launchctl", ["print", "gui/" + uid + "/com.guardianposse.hub"]);
    const args = /^\targuments = \{\r?\n([\s\S]*?)^\t\}/m.exec(loaded)?.[1].split(/\r?\n/).map(s => s.trim()) || [];
    out.loadedHub = { workingDirectoryMatches: /^\tworking directory = (.*)$/m.exec(loaded)?.[1] === root,
      directStartScriptArgument: args.includes(path.join(root, "scripts/offline/start.sh")),
      inlineShellCommandPresent: args.includes("-c"), otherArgumentsAndEnvironment: "WITHHELD" };
    check(out.loadedHub.workingDirectoryMatches && out.loadedHub.directStartScriptArgument &&
      !out.loadedHub.inlineShellCommandPresent, "LOADED_LAUNCHER_SELECTION_REQUIRES_REVIEW");
    const bytes = read("scripts/offline/start.sh"), lines = bytes.toString("utf8").split(/\r?\n/);
    out.installedStart = { bytes: bytes.length, matchesPreviouslyObservedBytes:
      crypto.createHash("sha256").update(bytes).digest("hex") === "5ec9cd0c0d43b4bd18c725c3ff6e41860f44cd2421abb91ed42c59436d30019b",
      references: classify(lines.filter(s => !/^\s*#/.test(s))) };
    try {
      const git = args => run("/usr/bin/git", ["--no-pager","-c","core.fsmonitor=false",
        "-c","core.hooksPath=/dev/null","-C",root,...args]);
      check(git(["rev-parse","--show-toplevel"]).trim() === root, "GIT_ROOT_MISMATCH");
      const head = git(["rev-parse","HEAD"]).trim();
      check(/^[a-f0-9]{40}$/.test(head), "GIT_HEAD_UNAVAILABLE");
      const reference = git(["show",head + ":scripts/offline/start.sh"]);
      const old = reference.split(/\r?\n/), oldSet = new Set(old), newSet = new Set(lines);
      const added = lines.filter(s => s.trim() && !oldSet.has(s)), removed = old.filter(s => s.trim() && !newSet.has(s));
      out.localChanges = { reference: "INSTALLED_CHECKOUT_HEAD_NOT_LATEST_RELEASE", head,
        exactStartBytesMatchHead: bytes.equals(Buffer.from(reference)), addedDistinctContentLines: new Set(added).size,
        removedDistinctContentLines: new Set(removed).size, addedReferences: classify(added), removedReferences: classify(removed),
        diffTextReturned: false, comparisonIsNotFullShellReview: true };
    } catch { out.localChanges = { status: "REFERENCE_COMPARISON_UNAVAILABLE_NO_SOURCE_CHANGED" }; }
    const pkg = JSON.parse(read("artifacts/api-server/package.json").toString("utf8"));
    out.apiPackage = { expectedWorkspaceName: pkg.name === "@workspace/api-server",
      devMatchesKnownSourceCommand: pkg.scripts?.dev === "NODE_ENV=development tsx ./src/index.ts",
      startMatchesKnownCompiledCommand: pkg.scripts?.start === "node ./dist/index.mjs",
      otherScriptValues: "WITHHELD" };
    out.paths = ["artifacts/api-server/src/index.ts","artifacts/api-server/dist/index.mjs",
      "artifacts/api-server/node_modules/.bin/tsx","lib/nucleus-sdk/dist/index.js"].map(relative => {
      try { const s = fs.lstatSync(path.join(root, relative)); return { relative, status: "PRESENT",
        regularFile: s.isFile(), symlink: s.isSymbolicLink(), ownerMatches: s.uid === uid,
        groupOrOtherWritable: !!(s.mode & 0o022) }; }
      catch (e) { return { relative, status: e.code === "ENOENT" ? "MISSING" : "UNAVAILABLE" }; }
    });
    check(bytes.equals(read("scripts/offline/start.sh")) && same(rs, fs.lstatSync(root)), "SOURCE_CHANGED_DURING_REVIEW");
    return out;
  } catch (e) { return { ...out, status: "STARTUP_REVIEW_STOPPED",
    reason: e?.safeCode || (["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR"].includes(e?.code) ? e.code : "CHECK_UNAVAILABLE") }; }
}
function nativeCommand() {
  return '/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/bin:/usr/bin:/bin" /opt/homebrew/bin/node --input-type=commonjs <<\'GP_STARTUP_PATH_REVIEW\'\n' +
    reviewHubStartup.toString() + '\nconsole.log(JSON.stringify(reviewHubStartup(), null, 2));\nGP_STARTUP_PATH_REVIEW\n';
}
module.exports = { reviewHubStartup, nativeCommand };
if (require.main === module) console.log(JSON.stringify(reviewHubStartup(), null, 2));
