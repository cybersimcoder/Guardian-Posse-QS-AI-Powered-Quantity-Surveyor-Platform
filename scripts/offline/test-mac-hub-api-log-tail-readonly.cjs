"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs");
const { classifyApiLogTail, collectBoundedApiLog } = require("./mac-hub-api-log-tail-readonly.cjs");

function fixture(change = {}) {
  const secret = "DO_NOT_RETURN_PRIVATE_TEXT", prefix = (secret + "\n").repeat(2500);
  const body = change.body ?? (prefix + "Error: Cannot find module '/synthetic/.guardian-posse/api-server/dist/index.mjs'\n" +
    "  code: 'MODULE_NOT_FOUND',\nError: Cannot find package '" + secret + "'\n" +
    "password authentication failed for user \"" + secret + "\"\n");
  const bytes = Buffer.from(body), reads = [], calls = [], uid = 501;
  let statCalls = 0;
  const stat = () => ({ uid: change.owner ? 502 : uid, nlink: change.hardlink ? 2 : 1,
    mode: change.writable ? 0o666 : 0o600, size: bytes.length, dev: 1, ino: change.rotated && statCalls++ ? 2 : 1,
    mtimeMs: (change.growing && statCalls++) || (change.afterReadChanged && reads.length) ? 2 : 1,
    ctimeMs: 1, isFile: () => !change.directory });
  const io = {
    constants: fs.constants,
    realpathSync: file => {
      calls.push(["realpath", file]);
      assert.ok(["/tmp", "/private/tmp"].includes(file));
      return change.tempLayout ? "/unapproved" : "/private/tmp";
    },
    lstatSync: file => {
      calls.push(["lstat", file]);
      assert.ok(["/private/tmp", "/private/tmp/gp-api-server.err"].includes(file));
      if (file === "/private/tmp") return {
        uid: 0, mode: change.nonSticky ? 0o777 : 0o1777, isDirectory: () => true, isSymbolicLink: () => false,
      };
      return stat();
    },
    openSync: (file, flags) => {
      assert.equal(file, "/private/tmp/gp-api-server.err");
      assert.ok(flags & fs.constants.O_NOFOLLOW);
      assert.ok(flags & fs.constants.O_NONBLOCK);
      if (change.symlink) throw Error(secret);
      return 9;
    },
    fstatSync: () => stat(),
    readSync: (fd, dest, offset, length, position) => {
      reads.push({ length, position });
      assert.ok(length <= 32768);
      assert.ok(position >= bytes.length - 32768);
      if (change.truncated) return 0;
      // Deliberately exercise partial OS reads while keeping total bytes bounded.
      const n = Math.min(length, 1031);
      bytes.copy(dest, offset, position, position + n); return n;
    },
    closeSync: fd => { assert.equal(fd, 9); },
  };
  return { deps: { fs: io, uid, home: "/synthetic", platform: "darwin" }, reads, calls, bytes };
}

test("reads at most the final 32 KiB, classifies known errors and never returns raw text", () => {
  const f = fixture(), out = collectBoundedApiLog(f.deps);
  assert.equal(out.status, "BOUNDED_API_LOG_TAIL_CLASSIFIED");
  assert.equal(out.bytesRead, 32768);
  assert.equal(f.reads.reduce((sum, r) => sum + Math.min(r.length, 1031), 0), 32768);
  assert.equal(out.wholeLogRead, false);
  assert.equal(out.knownPathMatches[0].identifier, "LEGACY_API_DEPLOYMENT");
  assert.equal(out.knownPathMatches[0].missingModuleMessageMatched, true);
  assert.equal(out.knownPathMatches[1].missingModuleMessageMatched, false);
  assert.ok(out.recognizedErrors.some(e => e.category === "NODE_MODULE_NOT_FOUND"));
  assert.ok(out.recognizedErrors.some(e => e.category === "DATABASE_AUTHENTICATION_FAILURE"));
  assert.equal(out.interpretation, "HISTORICAL_LOG_TEXT_NOT_CURRENT_RUNTIME_PROOF");
  assert.doesNotMatch(JSON.stringify(out), /DO_NOT_RETURN|\/synthetic|password authentication/);
});

test("rejects changed, rotated, linked, unsafe and unsupported files without returning classifications", () => {
  for (const change of [{ owner: true }, { hardlink: true }, { writable: true }, { directory: true },
    { symlink: true }, { growing: true }, { afterReadChanged: true }, { rotated: true },
    { truncated: true }, { tempLayout: true }, { nonSticky: true }]) {
    const f = fixture(change), out = collectBoundedApiLog(f.deps);
    assert.equal(out.status, "BOUNDED_API_LOG_CHECK_STOPPED", JSON.stringify(change));
    assert.equal(out.classificationsWithheld, true);
    assert.equal(out.recognizedErrors, undefined);
    assert.ok(out.bytesRead <= 32768);
    if (change.owner || change.hardlink || change.writable || change.directory || change.symlink || change.tempLayout || change.nonSticky)
      assert.equal(f.reads.length, 0);
    assert.doesNotMatch(JSON.stringify(out), /DO_NOT_RETURN/);
  }
});

