const { test } = require("node:test");
const assert = require("node:assert/strict");
const { discover } = require("./mac-hub-pg16-tool-discovery.cjs");
function mockIo(overrides = {}) {
  return { existsSync: file => file.startsWith("/opt/homebrew/"),
    realpathSync: file => file.replace("/opt/postgresql@16/", "/Cellar/postgresql@16/16.14/"),
    lstatSync: () => ({ uid: 501, mode: 0o755, isFile: () => true, isSymbolicLink: () => false }),
    ...overrides };
}
test("only existing version-16 tools are probed; no DB connection, ambient secrets or raw suffixes", () => {
  const calls = [];
  const out = discover(mockIo(), (file, args, options) => {
    calls.push({ file, args, options });
    return { status: 0, stdout: `${file.endsWith("pg_dump") ? "pg_dump" : "pg_restore"} (PostgreSQL) 16.14 (synthetic-secret)\n` };
  }, 501, "/synthetic/home");
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map(c => c.args), [["--version"], ["--version"]]);
  assert.equal(calls[0].options.env.PGPASSWORD, undefined);
  assert.equal(calls[0].options.timeout, 5000);
  assert.equal(out.tools[0].version, "16.14");
  assert.equal(JSON.stringify(out).includes("synthetic-secret"), false);
  assert.equal(out.databaseConnections, "NOT_RUN");
});
test("missing, untrusted and writable clients are never executed", () => {
  for (const io of [
    mockIo({ existsSync: () => false }),
    mockIo({ realpathSync: () => "/unreviewed/client" }),
    mockIo({ lstatSync: () => ({ uid: 999, mode: 0o755, isFile: () => true, isSymbolicLink: () => false }) }),
    mockIo({ lstatSync: () => ({ uid: 501, mode: 0o777, isFile: () => true, isSymbolicLink: () => false }) })
  ]) {
    let calls = 0;
    const out = discover(io, () => { calls++; }, 501, "/synthetic/home");
    assert.equal(calls, 0);
    assert.equal(out.tools.some(t => t.state === "VERSION_OBSERVED"), false);
  }
});
test("failed versions and raw errors are suppressed; no newer-major fallback", () => {
  for (const result of [{ status: 1, stderr: "synthetic-secret" },
    { status: 0, stdout: "pg_dump (PostgreSQL) 17.6" }]) {
    const out = discover(mockIo(), () => result, 501, "/synthetic/home");
    assert.equal(out.tools[0].state, "VERSION_UNAVAILABLE");
    assert.equal(JSON.stringify(out).includes("synthetic-secret"), false);
  }
  const out = discover(mockIo({ realpathSync: () => { throw Error("synthetic-secret"); } }),
    () => { throw Error("Unexpected execution"); }, 501, "/synthetic/home");
  assert.equal(out.tools[0].state, "METADATA_UNAVAILABLE");
  assert.equal(JSON.stringify(out).includes("synthetic-secret"), false);
});