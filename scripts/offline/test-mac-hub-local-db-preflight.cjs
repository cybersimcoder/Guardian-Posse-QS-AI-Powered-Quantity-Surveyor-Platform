"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { SQL, targetFrom, connectionEnv, verifyResult, execRead, toolVersion, reportFailure } =
  require("./mac-hub-local-db-preflight.cjs");
const url = "postgresql://tester:synthetic-secret@localhost:5432/guardian_hub";
test("literal quoted configuration; credentials retained locally only", () => {
  const t = targetFrom(`OTHER_KEY=not-used\nDATABASE_URL="${url}"\n`, "mac-user");
  assert.equal(t.user, "tester"); assert.equal(t.password, "synthetic-secret");
  assert.equal(t.database, "guardian_hub"); assert.equal(t.userSource, "CONFIGURED_URL");
});
test("default identity comes from Mac user, not inherited PG environment", () => {
  assert.equal(targetFrom("DATABASE_URL=postgresql://127.0.0.1:5432/hub", "native-user").user, "native-user");
});
test("no ambiguity, remote host, shell evaluation, service or socket fallback", () => {
  for (const text of [
    "", `DATABASE_URL=${url}\nDATABASE_URL=${url}`,
    "DATABASE_URL=postgresql://remote.example:5432/hub",
    "DATABASE_URL=postgresql://localhost/hub",
    "DATABASE_URL=postgresql://localhost:5432/hub?host=/tmp",
    "DATABASE_URL=postgresql://localhost:5432/hub?service=other",
    "DATABASE_URL=postgresql://localhost:5432/hub?sslmode=require&sslmode=disable",
    "DATABASE_URL=postgresql://localhost:5432/hub?sslmode=unknown",
    "DATABASE_URL=postgresql://localhost:5432/hub#ignored",
    "DATABASE_URL=$(run-command)",
    "DATABASE_URL=sqlite:///local-file",
    `PGUSER=other\nDATABASE_URL=${url}`,
    "DATABASE_URL=postgresql://localhost:5432/path/to/db"
  ]) assert.throws(() => targetFrom(text, "mac-user"));
});
test("IPv6 and encoded credentials are parsed without exposing values", () => {
  const t = targetFrom("DATABASE_URL=postgresql://tester:p%24ss@[::1]:5432/hub?sslmode=disable", "mac-user");
  assert.equal(t.host, "::1"); assert.equal(t.password, "p$ss"); assert.equal(t.sslmode, "disable");
});
test("fixed metadata SQL only; transaction read-only and rollback", () => {
  assert.match(SQL, /^BEGIN READ ONLY;/); assert.match(SQL, /ROLLBACK;$/);
  assert.match(SQL, /pg_catalog\.host\(pg_catalog\.inet_server_addr\(\)\)/);
  assert.doesNotMatch(SQL, /inet_server_addr\(\)::text/);
  assert.doesNotMatch(SQL, /\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|COPY|FROM)\b/i);
});
test("allowlisted child environment; passwords never in arguments; no startup rc", () => {
  const t = targetFrom(`DATABASE_URL=${url}`, "mac-user");
  const env = connectionEnv(t, "127.0.0.1", { HOME: "/synthetic/home", PATH: "/usr/bin:/bin" });
  assert.equal(env.PGHOSTADDR, "127.0.0.1"); assert.equal(env.PGPASSWORD, "synthetic-secret");
  assert.match(env.PGOPTIONS, /default_transaction_read_only=on/);
  assert.equal(env.ADMIN_KEY, undefined); assert.equal(env.PGSERVICE, undefined);
  execRead("/synthetic/psql", ["-X", "-w", "-qAt"], env, SQL, (file, args, options) => {
    assert.equal(args.includes("synthetic-secret"), false); assert.equal(options.input, SQL);
    assert.equal(options.timeout, 10000); assert.equal(options.killSignal, "SIGKILL");
    assert.equal(options.maxBuffer, 65536);
    return { status: 0, stdout: "{}\n" };
  });
});
test("failed clients discard stdout, stderr and exception content", () => {
  assert.throws(() => execRead("/synthetic/psql", [], {}, SQL, () => ({
    status: 2, stdout: "synthetic-secret", stderr: "synthetic-secret"
  })), e => !e.message.includes("synthetic-secret"));
  assert.throws(() => execRead("/synthetic/psql", [], {}, SQL, () => ({
    status: null, error: Error("synthetic-secret")
  })), e => !e.message.includes("synthetic-secret"));
  assert.throws(() => execRead("/synthetic/psql", [], {}, SQL, () => {
    throw Error("synthetic-secret");
  }), e => !e.message.includes("synthetic-secret"));
});
test("CLI failure reporting discards unknown errors and exposes only controlled reasons", () => {
  const original = console.error, oldExit = process.exitCode;
  let output;
  console.error = text => { output = text; };
  try {
    reportFailure(Error("synthetic-secret"));
    assert.equal(JSON.parse(output).reason, "LOCAL_METADATA_UNAVAILABLE");
    assert.equal(output.includes("synthetic-secret"), false);
    try { targetFrom("", "mac-user"); } catch (e) { reportFailure(e); }
    assert.equal(JSON.parse(output).reason, "DATABASE_URL_MISSING_OR_DUPLICATED");
  } finally { console.error = original; process.exitCode = oldExit; }
});
test("sanitize version output, never emitting arbitrary suffixes", () => {
  assert.equal(toolVersion("/synthetic/psql", {}, () => ({
    status: 0, stdout: "psql (PostgreSQL) 17.6 (synthetic-secret)\n"
  })), "17.6");
});
test("server metadata must match pinned endpoint, configured identity and readonly transaction", () => {
  const t = targetFrom(`DATABASE_URL=${url}`, "mac-user");
  const v = { version: "170006", database: "guardian_hub", user: "tester",
    readOnly: "on", address: "127.0.0.1", port: 5432 };
  assert.equal(verifyResult(JSON.stringify(v), t, "127.0.0.1"), 170006);
  for (const changed of [{ database: "other" }, { user: "other" }, { readOnly: "off" },
    { address: "192.0.2.1" }, { port: 5433 }, { version: "invalid" }])
    assert.throws(() => verifyResult(JSON.stringify({ ...v, ...changed }), t, "127.0.0.1"));
  assert.throws(() => verifyResult("synthetic-secret", t, "127.0.0.1"));
});
test("IPv4/IPv6 host addresses match exactly; masked or different endpoints remain rejected", () => {
  for (const address of ["127.0.0.1", "::1"]) {
    const t = targetFrom(`DATABASE_URL=postgresql://tester@${address === "::1" ? "[::1]" : address}:5432/hub`, "mac-user");
    const v = { version: "170006", database: "hub", user: "tester",
      readOnly: "on", address, port: 5432 };
    assert.equal(verifyResult(JSON.stringify(v), t, address), 170006);
    for (const wrong of [`${address}/${address === "::1" ? "128" : "32"}`, "192.0.2.1", "::2"])
      assert.throws(() => verifyResult(JSON.stringify({ ...v, address: wrong }), t, address),
        e => e.checks.pinnedAddressMatches === false && e.checks.configuredDatabaseMatches === true);
  }
});
test("mismatch diagnostics contain only fixed boolean checks, never server-returned identifiers", () => {
  const t = targetFrom(`DATABASE_URL=${url}`, "mac-user");
  const original = console.error, oldExit = process.exitCode;
  let output;
  console.error = text => { output = text; };
  try {
    try {
      verifyResult(JSON.stringify({ version: "170006", database: "synthetic-secret",
        user: "synthetic-secret", readOnly: "on", address: "::1/128", port: 5432 }), t, "::1");
    } catch (e) { reportFailure(e); }
    const v = JSON.parse(output);
    assert.equal(v.checks.pinnedAddressMatches, false);
    assert.equal(v.checks.configuredDatabaseMatches, false);
    assert.equal(v.checks.authenticationIdentityMatches, false);
    assert.equal(Object.values(v.checks).every(value => typeof value === "boolean"), true);
    assert.equal(output.includes("synthetic-secret"), false);
  } finally { console.error = original; process.exitCode = oldExit; }
});
async function simulatedNative(changedConfig = false, packedDelivery = false) {
  const commands = [], messages = [];
  let reads = 0;
  const fileMetadata = (directory, privateFile) => ({
    uid: 501, mode: privateFile ? 0o600 : 0o755, size: 100,
    isFile: () => !directory, isDirectory: () => directory, isSymbolicLink: () => false
  });
  const fakeFs = {
    realpathSync: file => file === "/opt/homebrew/bin/psql"
      ? "/opt/homebrew/Cellar/postgresql@17/17.6/bin/psql" : file,
    lstatSync: file => fileMetadata(file.endsWith("GuardianPosseHub"), file.endsWith(".env.offline")),
    readFileSync: () => {
      reads++;
      return Buffer.from(`DATABASE_URL=${url}${changedConfig && reads > 1 ? "_changed" : ""}\n`);
    },
    existsSync: () => true
  };
  const fakeProcess = { platform: "darwin", getuid: () => 501, argv: ["/synthetic/node"] };
  const fakeRequire = name => {
    if (name === "node:fs") return fakeFs;
    if (name === "node:os") return { homedir: () => "/synthetic/home", userInfo: () => ({ username: "native-user" }) };
    if (name === "node:dns/promises") return { lookup: async () => ({ address: "127.0.0.1" }) };
    if (name === "node:child_process") return { spawnSync: (tool, args, options) => {
      commands.push({ tool, args, options });
      if (args[0] === "--version")
        return { status: 0, stdout: `${tool.endsWith("pg_dump") ? "pg_dump" : "psql"} (PostgreSQL) 17.6\n` };
      return { status: 0, stdout: JSON.stringify({
        version: "170006", database: "guardian_hub", user: "tester",
        readOnly: "on", address: "127.0.0.1", port: 5432
      }) };
    }};
    if (name === "node:path") return require(name);
    if (["node:zlib", "node:crypto"].includes(name)) return require(name);
    throw Error("Unexpected import");
  };
  const context = { require: fakeRequire, module: { exports: {} }, process: fakeProcess,
    URL, Buffer, console: { log: text => messages.push(text), error: text => messages.push(text) } };
  const source = fs.readFileSync(require.resolve("./mac-hub-local-db-preflight.cjs"));
  if (packedDelivery) {
    const zlib = require("node:zlib"), crypto = require("node:crypto");
    const encoded = zlib.gzipSync(source).toString("base64");
    const digest = crypto.createHash("sha256").update(source).digest("hex");
    vm.runInNewContext(`
      const packed = ${JSON.stringify(encoded)};
      const code = require("node:zlib").gunzipSync(Buffer.from(packed, "base64"));
      if (require("node:crypto").createHash("sha256").update(code).digest("hex") !== ${JSON.stringify(digest)})
        throw Error("STOP: diagnostic checksum mismatch");
      eval(code.toString("utf8"));
    `, context);
  } else vm.runInNewContext(source.toString("utf8"), context);
  await new Promise(resolve => setImmediate(resolve));
  return { commands, messages, reads, fakeProcess };
}
test("whole stdin command simulated on Mac; only versions and fixed readonly query, no secret output", async () => {
  const result = await simulatedNative();
  assert.equal(result.commands.length, 3);
  assert.equal(result.reads, 2);
  assert.equal(result.commands[2].options.input, SQL);
  assert.equal(result.commands[2].options.env.PGHOSTADDR, "127.0.0.1");
  assert.equal(result.commands[2].args.includes("-X"), true);
  assert.equal(result.commands[2].args.includes("-w"), true);
  const output = JSON.parse(result.messages[0]);
  assert.equal(output.status, "LOCAL_DATABASE_READ_ONLY_METADATA_OBSERVED");
  assert.equal(output.pgDumpMajorAtLeastServerMajor, true);
  assert.equal(output.productionReady, false);
  assert.equal(result.messages.join("").includes("synthetic-secret"), false);
  assert.equal(result.messages.join("").includes("guardian_hub"), false);
  assert.equal(result.messages.join("").includes("tester"), false);
});
test("whole command fails closed when configuration changes during the query", async () => {
  const result = await simulatedNative(true);
  assert.equal(JSON.parse(result.messages[0]).reason, "CONFIG_CHANGED_DURING_CHECK");
  assert.equal(result.fakeProcess.exitCode, 1);
  assert.equal(result.messages.join("").includes("synthetic-secret"), false);
});
test("shorter checksum-verified delivery executes the exact same diagnostic", async () => {
  const result = await simulatedNative(false, true);
  assert.equal(result.commands.length, 3);
  assert.equal(result.commands[2].options.input, SQL);
  assert.equal(JSON.parse(result.messages[0]).status, "LOCAL_DATABASE_READ_ONLY_METADATA_OBSERVED");
  assert.equal(result.messages.join("").includes("synthetic-secret"), false);
});