test("discards partial lines and matches only fixed pre-approved path identities", () => {
  const fragment = Buffer.from("MODULE_NOT_FOUND\nError: EADDRINUSE\nError: Cannot find module '/other/private/key'\nENOENT");
  const out = classifyApiLogTail(fragment, "/synthetic", true);
  assert.deepEqual(out.recognizedErrors, [{ category: "NODE_MODULE_NOT_FOUND", matchingLines: 1 },
    { category: "ADDRESS_ALREADY_IN_USE", matchingLines: 1 }]);
  assert.equal(out.trailingPartialLineDiscarded, true);
  assert.ok(out.knownPathMatches.every(p => !p.mentioned));
  assert.doesNotMatch(JSON.stringify(out), /\/other|private\/key/);
});

test("missing-module match belongs to its own known path, not another error in the tail", () => {
  const text = "Mention /synthetic/.guardian-posse/api-server/dist/index.mjs\n" +
    "Error: Cannot find module '/unrelated/private/module'\n";
  const out = classifyApiLogTail(Buffer.from(text), "/synthetic", false);
  assert.equal(out.knownPathMatches[0].mentioned, true);
  assert.equal(out.knownPathMatches[0].missingModuleMessageMatched, false);
});

test("unsupported hosts stop before any file operation", () => {
  const io = new Proxy({}, { get() { throw Error("Must not access files"); } });
  assert.equal(collectBoundedApiLog({ platform: "linux", uid: 501, fs: io, home: "/synthetic" }).status,
    "BOUNDED_API_LOG_CHECK_STOPPED");
});

test("empty and short logs are handled without reading beyond their snapshot", () => {
  for (const body of ["", "Error: EACCES\n"]) {
    const f = fixture({ body }), out = collectBoundedApiLog(f.deps);
    assert.equal(out.status, "BOUNDED_API_LOG_TAIL_CLASSIFIED");
    assert.equal(out.bytesRead, Buffer.byteLength(body));
    assert.equal(out.wholeLogRead, true);
    assert.equal(out.trailingPartialLineDiscarded, false);
    assert.equal(out.completeLinesInspected, body ? 1 : 0);
  }
});

test("the exact download launcher verifies and runs only the bounded classifier", () => {
  const vm = require("node:vm"), crypto = require("node:crypto");
  const original = fs.readFileSync(require.resolve("./mac-hub-api-log-tail-readonly.cjs"));
  const launcher = fs.readFileSync(require.resolve("./mac-hub-api-log-tail-launcher.sh"), "utf8");
  assert.ok(launcher.includes(crypto.createHash("sha256").update(original).digest("hex")));
  const source = launcher.slice(launcher.indexOf("\n") + 1, launcher.lastIndexOf("GP_API_LOG_FILE"));
  for (const corrupt of [false, true]) {
    const f = fixture(), bytes = Buffer.from(original); if (corrupt) bytes[0] ^= 1;
    const download = "/synthetic/Downloads/mac-hub-api-log-tail-readonly.cjs";
    const st = { isFile: () => true, uid: 501, mode: 0o600, nlink: 1,
      size: bytes.length, dev: 10, ino: 11, mtimeMs: 1, ctimeMs: 1 };
    const io = { ...f.deps.fs,
      openSync: (file, flags) => file === download ? 8 : f.deps.fs.openSync(file, flags),
      fstatSync: fd => fd === 8 ? st : f.deps.fs.fstatSync(fd),
      lstatSync: file => file === download ? st : f.deps.fs.lstatSync(file),
      readSync: (fd, b, offset, length, position) => {
        if (fd !== 8) return f.deps.fs.readSync(fd, b, offset, length, position);
        bytes.copy(b, offset, position, position + length); return length;
      }, closeSync: fd => { if (fd !== 8) f.deps.fs.closeSync(fd); },
    };
    const logs = [];
    vm.runInNewContext(source, { require: n => n === "node:fs" ? io : n === "node:os" ? { homedir: () => "/synthetic" } : require(n),
      Buffer, process: { platform: "darwin", getuid: () => 501 }, console: { log: value => logs.push(value) } }, { timeout: 3000 });
    assert.equal(logs.length, 1);
    const out = JSON.parse(logs[0]);
    assert.equal(out.status, corrupt ? "BASELINE_CHECK_STOPPED" : "BOUNDED_API_LOG_TAIL_CLASSIFIED");
    assert.doesNotMatch(logs[0], /DO_NOT_RETURN|\/synthetic/);
    if (corrupt) assert.equal(f.reads.length, 0);
    else {
      assert.equal(out.bytesRead, 32768);
      assert.equal(out.knownPathMatches[0].missingModuleMessageMatched, true);
    }
  }
});
