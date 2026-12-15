import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parse, execute, inspectAgents } from "../hub-lifecycle.mjs";
import { sameProcess, isStartCommand, descendants, terminate, processTable, parseProcessTable } from "../lifecycle/processes.mjs";
import { acquireLock, readLock, releaseLock } from "../lifecycle/control.mjs";
import { parseListeningPorts, parseListenerOwnership } from "../lifecycle/listeners.mjs";

const helper = fileURLToPath(new URL("../hub-lifecycle.mjs", import.meta.url));
const uid = process.getuid();
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check) {
  for (let i = 0; i < 150; i++) { if (await check()) return; await pause(40); }
  throw Error("fixture timed out");
}
async function freePort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
async function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-hub-lifecycle-"));
  fs.mkdirSync(path.join(root, "scripts/offline"), { recursive: true, mode: 0o700 });
  const file = path.join(root, "scripts/offline/start.sh");
  fs.writeFileSync(file, "#!/bin/bash\nsleep 60\n", { mode: 0o700 });
  const ports = new Set();
  while (ports.size < 4) ports.add(await freePort());
  const [api, enc, dec, web] = [...ports];
  fs.writeFileSync(path.join(root, ".env.offline"),
    `PORT=${api}\nNUCLEUS_ENCODER_PORT=${enc}\nNUCLEUS_DECODER_PORT=${dec}\nGUARDIAN_PORT=${web}\nCORE_ONLY=1\n`, { mode: 0o600 });
  for (const name of ["retained-evidence", "database-backup", "model", "private-key"])
    fs.writeFileSync(path.join(root, name), `KEEP:${name}\n`, { mode: 0o600 });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return { root, file, api };
}
function launch(file, root) {
  // A normal shell owns the foreground startup, not an unrecognized test Node supervisor.
  const runner = spawn("/bin/bash", ["-c", '/bin/bash "$1" & wait', "runner", file],
    { cwd: root, stdio: ["ignore", "pipe", "pipe"], detached: true });
  let output = "";
  runner.stdout.on("data", data => { output += data; });
  runner.stderr.on("data", data => { output += data; });
  return { runner, output: () => output };
}
const apply = (root, action = "stop") => ({ root, action, apply: true, "confirm-no-active-work": true, "confirm-uninstall": true });

test("lifecycle is preview-only by default and explicit confirmations are enforced", () => {
  assert.equal(parse(["stop"]).apply, undefined);
  assert.throws(() => parse(["stop", "--apply"]), /CONFIRM_NO_ACTIVE_WORK/);
  assert.throws(() => parse(["uninstall", "--apply", "--confirm-no-active-work"]), /CONFIRM_UNINSTALL/);
  assert.throws(() => parse(["status", "--apply", "--confirm-no-active-work"]), /CONFIRM_NO_ACTIVE_WORK/);
  assert.throws(() => parse(["stop", "--root", "/a", "--root", "/b"]), /DUPLICATE/);
  assert.throws(() => parse(["stop", "--force"]), /INVALID/);
});

test("the exact distributed self-contained controller runs through a symlink with an explicit installed root", async t => {
  const f = await fixture(t);
  const bundle = fileURLToPath(new URL("../../../artifacts/guardianposse-grid/public/field-toolkit/hub-lifecycle.mjs", import.meta.url));
  const alias = path.join(f.root, "lifecycle-alias.mjs");
  fs.symlinkSync(bundle, alias);
  const result = spawnSync(process.execPath, [alias, "stop", "--root", f.root], { encoding: "utf8", timeout: 15000 });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).status, "PREVIEW");
  assert.equal(JSON.parse(result.stdout).root, f.root);
  assert.equal(fs.existsSync(path.join(f.root, ".nucleus")), false);
  const manifest = JSON.parse(fs.readFileSync(new URL("hub-workflow-checksums.json", new URL(".", `file://${bundle}`)), "utf8"));
  assert.match(manifest.files["hub-lifecycle.mjs"], /^[a-f0-9]{64}$/);
});

test("global socket parsers see listeners independently of a per-user PID view", () => {
  assert.deepEqual([...parseListeningPorts("sl local_address rem_address st\n0: 0100007F:4990 00000000:0000 0A\n", "linux")], [18832]);
  assert.deepEqual([...parseListeningPorts("Active Internet connections\ntcp4 0 0 127.0.0.1.18832 *.* LISTEN\ntcp6 0 0 ::1.5173 *.* LISTEN\n", "darwin")], [18832, 5173]);
  assert.throws(() => parseListeningPorts("corrupt socket table", "linux"), /UNRECOGNIZED/);
});

