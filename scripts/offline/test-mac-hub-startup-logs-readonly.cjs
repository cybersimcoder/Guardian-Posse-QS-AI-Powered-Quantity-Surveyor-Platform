"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm");
const { classifyHubStartupTail, collectBoundedHubStartupLogs } = require("./mac-hub-startup-logs-readonly.cjs");
function fixture(change = {}) {
  const prefix = ("PRIVATE_SENTINEL\n").repeat(3000);
  const contents = {
    "/private/tmp/guardianposse-hub.log": Buffer.from(change.empty ? "" : prefix +
      "NOT_READY receipt retained; keeping services running for diagnosis (supervised mode)\n"),
    "/private/tmp/guardianposse-hub-err.log": Buffer.from(change.empty ? "" : prefix +
      "Error [ERR_UNKNOWN_BUILTIN_MODULE]: No such built-in module: node:sqlite\n" +
      "ERROR: installation is NOT_READY; see /synthetic/PRIVATE_SENTINEL\n"),
  };
  const reads = [], opens = [], calls = [];
  const stat = file => ({ isFile: () => !change.directory, uid: change.owner ? 502 : 501,
    nlink: change.hardlink ? 2 : 1, mode: change.writable ? 0o666 : 0o600,
    size: contents[file].length, dev: 1, ino: change.changed && reads.some(r => r.file === file) ? 2 : 1,
    mtimeMs: 1, ctimeMs: 1 });
  const io = {
    constants: fs.constants,
    realpathSync: file => { assert.ok(["/tmp", "/private/tmp"].includes(file)); return "/private/tmp"; },
    lstatSync(file) {
      if (file === "/private/tmp") return {
        isDirectory: () => true, isSymbolicLink: () => false, uid: 0, mode: change.nonSticky ? 0o777 : 0o1777,
      };
      assert.ok(Object.hasOwn(contents, file)); return stat(file);
    },
    openSync(file, flags) {
      assert.ok(Object.hasOwn(contents, file)); opens.push(file);
      assert.ok(flags & fs.constants.O_NOFOLLOW); assert.ok(flags & fs.constants.O_NONBLOCK);
      if (change.openCode || change.symlink || (change.stdoutMissing && file.endsWith("/guardianposse-hub.log")))
        throw Object.assign(Error("PRIVATE_SENTINEL"), { code: change.openCode || (change.symlink ? "ELOOP" : "ENOENT") });
      return file;
    },
    fstatSync: file => stat(file),
    readSync(file, dest, offset, length, position) {
      const b = contents[file]; assert.ok(position >= Math.max(0, b.length - 32768));
      assert.ok(length <= 32768); const n = change.truncated ? 0 : Math.min(length, 997);
      reads.push({ file, n }); b.copy(dest, offset, position, position + n); return n;
    }, closeSync() {},
  };
  const execute = (file, args, options) => {
    calls.push([file, args]);
    assert.equal(file, "/bin/launchctl"); assert.deepEqual(Array.from(args), ["print", "gui/501/com.guardianposse.hub"]);
    assert.equal(options.shell, undefined); assert.equal(options.timeout, 3000);
    return { status: change.failed ? 1 : 0, stdout: "gui/service = {\n\tstdout path = /tmp/guardianposse-hub.log\n" +
      (change.ambiguous ? "\tstdout path = /tmp/guardianposse-hub.log\n" : "") +
      "\tstderr path = " + (change.unsafePath ? "/synthetic/.env.offline" : "/tmp/guardianposse-hub-err.log") +
      "\n\tenvironment = {\n\t\tstderr path = /synthetic/PRIVATE_SENTINEL\n\t\tTOKEN = PRIVATE_SENTINEL\n\t}\n}\n" };
  };
  return { deps: { fs: io, execute, uid: 501, home: "/synthetic", platform: "darwin" }, reads, opens, calls };
}
test("reads only two configured tails within the per-file and total bounds, returning fixed categories", () => {
  const f = fixture(), out = collectBoundedHubStartupLogs(f.deps);
  assert.equal(out.status, "BOUNDED_HUB_LOGS_CLASSIFIED");
  assert.equal(out.totalBytesRead, 65536);
  for (const row of out.logs) {
    assert.equal(row.bytesRead, 32768);
    assert.equal(f.reads.filter(r => r.file.endsWith(row.role === "STDOUT" ? "/guardianposse-hub.log" : "/guardianposse-hub-err.log"))
      .reduce((n, r) => n + r.n, 0), 32768);
    assert.equal(row.interpretation, "HISTORICAL_LOG_TEXT_NOT_CURRENT_RUNTIME_PROOF");
  }
  assert.ok(out.logs[1].recognizedErrors.some(r => r.category === "NODE_SQLITE_BUILTIN_UNAVAILABLE"));
  assert.ok(out.logs[0].recognizedErrors.some(r => r.category === "SUPERVISED_NOT_READY_MODE"));
  assert.doesNotMatch(JSON.stringify(out), /PRIVATE_SENTINEL|\/synthetic|node:sqlite|TOKEN/);
});
test("a missing log or disallowed configured path cannot hide the other log or trigger a fallback read", () => {
  for (const change of [{ stdoutMissing: true }, { unsafePath: true }, { ambiguous: true }]) {
    const f = fixture(change), out = collectBoundedHubStartupLogs(f.deps);
    assert.equal(out.status, "PARTIAL_HUB_LOG_CLASSIFICATION");
    assert.equal(out.totalBytesRead, 32768);
    assert.equal(out.logs.filter(r => r.status === "LOG_TAIL_CLASSIFIED").length, 1);
    assert.ok(f.opens.every(p => p.startsWith("/private/tmp/guardianposse-hub")));
    assert.doesNotMatch(JSON.stringify(out), /PRIVATE_SENTINEL|\/synthetic|\.env/);
  }
});
test("unsafe, changed and truncated logs withhold classifications instead of reporting a clean result", () => {
  for (const change of [{ owner: true }, { hardlink: true }, { writable: true }, { directory: true },
    { symlink: true }, { changed: true }, { truncated: true }]) {
    const f = fixture(change), out = collectBoundedHubStartupLogs(f.deps);
    assert.equal(out.status, "HUB_LOG_CHECK_STOPPED", JSON.stringify(change));
    assert.ok(out.logs.every(r => r.classificationsWithheld && !r.recognizedErrors));
    assert.ok(out.totalBytesRead <= 65536);
    if (!change.changed && !change.truncated) assert.equal(f.reads.length, 0);
  }
});
test("empty tails and partial lines never imply health or return partial messages", () => {
  const out = collectBoundedHubStartupLogs(fixture({ empty: true }).deps);
  assert.equal(out.totalBytesRead, 0);
  assert.ok(out.logs.every(r => r.classification === "NO_RECOGNIZED_SIGNATURES" && r.absenceOfMatchesDoesNotEstablishHealth));
  const partial = classifyHubStartupTail(Buffer.from("EACCES\nERROR: DATABASE_URL is not set in PRIVATE_SENTINEL\nENOENT"), true);
  assert.deepEqual(partial.recognizedErrors.map(r => r.category), ["DATABASE_URL_UNSET"]);
  assert.equal(partial.trailingPartialLineDiscarded, true);
  assert.doesNotMatch(JSON.stringify(partial), /PRIVATE_SENTINEL/);
});
test("open failures retain only allowlisted OS codes, never raw errors or arbitrary codes", () => {
  for (const code of ["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR","EMFILE","ENFILE","PRIVATE_SENTINEL","constructor"]) {
    const f = fixture({ openCode: code }), out = collectBoundedHubStartupLogs(f.deps);
    assert.equal(out.totalBytesRead, 0);
    for (const row of out.logs) {
      assert.equal(row.stage, "LOG_OPEN");
      assert.equal(row.reason, ["PRIVATE_SENTINEL","constructor"].includes(code) ? "CHECK_UNAVAILABLE" : code);
    }
    assert.doesNotMatch(JSON.stringify(out), /PRIVATE_SENTINEL|constructor/);
  }
});
test("unsupported hosts, failed service queries and unsafe temp directories stop before log reads", () => {
  for (const change of [{ failed: true }, { nonSticky: true }]) {
    const f = fixture(change); assert.equal(collectBoundedHubStartupLogs(f.deps).status, "HUB_LOG_CHECK_STOPPED");
    assert.equal(f.reads.length, 0);
  }
  const f = fixture();
  assert.equal(collectBoundedHubStartupLogs({ ...f.deps, platform: "linux" }).status, "HUB_LOG_CHECK_STOPPED");
  assert.equal(f.calls.length, 0); assert.equal(f.reads.length, 0);
});
test("specific startup failure signatures remain distinct without extracting sensitive values", () => {
  const text = "ERROR: Nucleus SDK build output is missing; API cannot start.\n" +
    "ERROR: Cannot reach the database at PRIVATE_SENTINEL.\n" +
    "ERROR: Ollama was found on PATH but did not respond within 15 seconds.\n" +
    "Error: Cannot find module '/synthetic/PRIVATE_SENTINEL/lib/nucleus-sdk/dist/index.js'\n" +
    "ERROR: installation receipt verification failed: PRIVATE_SENTINEL\n";
  const out = classifyHubStartupTail(Buffer.from(text), false);
  for (const category of ["NUCLEUS_SDK_BUILD_OUTPUT_MISSING", "DATABASE_UNREACHABLE", "OLLAMA_UNRESPONSIVE",
    "NUCLEUS_SDK_MODULE_NOT_FOUND", "INSTALLATION_RECEIPT_VERIFICATION_FAILED"])
    assert.ok(out.recognizedErrors.some(r => r.category === category), category);
  assert.doesNotMatch(JSON.stringify(out), /PRIVATE_SENTINEL|\/synthetic/);
});
test("the exact verified-file launcher refuses modified downloads before accessing logs", () => {
  const crypto = require("node:crypto"), original = fs.readFileSync(require.resolve("./mac-hub-startup-logs-readonly.cjs"));
  const launcher = fs.readFileSync(require.resolve("./mac-hub-startup-logs-launcher.sh"), "utf8");
  assert.ok(launcher.includes(crypto.createHash("sha256").update(original).digest("hex")));
  const script = launcher.slice(launcher.indexOf("\n") + 1, launcher.lastIndexOf("GP_HUB_LOG_FILE"));
  for (const corrupt of [false, true]) {
    const f = fixture(), bytes = Buffer.from(original); if (corrupt) bytes[0] ^= 1;
    const download = "/synthetic/Downloads/mac-hub-startup-logs-readonly.cjs";
    const st = { isFile: () => true, uid: 501, mode: 0o600, nlink: 1, size: bytes.length,
      dev: 2, ino: 3, mtimeMs: 1, ctimeMs: 1 };
    const io = { ...f.deps.fs,
      openSync: (p, flags) => p === download ? 8 : f.deps.fs.openSync(p, flags),
      fstatSync: fd => fd === 8 ? st : f.deps.fs.fstatSync(fd),
      lstatSync: p => p === download ? st : f.deps.fs.lstatSync(p),
      readSync: (fd, b, offset, length, position) => {
        if (fd !== 8) return f.deps.fs.readSync(fd, b, offset, length, position);
        bytes.copy(b, offset, position, position + length); return length;
      }, closeSync: fd => { if (fd !== 8) f.deps.fs.closeSync(fd); },
    };
    const logs = [];
    vm.runInNewContext(script, { Buffer, process: { platform: "darwin", getuid: () => 501 },
      require: n => n === "node:fs" ? io : n === "node:os" ? { homedir: () => "/synthetic" } :
        n === "node:child_process" ? { spawnSync: f.deps.execute } : require(n),
      console: { log: s => logs.push(s) } }, { timeout: 3000 });
    assert.equal(logs.length, 1);
    assert.equal(JSON.parse(logs[0]).status, corrupt ? "BASELINE_CHECK_STOPPED" : "BOUNDED_HUB_LOGS_CLASSIFIED");
    assert.doesNotMatch(logs[0], /PRIVATE_SENTINEL|\/synthetic/);
    if (corrupt) { assert.equal(f.calls.length, 0); assert.equal(f.reads.length, 0); }
    else assert.equal(JSON.parse(logs[0]).totalBytesRead, 65536);
  }
});
