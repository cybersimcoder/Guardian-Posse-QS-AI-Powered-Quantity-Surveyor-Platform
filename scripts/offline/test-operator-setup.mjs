import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import net from "node:net";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { install, verify, remove, localUrl, integrationPlan, open } from "./operator-entrypoints.mjs";
import { parse, serve, request, assertExecutionQualified } from "./windows-hub-control.mjs";
import { settings, tree, same, assertListeners, requestStop, withoutInspector, powershell } from "./lifecycle/windows-session.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp operator spaces "));
  fs.mkdirSync(path.join(root, "scripts/offline"), { recursive: true });
  fs.writeFileSync(path.join(root, ".env.offline"), "PORT=38121\nGUARDIAN_PORT=38122\nNUCLEUS_ENCODER_PORT=38123\nNUCLEUS_DECODER_PORT=38124\n");
  fs.writeFileSync(path.join(root, "private-data"), "keep customer records and keys");
  const manual = path.join(root, "approved-guide.html");
  fs.writeFileSync(manual, "<!doctype html><title>GP-OPS-001</title><p>Release-local QuickStart</p>");
  const opts = { url: "http://127.0.0.1:38122/", manual, manualHash: createHash("sha256").update(fs.readFileSync(manual)).digest("hex") };
  const folders = { platform: "linux", home: path.join(root, "test home") };
  return { root, opts, folders, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}