test("Darwin lsof descriptor framing preserves process/endpoint ownership", () => {
  const ports = [18080, 7340, 7341, 5173, 5174, 5176, 5177, 5178, 5179, 5180, 5181, 5182, 5183, 5184];
  const nativeShapeFixture = ports.map((port, i) => `p${1200 + i}\nf${10 + i}\nn127.0.0.1:${port}\n`).join("");
  assert.deepEqual(parseListenerOwnership(nativeShapeFixture, ports, ports), ports.map((_, i) => 1200 + i));
  assert.deepEqual(parseListenerOwnership("p1326\nf12\nn127.0.0.1:7340\nf13\nn[::1]:7340\n", [7340], ports), [1326]);
  assert.deepEqual(parseListenerOwnership("p1326\nf12u\nn*:7340\n", [7340], ports), [1326]);
  assert.deepEqual(parseListenerOwnership("p1326\nn127.0.0.1:7340\n", [7340], ports), [1326]);
});

test("descriptor parsing retains unknown ownership and rejects malformed record structure", () => {
  assert.deepEqual(parseListenerOwnership("p1326\nf12\nn*:7340\n", [7340, 7341], [7340, 7341]), [1326, 0]);
  for (const text of ["", "f12\nn*:7340\n", "n*:7340\n", "p1326\nf12\n", "p1326\n",
    "p1326\nf12\nf13\nn*:7340\n", "p1326\nf12\nn*:7340\np1327\nf14\n",
    "p0\nf12\nn*:7340\n", "p9007199254740992\nn*:7340\n",
    "p1326\nfcwd\nn*:7340\n", "p1326\nf12x\nn*:7340\n",
    "p1326\nf9007199254740992\nn*:7340\n", "p1326\nn*:9999\n", "p1326\nn*:0\n",
    "p1326\nf12\nn*:7340\nTST=LISTEN\n"]) {
    assert.throws(() => parseListenerOwnership(text, [7340], [7340]),
      /LISTENER_OWNERSHIP_PROBE_UNRECOGNIZED/, text);
  }
});

test("process binding rejects PID reuse, unrelated commands and foreign descendants", async () => {
  const row = { pid: 9876543, ppid: 1, uid, birth: "old", state: "S", executable: "bash" };
  assert.equal(sameProcess(row, { ...row, birth: "new" }), false);
  assert.equal(isStartCommand("bash scripts/offline/start.sh --no-open", "bash", "/owned"), true);
  assert.equal(isStartCommand("bash /foreign/scripts/offline/start.sh", "bash", "/owned"), false);
  assert.equal(isStartCommand("bash scripts/offline/start.sh ; killall node", "bash", "/owned"), false);
  assert.throws(() => descendants(new Map([[row.pid, row], [44, { ...row, pid: 44, ppid: row.pid, uid: uid + 1 }]]), [row], uid), /FOREIGN_USER/);
  const signals = [];
  await terminate(new Map([[row.pid, row]]), {
    table: () => new Map([[row.pid, { ...row, birth: "new" }]]),
    signal: (...args) => signals.push(args), timeoutMs: 20,
  });
  assert.deepEqual(signals, []);
});

test("preview has no filesystem effects and uninstall preserves retained files", async t => {
  const f = await fixture(t);
  const result = await execute({ root: f.root, action: "stop" });
  assert.equal(result.status, "PREVIEW");
  assert.equal(fs.existsSync(path.join(f.root, ".nucleus")), false);
  const removed = await execute(apply(f.root, "uninstall"));
  assert.equal(removed.status, "DEACTIVATED_DATA_PRESERVED");
  for (const name of ["retained-evidence", "database-backup", "model", "private-key"])
    assert.equal(fs.readFileSync(path.join(f.root, name), "utf8"), `KEEP:${name}\n`);
  assert.ok(fs.existsSync(f.file));
  assert.ok(fs.existsSync(path.join(f.root, ".env.offline")));
  assert.equal(fs.existsSync(path.join(f.root, ".nucleus/hub-control/operation.lock")), false);
});

