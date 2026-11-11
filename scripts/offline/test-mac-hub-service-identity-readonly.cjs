"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { sockets, location, collect } = require("./mac-hub-service-identity-readonly.cjs");
const folder = "GuardianPosseHub-isolated-build.FFwz1S";
const sample = "p756\ncnginx\nu501\nf5\nn*:8080\np1061\ncnode\nu501\nf8\nn127.0.0.1:18080\n";
const host = { platform: "darwin", arch: "arm64", uid: 501 };
function run(extra = {}) {
  let snapshots = 0;
  return collect({ home: "/Users/private-user", folder, host, execute: (exe, args, options) => {
    assert.equal(exe, "/usr/sbin/lsof");
    assert.equal(options.env.NODE_OPTIONS, undefined);
    assert.equal(options.env.SESSION_SECRET, undefined);
    assert.equal(args.includes("-E"), false);
    if (args.includes("-d")) return { status: 0, stdout:
      `p${args[args.indexOf("-p") + 1]}\nfcwd\nn/Users/private-user/GuardianPosseHub-working/artifacts/api-server\n`, stderr: "" };
    snapshots++;
    return { status: 0, stdout: sample, stderr: "", ...(snapshots === 2 ? extra : {}) };
  } });
}
test("observes names and application cwd without reading credentials or selecting services", () => {
  const r = run();
  assert.equal(r.status, "PROCESS_IDENTITIES_OBSERVED");
  assert.equal(r.processes[0].program, "nginx");
  assert.equal(r.processes[1].cwd.application, "api-server");
  assert.equal(r.serviceIdentityAccepted, false);
  assert.equal(r.servicesChanged, false);
  assert.equal(r.productionReady, false);
  assert.equal(JSON.stringify(r).includes("private-user"), false);
});
test("deduplicates IPv4/IPv6 sockets without losing program ownership", () => {
  assert.equal(sockets("p1\ncnode\nu501\nn*:8080\nn*:8080\n", 501)[0].sockets.length, 1);
});
test("refuses unverified or foreign process owners", () => {
  assert.throws(() => sockets(sample, 502), /PROCESS_OWNER/);
  assert.throws(() => sockets("p1\ncnode\nn*:8080\n", 501), /PROCESS_OWNER/);
});
test("sanitizes arbitrary process names and home paths", () => {
  assert.equal(sockets("p1\ncsecret-string\nu501\nn*:8080\n", 501)[0].program, "OTHER");
  const r = location("p1\nfcwd\nn/Users/private-user/customer-private-folder\n", 1,
    "/Users/private-user", folder);
  assert.deepEqual(r, { location: "OTHER_HOME_DIRECTORY", application: "UNKNOWN" });
});
test("identifies the retained candidate separately from the working checkout", () => {
  assert.equal(location(`p1\nfcwd\nn/Users/private-user/${folder}/source/artifacts/guardian-qs\n`,
    1, "/Users/private-user", folder).location, "COMPLETED_CANDIDATE");
});
test("refuses cwd records for another pid", () => {
  assert.throws(() => location("p2\nfcwd\nn/tmp\n", 1, "/Users/private-user", folder), /PROCESS_ID/);
});
test("refuses changing listener snapshots", () => {
  assert.throws(() => run({ stdout: sample.replace("18080", "18081") }), /LISTENERS_CHANGED/);
});
test("fails closed for observation timeouts or stderr", () => {
  assert.throws(() => run({ error: Error("timeout") }), /OBSERVATION_INCOMPLETE/);
  assert.throws(() => run({ stderr: "warning" }), /OBSERVATION_INCOMPLETE/);
});
test("never invokes native observation on non-Mac or root hosts", () => {
  for (const bad of [{ ...host, platform: "linux" }, { ...host, uid: 0 }])
    assert.throws(() => collect({ home: "/Users/private-user", folder, host: bad,
      execute: () => { throw Error("must not run"); } }), /NATIVE_MAC_USER_REQUIRED/);
});
test("empty successful scope stays an observation, not readiness", () => {
  const r = collect({ home: "/Users/private-user", folder, host,
    execute: () => ({ status: 1, stdout: "", stderr: "" }) });
  assert.deepEqual(r.processes, []);
  assert.equal(r.productionReady, false);
});
test("unavailable cwd remains an explicit observation gap", () => {
  const r = collect({ home: "/Users/private-user", folder, host, execute: (_exe, args) =>
    args.includes("-d") ? { status: 1, stdout: "", stderr: "" }
      : { status: 0, stdout: sample, stderr: "" } });
  assert.equal(r.status, "PROCESS_IDENTITIES_OBSERVED_WITH_GAPS");
  assert.ok(r.processes.every(p => p.cwd.location === "UNVERIFIED"));
});
