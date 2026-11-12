"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { spawnSync } = require("node:child_process");
const { execute, disabledPolicy, assertStopped, startupPolicy, createAttempt, apiReady } = require("./mac-telemetry-controlled-restart.cjs");
const renderer = require("./render-mac-telemetry-controlled-restart.cjs");
const expected = {
  installationBindingSha256: "1".repeat(64), staticSourceSnapshotSha256: "2".repeat(64),
  bootSessionSha256: "3".repeat(64), supervisorIdentitySha256: "4".repeat(64), startupJobIdentitySha256: "5".repeat(64),
};
const approval = { expected, issuedAt: 100000, expiresAt: 100000 + 3600000 };
test("restart minimum stays aligned with the maintained installer contract", () => {
  const installer = fs.readFileSync(path.join(__dirname, "install-mac-hub.sh"), "utf8");
  assert.match(installer, /\[ "\$NODE_MAJOR" -ge 22 \]/);
});
function fixture() {
  const calls = [], records = [];
  let phase = "active";
  const row = pid => ({ pid, uid: 501, birth: "Mon Nov 9 18:00:00 2026", state: "S", executable: "synthetic-node" });
  const supervisor = row(200), job = row(201);
  const stopped = () => ({ members: new Map(), supervisors: [], unknownListeners: [], agents: [{ label: "com.guardianposse.hub", loaded: false }] });
  const live = () => ({ members: new Map([[200, supervisor], [201, job]]), supervisors: [supervisor],
    unknownListeners: [], agents: [{ label: "com.guardianposse.hub", loaded: true, identity: job }] });
  const preflight = {
    status: "READ_ONLY_BASELINE_CAPTURED_NOT_REBOOT_ACCEPTANCE",
    installationBindingSha256: expected.installationBindingSha256, staticSourceSnapshotSha256: expected.staticSourceSnapshotSha256,
    boot: { sessionSha256: expected.bootSessionSha256 },
    processes: { supervisorIdentitySha256: expected.supervisorIdentitySha256, startupJobIdentitySha256: expected.startupJobIdentitySha256 },
    observation: { blockers: [], journals: [{ lock: "NO_WRITER_LOCK_OBSERVED" }, { lock: "NO_WRITER_LOCK_OBSERVED" }] },
  };
  const lifecycle = {
    execute: async input => {
      calls.push(["stop", input]); phase = "stopped"; return { status: "STOPPED" };
    },
    inventory: () => phase === "stopped" ? stopped() : live(),
  };
  const observation = { status: "READ_ONLY_POST_EDIT_OBSERVATION", blockers: [],
    publishers: ["encoder", "decoder"].map(role => ({ role, health: { httpStatus: 200 }, status: { httpStatus: 200 } })) };
  const deps = {
    host: { platform: "darwin", arch: "arm64", uid: 501, node: 22 }, clock: () => 100001,
    home: "/synthetic-home", baseline: async () => preflight, discover: () => "/synthetic-home/hub",
    loadLifecycle: async () => lifecycle, staticFiles: () => ["fixed"],
    policy: () => ({ runAtLoad: true, keepAlive: true, disabled: "NO_DISABLED_OVERRIDE", exitTimeout: "MACOS_DEFAULT_NOT_A_GRACEFUL_GUARANTEE" }),
    createAttempt: () => event => { records.push(JSON.parse(JSON.stringify(event))); calls.push(["record", event.phase]); },
    command: (file, args) => { calls.push(["command", file, args]); if (args[0] === "bootstrap") phase = "restarted"; return ""; },
    observe: async () => { calls.push(["observe"]); return observation; },
    delay: async () => {}, fetchImpl: async () => new Response(JSON.stringify({ status: "ok", ts: 100001, uptime: 5 })),
    boot: () => ({ sessionSha256: expected.bootSessionSha256 }),
  };
  return { deps, lifecycle, preflight, calls, records };
}
test("native host gate refuses before any filesystem, service or network dependency", async () => {
  const f = fixture();
  f.deps.host.platform = "linux";
  f.deps.baseline = () => assert.fail("read before native gate");
  const result = await execute(approval, f.deps);
  assert.equal(result.status, "REFUSED_BEFORE_STOP");
  assert.equal(f.calls.length, 0);
});
test("controller follows maintained Node22+ contract, including the field-observed Node26", async () => {
  for (const node of [22, 24, 26]) {
    const f = fixture(); f.deps.host.node = node;
    assert.equal((await execute(approval, f.deps)).status, "LOCAL_RECOVERY_OBSERVED_HOSTED_DELIVERY_NOT_VERIFIED");
  }
  for (const node of [20, 21, NaN, undefined]) {
    const f = fixture(); f.deps.host.node = node;
    f.deps.baseline = () => assert.fail("unqualified runtime passed host gate");
    assert.equal((await execute(approval, f.deps)).status, "REFUSED_BEFORE_STOP");
  }
});
test("successful fixture consumes authority, stops, witnesses stop, bootstraps once, observes separately", async () => {
  const f = fixture(), result = await execute(approval, f.deps);
  assert.equal(result.status, "LOCAL_RECOVERY_OBSERVED_HOSTED_DELIVERY_NOT_VERIFIED");
  assert.equal(result.hostedDelivery, "NOT_VERIFIED");
  assert.equal(result.queuePreservation, "NOT_VERIFIED");
  assert.ok(f.calls.findIndex(x => x[1] === "AUTHORITY_CONSUMED") < f.calls.findIndex(x => x[0] === "stop"));
  assert.equal(f.calls.filter(x => x[0] === "stop").length, 1);
  assert.equal(f.calls.filter(x => x[0] === "command").length, 1);
  assert.deepEqual(f.calls.find(x => x[0] === "command").slice(1), ["/bin/launchctl", ["bootstrap", "gui/501",
    "/synthetic-home/Library/LaunchAgents/com.guardianposse.hub.plist"]]);
  const input = f.calls.find(x => x[0] === "stop")[1];
  assert.equal(input["confirm-no-active-work"], true);
  assert.equal(input.action, "stop");
  assert.ok(!("recover-stale-lock" in input));
});
test("expired authorization stops before preflight", async () => {
  const f = fixture();
  f.deps.clock = () => approval.expiresAt + 1;
  f.deps.baseline = () => assert.fail("expired attempt inspected");
  assert.equal((await execute(approval, f.deps)).reason, "AUTHORIZATION_WINDOW_EXPIRED_OR_INVALID");
  assert.equal(f.calls.length, 0);
});
test("changed approved process or source bindings and observed writer locks refuse before stop", async () => {
  for (const mutate of [
    f => { f.preflight.processes.supervisorIdentitySha256 = "a".repeat(64); },
    f => { f.preflight.staticSourceSnapshotSha256 = "b".repeat(64); },
    f => { f.preflight.observation.journals[0].lock = "PRESENT"; },
    f => { f.preflight.observation.blockers.push("BLOCKED"); },
  ]) {
    const f = fixture(); mutate(f);
    const result = await execute(approval, f.deps);
    assert.equal(result.status, "REFUSED_BEFORE_STOP");
    assert.equal(f.calls.filter(x => x[0] === "stop").length, 0);
  }
});
test("startup policy refusal causes no stop or record creation", async () => {
  const f = fixture();
  f.deps.policy = () => { throw Object.assign(Error(), { code: "STARTUP_POLICY_UNREVIEWED" }); };
  assert.equal((await execute(approval, f.deps)).reason, "STARTUP_POLICY_UNREVIEWED");
  assert.equal(f.calls.length, 0);
});
test("an existing consumed attempt never requests another stop", async () => {
  const f = fixture();
  f.deps.createAttempt = () => { throw Object.assign(Error(), { code: "ATTEMPT_ALREADY_EXISTS_DO_NOT_RERUN" }); };
  assert.equal((await execute(approval, f.deps)).reason, "ATTEMPT_ALREADY_EXISTS_DO_NOT_RERUN");
  assert.equal(f.calls.length, 0);
});
test("failed durable authority record prevents service changes", async () => {
  const f = fixture();
  f.deps.createAttempt = () => () => { throw Error("disk full"); };
  const result = await execute(approval, f.deps);
  assert.equal(result.status, "REFUSED_BEFORE_STOP");
  assert.equal(f.calls.length, 0);
});
test("stop failure, incomplete stop, and post-stop source drift forbid bootstrap", async () => {
  for (const scenario of ["failed", "incomplete", "source-drift"]) {
    const f = fixture();
    if (scenario === "failed") f.lifecycle.execute = async () => { throw Error("sensitive path"); };
    if (scenario === "incomplete") f.lifecycle.inventory = () => ({ members: new Map([[9, {}]]) });
    if (scenario === "source-drift") {
      let count = 0; f.deps.staticFiles = () => [++count <= 2 ? "fixed" : "drift"];
    }
    const result = await execute(approval, f.deps);
    assert.equal(result.status, "INCOMPLETE_OR_UNKNOWN_DO_NOT_RETRY", scenario);
    assert.ok(!JSON.stringify(result).includes("sensitive path"));
    assert.equal(f.calls.filter(x => x[0] === "command").length, 0, scenario);
  }
});
test("bootstrap error is unknown and never triggers a second request", async () => {
  const f = fixture(); let calls = 0;
  f.deps.command = () => { calls++; throw Error("timed out"); };
  assert.equal((await execute(approval, f.deps)).status, "INCOMPLETE_OR_UNKNOWN_DO_NOT_RETRY");
  assert.equal(calls, 1);
});
test("bounded local observation never implies recovery or retries bootstrap", async () => {
  const f = fixture(); let checks = 0;
  f.deps.observe = async () => { checks++; return { status: "STOPPED_READ_ONLY_POST_EDIT" }; };
  const result = await execute(approval, f.deps);
  assert.equal(result.status, "START_REQUEST_ACCEPTED_RECOVERY_NOT_VERIFIED");
  assert.equal(checks, 18);
  assert.equal(f.calls.filter(x => x[0] === "command").length, 1);
});
test("same old process identities cannot pass post-start observation", async () => {
  const f = fixture();
  const first = await execute(approval, f.deps);
  const other = fixture();
  const matching = { ...expected, supervisorIdentitySha256: first.processes.supervisorIdentitySha256,
    startupJobIdentitySha256: first.processes.startupJobIdentitySha256 };
  other.preflight.processes = { ...other.preflight.processes, supervisorIdentitySha256: matching.supervisorIdentitySha256,
    startupJobIdentitySha256: matching.startupJobIdentitySha256 };
  assert.equal((await execute({ ...approval, expected: matching }, other.deps)).reason, "NEW_PROCESS_BIRTHS_NOT_WITNESSED");
});
test("disabled policy accepts observed native booleans and words but refuses disabled or ambiguous values", () => {
  for (const value of ["false", "enabled"])
    assert.equal(disabledPolicy(`disabled services = {\n"com.guardianposse.hub" => ${value}\n}`), "EXPLICITLY_ENABLED");
  assert.equal(disabledPolicy("disabled services = {\n}"), "NO_DISABLED_OVERRIDE");
  for (const value of ["true", "disabled", "maybe"])
    assert.throws(() => disabledPolicy(`disabled services = {\n"com.guardianposse.hub" => ${value}\n}`));
});
test("complete stop requires no members, supervisors, listeners or loaded registration", () => {
  assert.throws(() => assertStopped({}));
  assert.throws(() => assertStopped({ members: new Map(), supervisors: [], unknownListeners: [],
    agents: [{ label: "com.guardianposse.hub", loaded: true }] }));
});
test("bootstrap HTTP 200, oversized and malformed responses never establish application availability", async () => {
  assert.equal(await apiReady(new Response(JSON.stringify({ status: "ok", phase: "starting", ts: 1, uptime: 5 }))), false);
  assert.equal(await apiReady(new Response("x".repeat(5000))), false);
  assert.equal(await apiReady(new Response("not json")), false);
  assert.equal(await apiReady(new Response(JSON.stringify({ status: "ok", ts: 1, uptime: 5 }))), true);
});
test("native startup policy validates retained wrapper, explicit toolchain and GUI policy without exporting paths", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "restart-policy-test-"));
  try {
    const root = path.join(home, "hub"), bin = path.join(home, "bin");
    fs.mkdirSync(path.join(root, "scripts/offline"), { recursive: true });
    fs.mkdirSync(bin);
    for (const name of ["node", "pnpm"]) fs.writeFileSync(path.join(bin, name), "synthetic", { mode: 0o700 });
    const wrapper = path.join(root, "scripts/offline/log-stream.mjs");
    fs.writeFileSync(wrapper, "synthetic wrapper", { mode: 0o600 });
    const digest = require("node:crypto").createHash("sha256").update("synthetic wrapper").digest("hex");
    const logDir = path.join(home, "Library/Logs/Guardian Posse");
    const config = { Label: "com.guardianposse.hub", WorkingDirectory: root, RunAtLoad: true, KeepAlive: true,
      ProgramArguments: [path.join(bin, "node"), wrapper, path.join(logDir, "launchd-hub.log"), "--", "/usr/bin/caffeinate",
        "-is", "/bin/bash", path.join(root, "scripts/offline/start.sh"), "--no-open", "--keep-running-not-ready"],
      EnvironmentVariables: { HOME: home, PATH: bin + ":/usr/bin:/bin", GP_LOG_DIR: logDir } };
    const calls = [];
    let probeMajor = 22;
    const command = (file, args) => {
      calls.push([file, args]);
      if (file === "/usr/bin/plutil") return JSON.stringify(config);
      if (file === path.join(bin, "node")) return JSON.stringify({ major: probeMajor, arch: "arm64" });
      if (args[0] === "print-disabled") return "disabled services = {\n}";
      if (file === "/bin/launchctl" && args[0] === "print") return "domain metadata";
      assert.fail("unexpected command");
    };
    const policy = startupPolicy({ root, home, uid: process.getuid(), wrapperHash: digest, command });
    assert.equal(policy.keepAlive, true);
    assert.ok(!JSON.stringify(policy).includes(home));
    assert.ok(!calls.some(([, args]) => ["bootstrap", "enable", "bootout"].includes(args[0])));
    probeMajor = 26;
    assert.equal(startupPolicy({ root, home, uid: process.getuid(), wrapperHash: digest, command }).keepAlive, true);
    probeMajor = 20;
    assert.throws(() => startupPolicy({ root, home, uid: process.getuid(), wrapperHash: digest, command }), /SELECTED_NODE22_OR_NEWER_ARM64_REQUIRED/);
    probeMajor = 22;
    config.ExitTimeOut = 0;
    assert.throws(() => startupPolicy({ root, home, uid: process.getuid(), wrapperHash: digest, command }), /SHUTDOWN_TIMEOUT/);
    delete config.ExitTimeOut;
    config.EnvironmentVariables.NODE_OPTIONS = "--require bad";
    assert.throws(() => startupPolicy({ root, home, uid: process.getuid(), wrapperHash: digest, command }), /ENVIRONMENT_UNREVIEWED/);
    delete config.EnvironmentVariables.NODE_OPTIONS;
    assert.throws(() => startupPolicy({ root, home, uid: process.getuid(), wrapperHash: "0".repeat(64), command }), /RESTART_SOURCE_CHANGED/);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
test("private attempt records are exclusive, synced, never removed, and do not overwrite prior phases", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "restart-attempt-test-"));
  try {
    const activation = path.join(home, "Library/Application Support/GuardianPosse/Telemetry/activation");
    fs.mkdirSync(activation, { recursive: true, mode: 0o700 });
    const record = createAttempt(home, process.getuid(), "a".repeat(64));
    record({ phase: "AUTHORITY_CONSUMED" });
    record({ phase: "STOP_REQUESTED" });
    const folder = path.join(activation, "restart-attempts", "a".repeat(64));
    assert.equal(fs.statSync(folder).mode & 0o777, 0o700);
    const files = fs.readdirSync(folder);
    assert.equal(files.length, 2);
    assert.equal(fs.statSync(path.join(folder, files[0])).mode & 0o777, 0o600);
    assert.throws(() => createAttempt(home, process.getuid(), "a".repeat(64)), /ATTEMPT_ALREADY_EXISTS/);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
test("handoff requires explicit binding, has one quoted shell phase, and non-Mac delivery refuses safely", () => {
  assert.throws(() => renderer.build(), /EXPLICIT_APPROVAL_BINDING_REQUIRED/);
  const { command } = renderer.build(approval), html = renderer.render(approval);
  const delivered = html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1]
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  assert.equal(delivered, command);
  assert.equal((command.match(/<<'GP_MAC_CONTROLLED_RESTART_ONCE'/g) ?? []).length, 1);
  assert.equal(spawnSync("/bin/bash", ["-n"], { input: command, encoding: "utf8" }).status, 0);
  const result = spawnSync("/bin/bash", [], { input: delivered, encoding: "utf8", timeout: 15000 });
  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, "REFUSED_BEFORE_STOP");
  assert.equal(report.servicesMayHaveChanged, false);
  assert.equal(result.stderr, "");
  assert.ok(html.includes("ONE attempt, not a Mac reboot"));
  assert.ok(html.includes("Do not interrupt, rerun"));
  assert.ok(!command.includes("--recover-stale-lock"));
});