test("accepts only explicit loopback product URLs, never cloud or embedded credentials", () => {
  for (const raw of ["https://guardianposse.com/", "http://192.168.1.2/", "file:///tmp/a", "http://u:p@127.0.0.1/"])
    assert.throws(() => localUrl(raw));
  assert.equal(localUrl("http://localhost:5175/workspace.html?native=1&product=nucleus"), "http://localhost:5175/workspace.html?native=1&product=nucleus");
});
test("local entrypoints install, verify, repeat, remove without touching data or guide", () => {
  const f = fixture();
  try {
    assert.equal(install(f.root, f.opts, { folders: f.folders }).status, "INSTALLED");
    assert.equal(verify(f.root).entries.length, 2);
    assert.equal(install(f.root, f.opts, { folders: f.folders }).status, "ALREADY_INSTALLED");
    assert.equal(remove(f.root).status, "PREVIEW");
    assert.equal(remove(f.root, true).status, "SHORTCUTS_REMOVED_DATA_PRESERVED");
    assert.equal(remove(f.root, true).status, "ALREADY_REMOVED_DATA_PRESERVED");
    assert.equal(fs.readFileSync(path.join(f.root, "private-data"), "utf8"), "keep customer records and keys");
    assert.ok(fs.existsSync(path.join(f.root, ".guardian-posse/operator/manual.html")));
  } finally { f.cleanup(); }
});
test("changed or occupied launchers are preserved, never silently overwritten", () => {
  const f = fixture();
  try {
    const entry = integrationPlan(f.root, { hub: f.opts.url }, f.folders)[0];
    fs.mkdirSync(path.dirname(entry.path), { recursive: true });
    fs.writeFileSync(entry.path, "foreign entry");
    assert.throws(() => install(f.root, f.opts, { folders: f.folders }), /ENTRYPOINT_OCCUPIED/);
    assert.equal(fs.readFileSync(entry.path, "utf8"), "foreign entry");
    fs.unlinkSync(entry.path);
    install(f.root, f.opts, { folders: f.folders });
    fs.appendFileSync(entry.path, "changed");
    assert.throws(() => remove(f.root, true), /ENTRYPOINT_CHANGED/);
    assert.ok(fs.readFileSync(entry.path, "utf8").endsWith("changed"));
  } finally { f.cleanup(); }
});
test("manual mismatch, ambiguous ports and native Jacob substitution fail explicitly", () => {
  const f = fixture();
  try {
    assert.throws(() => install(f.root, { ...f.opts, manualHash: "0".repeat(64) }, { folders: f.folders }), /MANUAL_HASH/);
    assert.throws(() => install(f.root, { ...f.opts, apps: ["jacob=http://127.0.0.1:38122/"] }, { folders: f.folders }), /EXISTING_NATIVE_JACOB/);
    assert.throws(() => install(f.root, { ...f.opts, url: "http://127.0.0.1:9999/" }, { folders: f.folders }), /COMMISSIONED/);
    fs.appendFileSync(path.join(f.root, ".env.offline"), "PORT=38122\n");
    assert.throws(() => settings(f.root), /AMBIGUOUS/);
  } finally { f.cleanup(); }
});
test("headless kit retains manual and creates no pretend desktop integration", () => {
  const f = fixture();
  try {
    assert.equal(install(f.root, { ...f.opts, headless: true }, { folders: f.folders }).headless, true);
    assert.deepEqual(verify(f.root).entries, []);
  } finally { f.cleanup(); }
});
test("Windows links use exact argv, Mac bundles preserve spaces, shortcut failure stays incomplete", () => {
  const f = fixture();
  try {
    const windows = { platform: "win32", home: f.root, desktop: path.join(f.root, "Desktop"),
      programs: path.join(f.root, "Start Menu") };
    const entries = integrationPlan(f.root, { hub: f.opts.url }, windows);
    assert.equal(entries.length, 4);
    assert.ok(entries.every(e => e.target === process.execPath && e.arguments.includes(`"${f.root}"`)));
    const mac = integrationPlan(f.root, { hub: f.opts.url }, { platform: "darwin", home: f.root });
    assert.ok(mac.some(e => e.path.endsWith(".app/Contents/MacOS/launch") && e.content.includes(`'${f.root}'`)));
    assert.throws(() => install(f.root, f.opts, { folders: windows, checkShortcut: () => { throw Error("COM policy denied"); } }), /INCOMPLETE/);
    assert.ok(fs.existsSync(path.join(f.root, "private-data")));
    assert.ok(fs.existsSync(path.join(f.root, ".guardian-posse/operator/manual.html")));
  } finally { f.cleanup(); }
});
test("Mac bundle fixture installs, verifies and removes only its empty owned entry bundles", () => {
  const f = fixture();
  try {
    install(f.root, f.opts, { folders: { platform: "darwin", home: path.join(f.root, "Mac user") } });
    const record = verify(f.root);
    assert.equal(record.entries.length, 4);
    const bundle = path.dirname(path.dirname(record.entries[0].path));
    assert.ok(fs.existsSync(bundle));
    remove(f.root, true);
    assert.ok(!fs.existsSync(bundle));
    assert.ok(fs.existsSync(path.join(f.root, ".guardian-posse/operator/manual.html")));
  } finally { f.cleanup(); }
});
test("Windows COM fixture verifies both locations and safely removes the same target bindings", () => {
  const f = fixture();
  const checkShortcut = (action, entry) => {
    const expected = JSON.stringify(entry);
    if (action === "create") fs.writeFileSync(entry.path, expected, { flag: "wx" });
    else {
      assert.equal(fs.readFileSync(entry.path, "utf8"), expected);
      if (action === "remove") fs.unlinkSync(entry.path);
    }
  };
  const adapter = { folders: { platform: "win32", home: f.root, desktop: path.join(f.root, "Windows Desktop"),
    programs: path.join(f.root, "Windows Start Menu") }, checkShortcut };
  try {
    install(f.root, f.opts, adapter);
    const record = verify(f.root, adapter);
    assert.equal(record.entries.length, 4);
    remove(f.root, true, adapter);
    assert.ok(record.entries.every(entry => !fs.existsSync(entry.path)));
    assert.ok(fs.existsSync(path.join(f.root, "private-data")));
  } finally { f.cleanup(); }
});
test("stop/uninstall require their own confirmations and reject ambiguous arguments", () => {
  assert.equal(parse(["stop"]).apply, false);
  for (const argv of [["stop", "--apply"], ["uninstall", "--apply", "--confirm-no-active-work"],
    ["status", "--apply", "--confirm-no-active-work"], ["stop", "--root", "a", "--root", "b"]])
    assert.throws(() => parse(argv));
  assert.equal(parse(["uninstall", "--apply", "--confirm-no-active-work", "--confirm-uninstall"]).apply, true);
});
test("production managed start and apply remain blocked until application teardown is qualified", () => {
  assert.throws(() => assertExecutionQualified({ action: "start" }), /TEARDOWN_NOT_QUALIFIED/);
  assert.throws(() => assertExecutionQualified({ action: "stop", apply: true }), /TEARDOWN_NOT_QUALIFIED/);
  assert.doesNotThrow(() => assertExecutionQualified({ action: "status" }));
  assert.doesNotThrow(() => assertExecutionQualified({ action: "uninstall", apply: false }));
  const hook = fs.readFileSync(path.join(here, "lifecycle/windows-shutdown-hook.mjs"), "utf8");
  assert.doesNotMatch(hook, /process\.emit\s*\(|process\.kill\s*\(|process\.exit\s*\(/);
});
test("Windows launch jobs recheck admission and QS uses the configured API port", () => {
  const source = fs.readFileSync(path.join(here, "start-windows.ps1"), "utf8");
  assert.equal([...source.matchAll(/if \(-not \(Test-ManagedJobAdmission\)\)/g)].length, 9);
  assert.match(source, /--verify[\s\S]*MANAGED_FRONTEND_NOT_PREPARED/);
  const frontend = source.split("$gqsJob = Start-Job")[1].split("# ── Common installation")[0];
  assert.match(frontend, /\$env:HUB_API_PORT = \$apiPort/);
  assert.match(frontend, /managed-frontend\.mjs/);
  assert.match(frontend, /-ArgumentList \$RepoRoot, \$GuardianPort, \$EnvFile, \$ApiPort/);
  const module = fs.readFileSync(path.join(here, "lifecycle/windows-job-admission.ps1"), "utf8");
  assert.match(module, /ReparsePoint/);
  assert.match(module, /STOP_MARKER_BINDING_CHANGED/);
});
test("native PowerShell job admission honors stop and preserves foreign markers",
  { skip: process.platform !== "win32" }, () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "gp admission spaces "));
    try {
      const result = spawnSync(powershell(), [
        "-NoProfile", "-NonInteractive", "-File",
        path.join(here, "test-windows-job-admission.ps1"), "-FixtureDirectory", directory,
      ], {
        env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: directory, TMP: directory },
        encoding: "utf8", timeout: 15000, windowsHide: true,
      });
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /WINDOWS_JOB_ADMISSION_CHECKS_PASSED/);
    } finally { fs.rmSync(directory, { recursive: true, force: true }); }
  });
