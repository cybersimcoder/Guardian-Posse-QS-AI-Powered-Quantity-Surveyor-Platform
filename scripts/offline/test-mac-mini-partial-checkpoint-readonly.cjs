"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { collect } = require("./mac-mini-custody-paths-readonly.cjs");
const { run, SQL } = require("./mac-mini-partial-checkpoint-readonly.cjs");
const host = { platform: "darwin", arch: "arm64", node: "22.23.3", uid: process.getuid() };
test("partial-review configuration stays private and database binding is explicit", t => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "partial-mini-")));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const dir = path.join(home, "GuardianPosse-Mini-Hub-Source-Review");
  fs.mkdirSync(dir, { mode: 0o700 });
  const file = path.join(dir, ".env.offline");
  const content = 'DATABASE_URL="postgresql://localhost:5432/guardian_posse_mini_hub"\nSESSION_SECRET=NEVER_EXPORT_THIS\n';
  fs.writeFileSync(file, content, { mode: 0o600 });
  const options = { approved: true, home, host, rootName: path.basename(dir) };
  const result = collect(options);
  assert.equal(result.localDatabaseBinding, "EXPECTED_LOCAL_STORE");
  assert.equal(result.configurationUnchanged, true);
  assert.ok(!JSON.stringify(result).includes("NEVER_EXPORT_THIS"));
  assert.equal(fs.readFileSync(file, "utf8"), content);
  fs.writeFileSync(file, content.replace("localhost", "remote.example"));
  assert.equal(collect(options).localDatabaseBinding, "REQUIRES_REVIEW");
  assert.equal(collect({ ...options, rootName: "unapproved" }).configReadAttempted, false);
});
function fixture(override = {}) {
  const calls = [], database = { nonSystemRelations: 0, nonSystemFunctions: 0, additionalExtensions: 0, databaseOwnedByCurrentRole: true };
  const options = { approved: true, home: "/fixture", host,
    custodyCollector: () => ({ status: "CUSTODY_PATH_METADATA_OBSERVED_NOT_ACCEPTED", localDatabaseBinding: "EXPECTED_LOCAL_STORE" }),
    runner(program, args, opts) {
      calls.push({ program, args, opts });
      if (program === "git") return { status: 0, stdout: args.at(-1) === "HEAD^{tree}"
        ? "927d1ae4a5026c698ecf0e945bd3d0176554bbde\n" : "c9cad4f42311df512de66111004b8254fd327af2\n" };
      if (program === "psql") return { status: 0, stdout: JSON.stringify(database) };
      return { status: 0, stdout: "" };
    }, ...override };
  return { calls, database, options };
}
test("approval, host, source and config failures prevent database calls", () => {
  for (const change of [
    { approved: false }, { host: { ...host, platform: "linux" } },
    { host: { ...host, uid: 0 } },
    { custodyCollector: () => ({ status: "STOPPED" }) },
    { runner: () => ({ status: 1, stderr: "PRIVATE_ERROR_MUST_NOT_EXPORT" }) },
  ]) {
    const f = fixture(change), report = run(f.options);
    assert.equal(report.status, "CHECKPOINT_STOPPED");
    assert.equal(report.databaseMetadataRead, false);
    assert.ok(!f.calls.some(c => c.program === "psql"));
    assert.ok(!JSON.stringify(report).includes("PRIVATE_ERROR_MUST_NOT_EXPORT"));
  }
});
test("empty metadata is not backup/recovery or production acceptance", () => {
  const f = fixture(), report = run(f.options);
  assert.equal(report.status, "READONLY_CHECKPOINT_OBSERVED_NOT_ACCEPTED");
  assert.equal(report.database.assessment, "EMPTY_METADATA_OBSERVED_NOT_RECOVERY_OR_ACCEPTANCE");
  assert.equal(report.productionReady, false);
  assert.equal(report.databaseRecordsRead, false);
  assert.match(SQL, /^BEGIN READ ONLY;/);
  assert.match(SQL, /ROLLBACK;$/);
  assert.ok(!SQL.includes("platform_users"));
  const call = f.calls.find(c => c.program === "psql");
  assert.ok(call.args.includes("-X") && call.args.includes("-w"));
  assert.ok(!Object.hasOwn(call.opts.env, "PGPASSWORD"));
  assert.match(call.opts.env.PGOPTIONS, /default_transaction_read_only=on/);
});
test("existing state, unknown process status and query failure remain bounded blockers", () => {
  const f = fixture();
  f.database.nonSystemRelations = 3;
  assert.equal(run(f.options).database.assessment, "EXISTING_STATE_OR_OWNERSHIP_REQUIRES_REVIEW");
  const original = f.options.runner;
  f.options.runner = (program, ...args) => program === "psql"
    ? { status: 1, stderr: "NEVER_PRINT_PASSWORD" } : original(program, ...args);
  const report = run(f.options);
  assert.equal(report.reason, "LOCAL_DATABASE_METADATA_UNAVAILABLE_NO_CREDENTIAL_CHANGE");
  assert.ok(!JSON.stringify(report).includes("NEVER_PRINT_PASSWORD"));
});
