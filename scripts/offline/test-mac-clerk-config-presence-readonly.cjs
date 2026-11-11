"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const scanner = require("./mac-clerk-config-presence-readonly.cjs");
const { build, render, MARKER } = require("./render-mac-clerk-config-presence-readonly.cjs");
const privateValue = "synthetic-never-return-this-value";
function fixture(text = `CLERK_SECRET_KEY=${privateValue}\nSESSION_SECRET=${privateValue}\n`, patch = {}) {
  const bytes = Buffer.from(text), seen = [], metrics = { reads: 0, opens: 0, closes: 0 };
  const file = { uid: 501, dev: 1, ino: 2, mode: 0o100600, nlink: 1, size: bytes.length,
    mtimeMs: 1, ctimeMs: 1, isFile: () => true, isSymbolicLink: () => false, ...patch.file };
  const root = { uid: 501, dev: 1, ino: 3, mode: 0o40755, isDirectory: () => true,
    isSymbolicLink: () => false, ...patch.root };
  const io = {
    realpathSync(p) { assert.equal(p, "/fixture/home"); return p; },
    lstatSync(p) {
      seen.push(p);
      assert.ok(["/fixture/home/GuardianPosseHub", "/fixture/home/GuardianPosseHub/.env.offline"].includes(p));
      return p.endsWith(".env.offline") ? file : root;
    },
    openSync(p, flags) {
      assert.equal(p, "/fixture/home/GuardianPosseHub/.env.offline");
      assert.equal(flags & require("node:fs").constants.O_WRONLY, 0);
      assert.ok(flags & require("node:fs").constants.O_NOFOLLOW);
      metrics.opens++; return 7;
    },
    fstatSync() { return { ...file, ...patch.opened }; },
    readSync(_fd, out, offset, length, position) {
      metrics.reads++;
      bytes.copy(out, offset, position, position + length);
      if (patch.changed && metrics.reads > 1) out[offset] ^= 1;
      return length;
    },
    closeSync() { metrics.closes++; }
  };
  return { seen, metrics, deps: { platform: "darwin", uid: 501, home: "/fixture/home", fs: io } };
}
test("five fixed settings return booleans only, never values or hashes", () => {
  const flags = scanner.presence(`CLERK_SECRET_KEY=${privateValue}\nVITE_CLERK_PUBLISHABLE_KEY=\nDATABASE_URL=private\n`);
  assert.deepEqual(Object.keys(flags), [...scanner.SETTINGS]);
  assert.deepEqual(flags.CLERK_SECRET_KEY, { defined: true, nonempty: true });
  assert.deepEqual(flags.VITE_CLERK_PUBLISHABLE_KEY, { defined: true, nonempty: false });
  assert.deepEqual(flags.CLERK_PUBLISHABLE_KEY, { defined: false, nonempty: false });
  assert.equal(JSON.stringify(flags).includes(privateValue), false);
  assert.ok(Object.values(flags).every(v => Object.values(v).every(x => typeof x === "boolean")));
});
test("literal quotes, empty values and comments are distinct from absent settings", () => {
  const flags = scanner.presence(`# CLERK_SECRET_KEY=ignored\nexport CLERK_SECRET_KEY='' # empty
CLERK_PUBLISHABLE_KEY="literal#inside" # comment
VITE_CLERK_PUBLISHABLE_KEY= # empty
CLERK_PROXY_URL=literal # comment`);
  assert.equal(flags.CLERK_SECRET_KEY.nonempty, false);
  assert.equal(flags.CLERK_PUBLISHABLE_KEY.nonempty, true);
  assert.equal(flags.VITE_CLERK_PUBLISHABLE_KEY.defined, true);
  assert.equal(flags.VITE_CLERK_PUBLISHABLE_KEY.nonempty, false);
  assert.equal(flags.CLERK_PROXY_URL.nonempty, true);
});
test("duplicate assignments never silently select an override", () => {
  assert.throws(() => scanner.presence("CLERK_SECRET_KEY=one\nexport CLERK_SECRET_KEY=two"),
    e => e.code === "CLERK_SETTING_DUPLICATED");
});
test("shell expansion, malformed quotes, escaped/nonliteral or bare declarations require review", () => {
  for (const text of ["CLERK_SECRET_KEY=$ENV", 'CLERK_SECRET_KEY="$(command)"',
    "CLERK_SECRET_KEY=`command`", 'CLERK_SECRET_KEY="unclosed', "CLERK_SECRET_KEY=two words",
    "CLERK_SECRET_KEY=literal\\escaped", "export CLERK_SECRET_KEY"]) {
    assert.throws(() => scanner.presence(text), e => e.code === "CLERK_SETTING_LITERAL_REVIEW_REQUIRED");
  }
});
test("assignment-like text inside another setting's multiline value is not a Clerk definition", () => {
  for (const quote of ["'", '"', "`"]) {
    const flags = scanner.presence(`OTHER=${quote}start\nCLERK_SECRET_KEY=embedded\nend${quote}\nCLERK_PROXY_URL=`);
    assert.equal(flags.CLERK_SECRET_KEY.defined, false);
    assert.equal(flags.CLERK_PROXY_URL.defined, true);
  }
  assert.throws(() => scanner.presence('OTHER="unclosed'), e => e.code === "CONFIGURATION_SYNTAX_REQUIRES_REVIEW");
});
test("full collector reads only approved file, verifies unchanged bytes, returns honest scope", async () => {
  const f = fixture(), result = await scanner.collect(f.deps);
  assert.equal(result.status, "CLERK_CONFIG_PRESENCE_OBSERVED");
  assert.equal(result.settings.CLERK_SECRET_KEY.nonempty, true);
  assert.equal(result.credentialFilesRead, true);
  assert.equal(result.protectedConfigBytesUnchanged, true);
  assert.equal(result.loadedRuntimeBinding, "NOT_VERIFIED");
  assert.equal(result.clerkTenantBinding, "NOT_VERIFIED");
  assert.equal(result.offlineLogin, "NOT_VERIFIED");
  for (const key of ["networkCalls", "databaseQueried", "childProcessesExecuted", "credentialsUsed",
    "configFilesWritten", "accountsCreated", "servicesRestarted", "telemetryCaptured"])
    assert.equal(result[key], false);
  assert.equal(JSON.stringify(result).includes(privateValue), false);
  assert.deepEqual(f.metrics, { reads: 2, opens: 1, closes: 1 });
});
test("unsafe file/root metadata stops before reading credentials or changing permissions", async () => {
  for (const patch of [{ file: { isSymbolicLink: () => true } }, { file: { mode: 0o100644 } },
    { file: { nlink: 2 } }, { file: { uid: 502 } }, { file: { size: 131073 } },
    { root: { isSymbolicLink: () => true } }, { root: { mode: 0o40777 } }]) {
    const f = fixture(undefined, patch);
    await assert.rejects(scanner.collect(f.deps), e => {
      assert.equal(scanner.failure(e).credentialFilesRead, false); return true;
    });
    assert.equal(f.metrics.opens, 0);
  }
});
test("descriptor substitution stops before file reading and closes the descriptor", async () => {
  const f = fixture(undefined, { opened: { ino: 99 } });
  await assert.rejects(scanner.collect(f.deps), e => {
    assert.equal(e.code, "PROTECTED_CONFIG_CHANGED_DURING_READ");
    assert.equal(scanner.failure(e).credentialFilesRead, false); return true;
  });
  assert.equal(f.metrics.closes, 1);
});
test("changed bytes stop after reading, accurately retaining the credential-read flag", async () => {
  const f = fixture(undefined, { changed: true });
  await assert.rejects(scanner.collect(f.deps), e => {
    const result = scanner.failure(e);
    assert.equal(result.reason, "PROTECTED_CONFIG_CHANGED_DURING_READ");
    assert.equal(result.credentialFilesRead, true);
    assert.equal(JSON.stringify(result).includes(privateValue), false);
    return true;
  });
  assert.equal(f.metrics.closes, 1);
});
test("syntax failure after reading does not claim no credential file was read", async () => {
  const f = fixture("CLERK_SECRET_KEY=$DYNAMIC\n");
  await assert.rejects(scanner.collect(f.deps), e => {
    assert.equal(scanner.failure(e).credentialFilesRead, true);
    assert.equal(scanner.failure(e).reason, "CLERK_SETTING_LITERAL_REVIEW_REQUIRED");
    return true;
  });
  assert.equal(f.metrics.closes, 1);
});
test("root and non-Mac hosts are refused before filesystem inspection", async () => {
  for (const patch of [{ platform: "linux" }, { uid: 0 }]) {
    const f = fixture();
    await assert.rejects(scanner.collect({ ...f.deps, ...patch }), e => e.code === "NATIVE_MAC_NONROOT_REQUIRED");
    assert.equal(f.seen.length, 0);
    assert.equal(f.metrics.reads, 0);
  }
});
test("unknown errors never serialize raw messages, file paths or secret values", () => {
  const result = scanner.failure({ code: privateValue, message: privateValue, path: privateValue });
  assert.equal(result.reason, "CUSTODY_OBSERVATION_UNAVAILABLE");
  assert.equal(JSON.stringify(result).includes(privateValue), false);
  assert.equal(result.credentialFilesRead, false);
});
test("self-contained macro compiles; sole invocation is presence collection, not account/SQL discovery", () => {
  const { spawnSync } = require("node:child_process"), { createHash } = require("node:crypto");
  const { command, sha256 } = build();
  assert.equal(createHash("sha256").update(command).digest("hex"), sha256);
  assert.match(command, /presence\.exports\.collect\(\)\.then/);
  assert.doesNotMatch(command, /(?:observer|discovery|protectedConfig)\.exports\.collect\(/);
  const body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf(MARKER));
  const syntax = spawnSync(process.execPath, ["--check", "--input-type=commonjs"], { input: body, encoding: "utf8" });
  assert.equal(syntax.status, 0, syntax.stderr);
  if (process.platform !== "darwin" || !process.getuid?.()) {
    const run = spawnSync(process.execPath, ["--input-type=commonjs"], { input: body, encoding: "utf8", timeout: 5000 });
    assert.equal(run.status, 1);
    assert.equal(JSON.parse(run.stdout).reason, "NATIVE_MAC_NONROOT_REQUIRED");
    assert.equal(JSON.parse(run.stdout).credentialFilesRead, false);
  }
});
test("HTML Copy and manual fallback provide exactly the tested command without external dependencies", async () => {
  const { createRequire } = require("node:module");
  const { JSDOM } = createRequire(process.cwd() + "/artifacts/guardian-qs/package.json")("jsdom");
  const html = render();
  assert.doesNotMatch(html, /<(?:script|link|img)[^>]+(?:src|href)=/i);
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://local.example/" });
  let copied;
  Object.defineProperty(dom.window.navigator, "clipboard", { value: {
    writeText: async x => { copied = x; }
  } });
  dom.window.document.getElementById("copy").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(copied, build().command);
  assert.match(dom.window.document.getElementById("copy-status").textContent, /Copied/);
  dom.window.navigator.clipboard.writeText = async () => { throw Error("blocked"); };
  dom.window.document.getElementById("copy").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  const box = dom.window.document.getElementById("command");
  assert.equal(box.selectionStart, 0);
  assert.equal(box.selectionEnd, build().command.length);
  dom.window.close();
});
