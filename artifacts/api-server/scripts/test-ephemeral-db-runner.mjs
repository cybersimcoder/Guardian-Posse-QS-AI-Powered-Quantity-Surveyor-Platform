import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const runner = fileURLToPath(new URL("./test-with-ephemeral-db.sh", import.meta.url));

function fixture(t, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "runner_fixture_"));
  const trace = path.join(dir, "trace.jsonl");
  const stub = `#!${process.execPath}
import fs from "node:fs";
import path from "node:path";
const command = path.basename(process.argv[1]), args = process.argv.slice(2);
const root = process.env.GUARDIAN_GOVERNOR_TEST_ROOT;
const marker = root && fs.existsSync(root + "/.guardian-governor-test.json")
  ? JSON.parse(fs.readFileSync(root + "/.guardian-governor-test.json", "utf8")) : null;
fs.appendFileSync(process.env.TEST_TRACE, JSON.stringify({command,args,marker,url:process.env.DATABASE_URL,sessionSecret:process.env.SESSION_SECRET}) + "\\n");
if (command === "pg_ctl") {
  const data = args[args.indexOf("-D")+1], pid = data + "/postmaster.pid";
  if (args.includes("start")) {
    const log = args[args.indexOf("-l")+1];
    fs.writeFileSync(log, "synthetic private-cluster startup diagnostic\\n");
    if (process.env.TEST_FAIL_START === "1") process.exit(1);
    fs.writeFileSync(pid, "synthetic fixture (not a real server)");
  }
  if (args.includes("stop")) {
    if (process.env.TEST_FAIL_STOP === "1") process.exit(1);
    fs.rmSync(pid, {force:true});
  }
}
if (command === "pnpm") {
  if (args.includes("scripts/guardian-governor-test-isolation.ts") && process.env.TEST_FAIL_ISOLATION === "1") process.exit(7);
  if (args.includes("vitest") && process.env.TEST_FAIL_TESTS === "1") process.exit(9);
}
`;
  // .mjs targets ensure the stubs use ESM even when executed via symlink.
  const target = path.join(dir, "stub.mjs");
  fs.writeFileSync(target, stub, { mode: 0o700 });
  for (const name of ["initdb", "pg_ctl", "createdb", "pnpm"]) {
    fs.symlinkSync(target, path.join(dir, name));
  }
  t.after(() => {
    if (fs.existsSync(trace)) {
      for (const entry of fs.readFileSync(trace, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse)) {
        if (entry.command === "pg_ctl" && entry.args.includes("start")) {
          fs.rmSync(entry.args[entry.args.indexOf("-D") + 1], { recursive: true, force: true });
          const options = entry.args[entry.args.indexOf("-o") + 1];
          const socket = options.match(/-k (\S+)/)?.[1];
          if (socket) fs.rmSync(socket, { recursive: true, force: true });
        }
      }
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const result = spawnSync("bash", [runner, "fixture.test.ts"], {
    env: { ...process.env, DATABASE_URL: "", TEST_TRACE: trace, PATH: `${dir}:${process.env.PATH}`, ...extra },
    encoding: "utf8",
  });
  const entries = fs.existsSync(trace)
    ? fs.readFileSync(trace, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse) : [];
  return { result, entries };
}

test("runner uses a private socket and verifies target identity before writes", t => {
  const { result, entries } = fixture(t);
  assert.equal(result.status, 0, result.stderr);
  const start = entries.find(e => e.command === "pg_ctl" && e.args.includes("start"));
  const options = start.args[start.args.indexOf("-o") + 1];
  assert.ok(options.includes("listen_addresses=''"));
  const calls = entries.filter(e => e.command === "pnpm");
  assert.ok(calls[0].args.includes("scripts/guardian-governor-test-isolation.ts"));
  const uri = new URL(calls[0].url);
  assert.equal(uri.searchParams.get("host"), calls[0].marker.socketDirectory);
  assert.equal(Number(uri.searchParams.get("port")), calls[0].marker.port);
  assert.equal(uri.pathname, `/${calls[0].marker.database}`);
  assert.ok(calls.every(call => call.sessionSecret === "ephemeral-test-session-secret-not-for-production"));
  assert.ok(calls[1].args.includes("push-force"));
  assert.ok(calls.at(-1).args.includes("fixture.test.ts"));
  assert.ok(calls.at(-1).args.includes("--maxWorkers=1"));
  assert.ok(calls.at(-1).args.includes("--no-file-parallelism"));
  assert.ok(calls.at(-1).args.some(arg => arg.endsWith("/scripts/release-progress-reporter.mjs")));
  assert.equal(fs.existsSync(start.args[start.args.indexOf("-D") + 1]), false);
});

test("startup failure exposes diagnostics and never writes schema", t => {
  const { result, entries } = fixture(t, { TEST_FAIL_START: "1" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /synthetic private-cluster startup diagnostic/);
  assert.equal(entries.some(e => e.command === "pnpm"), false);
});

test("isolation refusal prevents schema writes", t => {
  const { result, entries } = fixture(t, { TEST_FAIL_ISOLATION: "1" });
  assert.equal(result.status, 7);
  assert.equal(entries.some(e => e.args.includes("push-force")), false);
  assert.equal(entries.some(e => e.args.includes("vitest")), false);
});

test("test failure remains a failing exit after successful cleanup", t => {
  const { result } = fixture(t, { TEST_FAIL_TESTS: "1" });
  assert.equal(result.status, 9);
});

test("failed cleanup retains the temporary cluster and returns failure", t => {
  const { result, entries } = fixture(t, { TEST_FAIL_STOP: "1" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /cleanup failed; retained temporary cluster/);
  const start = entries.find(e => e.command === "pg_ctl" && e.args.includes("start"));
  assert.equal(fs.existsSync(start.args[start.args.indexOf("-D") + 1]), true);
});

test("invalid configured ports fail before initialization", t => {
  const { result, entries } = fixture(t, { EPHEMERAL_PG_PORT: "0" });
  assert.equal(result.status, 1);
  assert.equal(entries.length, 0);
});