test("unknown configured listener is never killed or reported stopped", async t => {
  const f = await fixture(t);
  const server = net.createServer();
  await new Promise(resolve => server.listen(f.api, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const preview = await execute({ root: f.root, action: "stop" });
  assert.equal(preview.unownedConfiguredListenerCount, 1);
  assert.equal(preview.eligible, false);
  await assert.rejects(execute(apply(f.root)), /UNOWNED_LISTENER/);
  assert.equal(server.listening, true);
});

test("real foreground supervisor and descendants stop; unrelated process survives", async t => {
  const f = await fixture(t);
  const retained = spawn(process.execPath, ["-e", "setInterval(()=>{},1000)"], { cwd: os.tmpdir(), stdio: "ignore" });
  t.after(() => retained.kill());
  const childFile = path.join(f.root, "child.cjs");
  fs.writeFileSync(childFile, `require('node:net').createServer().listen(${f.api},'127.0.0.1');setInterval(()=>{},1000);`);
  fs.writeFileSync(f.file, `#!/bin/bash\n"${process.execPath}" "${childFile}" &\necho STARTED\nwait\n`, { mode: 0o700 });
  const { runner, output } = launch(f.file, f.root);
  t.after(() => { try { process.kill(-runner.pid, "SIGTERM"); } catch {} });
  await until(() => output().includes("STARTED"));
  await until(async () => (await execute({ root: f.root, action: "status" })).ownedProcessCount >= 2);
  const result = await execute(apply(f.root));
  assert.equal(result.status, "STOPPED");
  assert.equal((await execute({ root: f.root, action: "status" })).ownedProcessCount, 0);
  assert.equal(retained.exitCode, null);
  assert.equal((await execute(apply(f.root))).status, "STOPPED", "repeated stop is safe");
});

test("the maintained startup handshake is serialized, rejects a live lock and releases after startup", async t => {
  const f = await fixture(t);
  fs.writeFileSync(f.file, `#!/bin/bash\nTOKEN="$("${process.execPath}" "${helper}" begin-start --root "$PWD" --pid "$$")" || exit 24\necho LOCKED\nwhile [ ! -f "$PWD/release" ]; do sleep .1; done\n"${process.execPath}" "${helper}" end-start --root "$PWD" --pid "$$" --token "$TOKEN"\necho RELEASED\nsleep 30\n`, { mode: 0o700 });
  const { runner, output } = launch(f.file, f.root);
  t.after(() => { try { process.kill(-runner.pid, "SIGTERM"); } catch {} });
  await until(() => output().includes("LOCKED"));
  const lock = readLock(f.root);
  assert.equal(lock.action, "start");
  await assert.rejects(execute(apply(f.root)), /ALREADY_IN_PROGRESS/);
  fs.writeFileSync(path.join(f.root, "release"), "");
  await until(() => output().includes("RELEASED"));
  assert.equal(fs.existsSync(path.join(f.root, ".nucleus/hub-control/operation.lock")), false);
  assert.equal((await execute(apply(f.root))).status, "STOPPED");
});

test("symlink control directory and malformed lock fail closed", async t => {
  const f = await fixture(t);
  const external = fs.mkdtempSync(path.join(os.tmpdir(), "gp-control-external-"));
  t.after(() => fs.rmSync(external, { recursive: true, force: true }));
  fs.writeFileSync(path.join(external, "KEEP"), "unchanged");
  fs.symlinkSync(external, path.join(f.root, ".nucleus"));
  await assert.rejects(execute(apply(f.root)), /UNSAFE_CONTROL_DIRECTORY/);
  assert.deepEqual(fs.readdirSync(external), ["KEEP"]);
  fs.unlinkSync(path.join(f.root, ".nucleus"));
  fs.mkdirSync(path.join(f.root, ".nucleus/hub-control/operation.lock"), { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(f.root, ".nucleus/hub-control/operation.lock/owner.json"), "{}");
  await assert.rejects(execute({ ...apply(f.root), "recover-stale-lock": true }), /UNRECOGNIZED_OPERATION_LOCK/);
});

test("a dead lock requires reviewed recovery, while a live lock cannot be stolen", async t => {
  const f = await fixture(t);
  const owner = processTable().get(process.pid);
  const live = acquireLock(f.root, "stop", owner);
  await assert.rejects(execute({ ...apply(f.root), "recover-stale-lock": true }), /ALREADY_IN_PROGRESS/);
  releaseLock(live);
  acquireLock(f.root, "stop", { ...owner, pid: 987654321, birth: "not a live process" });
  await assert.rejects(execute(apply(f.root)), /STALE_OPERATION_LOCK/);
  assert.equal((await execute({ ...apply(f.root), "recover-stale-lock": true })).status, "STOPPED");
  assert.ok(fs.readdirSync(path.join(f.root, ".nucleus/hub-control")).some(name => name.startsWith("stale-lock-")));
});

async function macFixture(t) {
  const f = await fixture(t);
  const home = path.join(f.root, "test-home");
  const folder = path.join(home, "Library/LaunchAgents");
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  const label = "com.guardianposse.hub";
  const file = path.join(folder, `${label}.plist`);
  fs.writeFileSync(file, "PRIVATE ORIGINAL PLIST\n", { mode: 0o600 });
  const loaded = new Map([[label, null]]);
  const events = [];
  const adapter = {
    platform: "darwin", home, jobs: () => loaded,
    extract: (_file, key) => ({
      Label: label, WorkingDirectory: f.root,
      ProgramArguments: JSON.stringify([process.execPath, path.join(f.root, "scripts/offline/log-stream.mjs"), "/private/log", "--", "/bin/bash", f.file]),
    })[key],
    unload: value => { events.push(value); loaded.delete(value); },
  };
  return { ...f, file, adapter, events, label };
}

test("Mac stop unloads the owned job without removing its next-login configuration", async t => {
  const f = await macFixture(t);
  assert.equal((await execute(apply(f.root), f.adapter)).status, "STOPPED");
  assert.deepEqual(f.events, [f.label]);
  assert.equal(fs.readFileSync(f.file, "utf8"), "PRIVATE ORIGINAL PLIST\n");
});

test("Mac uninstall verifies private backup before removing only its owned startup plist", async t => {
  const f = await macFixture(t);
  const result = await execute(apply(f.root, "uninstall"), f.adapter);
  assert.equal(result.status, "DEACTIVATED_DATA_PRESERVED");
  assert.equal(fs.existsSync(f.file), false);
  const backup = path.join(result.retainedStartupBackup, path.basename(f.file));
  assert.equal(fs.readFileSync(backup, "utf8"), "PRIVATE ORIGINAL PLIST\n");
  assert.equal(fs.statSync(backup).mode & 0o777, 0o600);
  assert.equal(fs.readFileSync(path.join(f.root, "private-key"), "utf8"), "KEEP:private-key\n");
});

test("Mac foreign-root, changed runtime PID and symlink plist are refused before unload", async t => {
  const f = await macFixture(t);
  const original = f.adapter.extract;
  f.adapter.extract = (file, key) => key === "WorkingDirectory" ? os.tmpdir() : original(file, key);
  await assert.rejects(execute(apply(f.root), f.adapter), /ANOTHER_OR_UNRECOGNIZED/);
  assert.deepEqual(f.events, []);
  f.adapter.extract = original;
  f.adapter.jobs = () => new Map([[f.label, process.pid]]);
  await assert.rejects(execute(apply(f.root), f.adapter), /LIVE_SERVICE_RUNTIME_BINDING/);
  assert.deepEqual(f.events, []);
  fs.unlinkSync(f.file);
  fs.symlinkSync(path.join(f.root, "private-key"), f.file);
  assert.throws(() => inspectAgents(f.root, { ...f.adapter, jobs: () => new Map() }), /UNSAFE_CONTROL_FILE/);
});

test("shell entrypoints parse with native-compatible Bash and do not use destructive process/path guesses", () => {
  for (const name of ["stop.sh", "uninstall.sh", "stop.command", "uninstall.command", "start.sh"]) {
    const file = fileURLToPath(new URL(`../${name}`, import.meta.url));
    execFileSync("/bin/bash", ["-n", file]);
    if (name !== "start.sh") assert.doesNotMatch(fs.readFileSync(file, "utf8"), /killall|pkill|rm -rf|brew uninstall|Stop-Process/);
  }
});

test("parseProcessTable accepts macOS negative UIDs (e.g. nobody=-2 dhcp6d) and empty zombie comm", () => {
  const sample = [
    "73934     1    -2 Thu Dec  3 14:49:05 2026     Ss   /usr/libexec/dhcp6d",
    "73935     1   501 Thu Dec  3 14:49:06 2026     Z   ",
  ].join("\n");
  const table = parseProcessTable(sample);
  assert.equal(table.get(73934)?.uid, -2);
  assert.equal(table.get(73934)?.executable, "/usr/libexec/dhcp6d");
  assert.equal(table.get(73935)?.state, "Z");
  assert.equal(table.get(73935)?.executable, "");
});