test("a changed or symlink stop marker is refused without overwriting its target", () => {
  const f = fixture();
  try {
    const marker = path.join(f.root, "marker");
    requestStop(marker, "session-a");
    requestStop(marker, "session-a");
    assert.throws(() => requestStop(marker, "session-b"), /BINDING_CHANGED/);
    fs.unlinkSync(marker);
    fs.symlinkSync(path.join(f.root, "private-data"), marker);
    assert.throws(() => requestStop(marker, "session-a"), /UNSAFE_CONTROL_PATH/);
    assert.equal(fs.readFileSync(path.join(f.root, "private-data"), "utf8"), "keep customer records and keys");
  } finally { f.cleanup(); }
});
test("ownership uses birth, executable, ancestry and user, not name or port", () => {
  const leader = { pid: 100, ppid: 1, sid: "owner", birth: "2026-01-01T00:00:00Z", executable: "node.exe" };
  const child = { ...leader, pid: 101, ppid: 100, birth: "2026-01-01T00:00:01Z" };
  const snapshot = { sid: "owner", rows: [leader, child], listeners: [{ port: 8080, pid: 101 }] };
  assert.equal(tree(snapshot, leader).size, 2);
  assertListeners(snapshot, [8080], tree(snapshot, leader));
  assert.throws(() => assertListeners(snapshot, [8080]), /UNOWNED/);
  assert.equal(same(leader, { ...leader, birth: child.birth }), false);
  assert.throws(() => tree({ ...snapshot, rows: [leader, { ...child, sid: "other" }] }, leader), /IDENTITY/);
  assert.throws(() => tree({ ...snapshot, rows: [leader, { ...child, birth: "2025-01-01T00:00:00Z" }] }, leader), /IDENTITY/);
});
test("only the exact reaped inspector is excluded, never another application or listener", () => {
  const owner = { pid: 100, ppid: 1, sid: "owner", birth: "2026-01-01T00:00:00Z", executable: "node.exe" };
  const helper = { ...owner, pid: 101, ppid: 100, executable: "C:\\Windows\\powershell.exe" };
  const app = { ...helper, pid: 102 };
  const expected = { pid: 101, parentPid: 100, executable: helper.executable };
  const snapshot = { sid: "owner", rows: [owner, helper, app], listeners: [{ port: 8080, pid: app.pid }] };
  const result = withoutInspector(snapshot, expected);
  assert.equal(tree(result, owner).size, 2);
  assert.ok(result.rows.includes(app)); // Another PowerShell remains an owned child.
  assertListeners(result, [8080], tree(result, owner));
  assert.throws(() => withoutInspector(snapshot, { ...expected, parentPid: 999 }), /IDENTITY/);
  assert.throws(() => withoutInspector({ ...snapshot, listeners: [{ port: 8080, pid: helper.pid }] }, expected), /ACTIVITY/);
  assert.throws(() => withoutInspector({ ...snapshot, rows: [...snapshot.rows, { ...app, pid: 103, ppid: helper.pid }] }, expected), /ACTIVITY/);
  assert.equal(tree(withoutInspector({ ...snapshot, rows: [owner, helper], listeners: [] }, expected), owner).size, 1);
});
test("absent session or occupied listeners never become a false stopped/uninstalled result", async () => {
  const f = fixture();
  try {
    const snapshot = { rows: [], listeners: [], sid: "owner" };
    assert.equal((await request(f.root, { action: "status" }, () => snapshot)).status, "NO_MANAGED_SESSION");
    await assert.rejects(request(f.root, { action: "uninstall", apply: true }, () => snapshot), /NO_MANAGED_SESSION/);
    await assert.rejects(request(f.root, { action: "status" }, () => ({ ...snapshot, listeners: [{ port: 38122, pid: 777 }] })), /UNOWNED/);
  } finally { f.cleanup(); }
});
test("offline help opens only its retained verified local file", async () => {
  const f = fixture();
  try {
    install(f.root, f.opts, { folders: f.folders });
    let opened;
    await open(f.root, "help", target => { opened = target; });
    assert.ok(opened.startsWith("file:"));
    fs.appendFileSync(path.join(f.root, ".guardian-posse/operator/manual.html"), "changed");
    await assert.rejects(open(f.root, "help", () => assert.fail()), /MANUAL_OR_ICON_CHANGED/);
  } finally { f.cleanup(); }
});
test("product entry refuses a later cross-origin redirect and an unavailable model surface", async () => {
  const f = fixture();
  const server = http.createServer((req, res) => {
    if (req.url === "/") { res.writeHead(302, { Location: "/second" }); res.end(); }
    else if (req.url === "/second") { res.writeHead(302, { Location: "https://example.com/" }); res.end(); }
    else { res.writeHead(503); res.end(); }
  });
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const port = server.address().port;
    fs.writeFileSync(path.join(f.root, ".env.offline"), `PORT=38121\nGUARDIAN_PORT=${port}\nNUCLEUS_ENCODER_PORT=38123\nNUCLEUS_DECODER_PORT=38124\n`);
    install(f.root, { ...f.opts, url: `http://127.0.0.1:${port}/`, apps: [`spiderclaw=http://127.0.0.1:${port}/missing`] }, { folders: f.folders });
    await assert.rejects(open(f.root, "hub", () => assert.fail()), /OUTSIDE_CUSTODY/);
    await assert.rejects(open(f.root, "spiderclaw", () => assert.fail()), /NOT_AVAILABLE/);
  } finally { server.closeAllConnections(); server.close(); f.cleanup(); }
});
function linuxProbe() {
  const rows = [];
  for (const name of fs.readdirSync("/proc").filter(n => /^\d+$/.test(n))) {
    try {
      const stat = fs.readFileSync(`/proc/${name}/stat`, "utf8");
      const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
      rows.push({ pid: +name, ppid: +fields[1], sid: String(fs.statSync(`/proc/${name}`).uid),
        birth: new Date(+fields[19] * 10).toISOString(), executable: fs.readlinkSync(`/proc/${name}/exe`) });
    } catch {}
  }
  return { rows, sid: String(process.getuid()), listeners: [] };
}
function probeWithInspector() {
  const snapshot = linuxProbe();
  let helperPid = 2000000000;
  while (snapshot.rows.some(row => row.pid === helperPid)) helperPid--;
  const helper = { pid: helperPid, ppid: process.pid, sid: snapshot.sid,
    birth: new Date().toISOString(), executable: "C:\\Windows\\powershell.exe" };
  return withoutInspector({ ...snapshot, rows: [...snapshot.rows, helper] },
    { pid: helperPid, parentPid: process.pid, executable: helper.executable });
}
const cooperativeListener = `
const server = require('net').createServer(s=>s.end('ok'));
globalThis[Symbol.for('guardian-posse.application-shutdown.v1')] =
  () => new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
server.listen(0,'127.0.0.1',()=>console.log('ready'));
`;
async function rpc(pipe, message) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(pipe);
    let text = "";
    socket.on("error", reject); socket.on("connect", () => socket.write(JSON.stringify(message) + "\n"));
    socket.on("data", chunk => { text += chunk; if (text.includes("\n")) { socket.destroy(); resolve(JSON.parse(text.split("\n")[0])); } });
  });
}
test("inspector-aware broker stops, restarts and deactivates a real fixture without losing data", { skip: process.platform !== "linux" }, async () => {
  const f = fixture(); let child, control;
  const pipe = path.join(os.tmpdir(), `gp-control-${process.pid}-${Date.now()}.sock`);
  try {
    control = await serve(f.root, {}, { probe: probeWithInspector, protect: () => {}, pipe, stopMs: 4000,
      launch: environment => {
        child = spawn(process.execPath, ["-e", cooperativeListener],
          { env: environment, stdio: ["ignore", "pipe", "pipe"] });
        return child;
      } });
    await new Promise((resolve, reject) => { child.stdout.once("data", resolve); child.once("error", reject); });
    await new Promise(r => setTimeout(r, 200));
    await assert.rejects(serve(f.root, {}, { probe: linuxProbe, protect: () => {} }), /SESSION_EXISTS/);
    assert.equal((await rpc(pipe, { action: "stop", apply: true, token: "wrong" })).status, "DENIED");
    const token = control.record.token;
    assert.equal((await rpc(pipe, { action: "stop", token })).status, "PREVIEW");
    const result = await rpc(pipe, { action: "stop", token, apply: true, confirmNoActiveWork: true });
    assert.equal(result.status, "STOPPED");
    assert.equal(child.exitCode, 0);
    assert.ok(!fs.existsSync(path.join(control.directory, "active.json")));
    assert.equal(fs.readFileSync(path.join(f.root, "private-data"), "utf8"), "keep customer records and keys");
    // Same installation can restart after a witnessed stop. The second session
    // proves deactivation also reaches its postcondition with helper snapshots.
    const secondPipe = pipe + "-again";
    control = await serve(f.root, {}, { probe: probeWithInspector, protect: () => {}, pipe: secondPipe, stopMs: 4000,
      launch: environment => {
        child = spawn(process.execPath, ["-e", cooperativeListener],
          { env: environment, stdio: ["ignore", "pipe", "pipe"] });
        return child;
      } });
    await new Promise((resolve, reject) => { child.stdout.once("data", resolve); child.once("error", reject); });
    await new Promise(resolve => setTimeout(resolve, 100));
    const deactivated = await rpc(secondPipe, { action: "uninstall", token: control.record.token, apply: true,
      confirmNoActiveWork: true, confirmUninstall: true });
    assert.equal(deactivated.status, "DEACTIVATED_DATA_PRESERVED");
    assert.ok(!fs.existsSync(path.join(control.directory, "active.json")));
    assert.equal(fs.readFileSync(path.join(f.root, "private-data"), "utf8"), "keep customer records and keys");
  } finally {
    // Test fixture only; production controllers never have this fallback.
    if (child && child.exitCode === null) child.kill("SIGKILL");
    control?.server.close();
    f.cleanup();
  }
});
test("source packaging keeps manual generation mandatory and native stop has no force fallback", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(here, "../../desktop/lsoa-agent/package.json")));
  for (const key of ["dist:mac", "dist:linux:x64", "dist:linux:arm64", "dist:win:x64"])
    assert.match(pkg.scripts[key], /^pnpm run prepare:operator-manual(?::win)? &&/);
  const control = fs.readFileSync(path.join(here, "windows-hub-control.mjs"), "utf8");
  assert.doesNotMatch(control, /(?:process|child)\.kill\(|taskkill|Stop-Process/);
  assert.match(control, /COOPERATIVE_STOP_INCOMPLETE_NO_FORCE_USED/);
});
test("unresponsive fixture remains incomplete without force; startup lease and data remain", { skip: process.platform !== "linux" }, async () => {
  const f = fixture(); let child, control;
  const pipe = path.join(os.tmpdir(), `gp-hung-${process.pid}-${Date.now()}.sock`);
  try {
    control = await serve(f.root, {}, { probe: linuxProbe, protect: () => {}, pipe, stopMs: 500,
      launch: environment => {
        child = spawn(process.execPath, ["-e", "setInterval(()=>{},100); console.log('ready')"],
          { env: environment, stdio: ["ignore", "pipe", "pipe"] });
        return child;
      } });
    await new Promise(resolve => child.stdout.once("data", resolve));
    await new Promise(resolve => setTimeout(resolve, 100));
    const result = await rpc(pipe, { action: "uninstall", token: control.record.token, apply: true,
      confirmNoActiveWork: true, confirmUninstall: true });
    assert.equal(result.status, "REFUSED_OR_INCOMPLETE");
    assert.match(result.code, /INCOMPLETE_NO_FORCE/);
    assert.equal(child.exitCode, null);
    assert.ok(fs.existsSync(path.join(control.directory, "active.json")));
    assert.ok(fs.existsSync(path.join(f.root, "private-data")));
  } finally {
    if (child && child.exitCode === null) {
      const ended = new Promise(resolve => child.once("exit", resolve));
      child.kill("SIGKILL"); // Isolated disposable fixture only.
      await ended;
    }
    control?.server.close();
    f.cleanup();
  }
});
