"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict"), vm = require("node:vm");
const { run, summarize, SQL, CLIENT } = require("./mac-hub-recovery-catalog.cjs");
const { build } = require("./build-mac-hub-recovery-preflight-command.cjs");
function fixture(changes = {}) {
  const calls = [];
  let reads = 0;
  const meta = { version: "160014", database: "hub", user: "tester", address: "::1",
    readOnly: "on", port: 5432, extensions: ["plpgsql", "vector", "synthetic-secret"],
    customRoutineCount: 3, customRoutineLanguages: [{ language: "plpgsql", count: 2 },
      { language: "synthetic-secret", count: 1 }], ...changes.meta };
  const io = { realpathSync: p => p, lstatSync: p => ({
    uid: 501, mode: p.endsWith(".env.offline") ? 0o600 : 0o755, size: 100,
    isDirectory: () => !p.includes("/bin/") && !p.endsWith(".env.offline"),
    isFile: () => p.includes("/bin/") || p.endsWith(".env.offline"), isSymbolicLink: () => false }),
    readFileSync: () => Buffer.from(`DATABASE_URL=postgresql://tester:synthetic-secret@localhost:5432/${++reads > 1 && changes.changedConfig ? "other" : "hub"}\n`),
    ...changes.fs };
  const execute = (file, args, options) => {
    calls.push({ file, args, options });
    if (changes.fail) return { status: 1, stderr: "synthetic-secret" };
    return { status: 0, stdout: args[0] === "--version"
      ? "psql (PostgreSQL) 16.14\n" : JSON.stringify(meta) };
  };
  return { io, execute, calls, deps: { fs: io, execute, uid: 501, platform: "darwin",
    home: "/native/home", macUser: "native-user", lookup: async () => ({ address: "::1" }) } };
}
test("only public extension/language labels and aggregate counts are emitted; no allowlist approval", async () => {
  const f = fixture(), out = await run(f.deps);
  assert.deepEqual(out.publicExtensionIdentifiers, ["plpgsql", "vector"]);
  assert.equal(out.otherExtensionCountRequiringPrivateReview, 1);
  assert.deepEqual(out.publicRoutineLanguageCounts, [{ language: "plpgsql", count: 2 }]);
  assert.equal(out.otherLanguageRoutineCountRequiringPrivateReview, 1);
  assert.equal(out.restoreApproval, "NOT_GRANTED_BY_INVENTORY");
  assert.equal(JSON.stringify(out).includes("synthetic-secret"), false);
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[1].file, CLIENT);
  assert.equal(f.calls[1].options.input, SQL);
  assert.equal(f.calls[1].options.env.ADMIN_KEY, undefined);
  assert.equal(f.calls[1].args.includes("synthetic-secret"), false);
});
test("only catalogs are queried; no function names, definitions, arguments, owners or writes", () => {
  assert.match(SQL, /^BEGIN READ ONLY;/); assert.match(SQL, /ROLLBACK;$/);
  assert.doesNotMatch(SQL, /\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|COPY)\b/i);
  assert.doesNotMatch(SQL, /\b(?:proname|prosrc|probin|proargnames|proargdefaults|proowner|pg_get_functiondef)\b/i);
});
test("malformed counts, duplicate labels and inconsistent totals fail closed without raw identifiers", () => {
  for (const v of [
    { extensions: ["synthetic-secret"], customRoutineCount: 2, customRoutineLanguages: [] },
    { extensions: ["plpgsql", "plpgsql"], customRoutineCount: 0, customRoutineLanguages: [] },
    { extensions: ["plpgsql"], customRoutineCount: 2, customRoutineLanguages: [{ language: "sql", count: 1 }, { language: "sql", count: 1 }] },
    { extensions: ["plpgsql"], customRoutineCount: 1, customRoutineLanguages: [{ language: "sql", count: "1" }] }
  ]) assert.throws(() => summarize(v), e => e.code === "CATALOG_METADATA_UNRECOGNIZED" &&
    !e.message.includes("synthetic-secret"));
});
test("changed config, endpoint or read-only state and failed clients never produce success", async () => {
  await assert.rejects(run(fixture({ changedConfig: true }).deps));
  await assert.rejects(run(fixture({ fail: true }).deps), e => !e.message.includes("synthetic-secret"));
  for (const meta of [{ database: "other" }, { address: "::2" }, { readOnly: "off" }, { version: "160013" }])
    await assert.rejects(run(fixture({ meta }).deps));
});
test("checksum-packed catalog command invokes only version and readonly catalog queries", async () => {
  const f = fixture(), messages = [], processMock = { argv: ["node"], platform: "darwin", getuid: () => 501 };
  const fakeRequire = name => {
    if (name === "node:fs") return f.io;
    if (name === "node:os") return { homedir: () => "/native/home", userInfo: () => ({ username: "native-user" }) };
    if (name === "node:dns/promises") return { lookup: f.deps.lookup };
    if (name === "node:child_process") return { spawnSync: f.execute };
    return require(name);
  };
  vm.runInNewContext(build({ catalog: true }).script, { require: fakeRequire, process: processMock, URL, Buffer,
    console: { log: s => messages.push(s), error: s => messages.push(s) } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(messages.length, 1);
  assert.equal(JSON.parse(messages[0]).status, "RESTORE_CATALOG_METADATA_OBSERVED");
  assert.equal(messages[0].includes("synthetic-secret"), false);
  assert.equal(f.calls.length, 2);
});