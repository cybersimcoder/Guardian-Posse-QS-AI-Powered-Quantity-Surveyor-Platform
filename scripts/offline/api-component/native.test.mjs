import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { nativeAdapter, processRows, stopGroup, hash, verifyDescriptor, sourceDigest, members, safePath } from "./native.mjs";

const directories = [], children = [];
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
// This container's filesystem root is 01777. Model a protected OS root only
// for these synthetic path fixtures; do not relax the native CLI/path guard.
const validatePath = (file, kind) => safePath(file, kind, { lstat: selected => {
  const stat = fs.lstatSync(selected);
  return selected === path.parse(selected).root ? { ...stat, mode: stat.mode & ~0o022,
    isSymbolicLink: () => stat.isSymbolicLink() } : stat;
} });
afterEach(async () => {
  for (const child of children.splice(0)) {
    try {
      const group = members(child.identity.pid);
      if (group.length) process.kill(-child.identity.pid, "SIGKILL");
      for (let i = 0; i < 50 && members(child.identity.pid).length; i++) await pause(20);
    } catch (e) { if (e.code !== "ESRCH") throw e; }
  }
  for (const directory of directories.splice(0)) fs.rmSync(directory, { recursive: true, force: true });
});
function fixture(program = 'setInterval(()=>{},1000);') {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.homedir(), ".gp-api-component-test-")));
  directories.push(root);
  const api = path.join(root, "artifacts/api-server");
  fs.mkdirSync(path.join(api, "dist"), { recursive: true, mode: 0o700 });
  fs.mkdirSync(path.join(api, "src"), { mode: 0o700 });
  fs.mkdirSync(path.join(root, "lib"), { mode: 0o700 });
  fs.writeFileSync(path.join(api, "src/index.ts"), "export {};\n");
  fs.writeFileSync(path.join(api, "package.json"), "{}\n");
  fs.writeFileSync(path.join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
  const entry = path.join(api, "dist/index.mjs");
  fs.writeFileSync(entry, program);
  const descriptor = { kind: "compiled", entry, sha256: hash(fs.readFileSync(entry)) };
  const adapter = nativeAdapter({ root, port: 1, record: async () => {}, validatePath });
  return { root, api, entry, descriptor, adapter };
}

test("real isolated child restart confirms process-group exit rather than relying on close", async () => {
  const f = fixture();
  const child = await f.adapter.launch(f.descriptor); children.push(child);
  assert.equal(child.identity.pgid, child.identity.pid);
  assert.notEqual(child.identity.pgid, processRows().find(row => row.pid === process.pid).pgid);
  await stopGroup(child);
  assert.equal(members(child.identity.pid).length, 0);
});
test("a real orphaned API-group member prevents a false stopped verdict", async () => {
  const f = fixture();
  const ready = path.join(f.root, "helper-ready");
  fs.writeFileSync(f.entry, `import {spawn} from "node:child_process";
spawn(process.execPath,["-e",${JSON.stringify(`require("fs").writeFileSync(${JSON.stringify(ready)},"ready");process.on("SIGTERM",()=>{});setInterval(()=>{},1000);`)}],{stdio:"ignore"});
setInterval(()=>{},1000);`);
  f.descriptor.sha256 = hash(fs.readFileSync(f.entry));
  const child = await f.adapter.launch(f.descriptor); children.push(child);
  for (let i = 0; i < 100 && !fs.existsSync(ready); i++) await pause(20);
  assert(fs.existsSync(ready));
  await assert.rejects(stopGroup(child, { timeoutMs: 200 }), /API_GROUP_STOP_NOT_VERIFIED/);
  assert(members(child.identity.pid).length > 0);
});
test("PID reuse, foreign membership, and a shared group refuse all signalling", async () => {
  const birth = "Fri Nov 6 12:00:00 2026", uid = process.getuid();
  const identity = { pid: 9000001, pgid: 9000001, birth, uid, state: "S" };
  let signals = 0;
  for (const row of [{ ...identity, birth: "different" }, { ...identity, uid: uid + 1 }]) {
    await assert.rejects(stopGroup({ identity }, { rows: () => [row], signal: () => signals++ }));
  }
  await assert.rejects(stopGroup({ identity: { ...identity, pgid: 77 } },
    { rows: () => [identity], signal: () => signals++ }), /ISOLATION/);
  assert.equal(signals, 0);
});
test("group change just before signalling is denied", async () => {
  const uid = process.getuid(), birth = "fixture";
  const identity = { pid: 9000001, pgid: 9000001, birth, uid, state: "S" };
  let reads = 0, signals = 0;
  await assert.rejects(stopGroup({ identity }, { signal: () => signals++,
    rows: () => ++reads === 1 ? [identity] : [identity, { ...identity, pid: 9000002 }] }), /GROUP_CHANGED/);
  assert.equal(signals, 0);
});
test("scheduler state and enumeration order changes preserve verified group identity", async () => {
  const uid = process.getuid(), birth = "fixture";
  const identity = { pid: 9000001, pgid: 9000001, birth, uid, state: "R" };
  const helper = { ...identity, pid: 9000002, state: "Sl" };
  let reads = 0;
  const signals = [];
  await stopGroup({ identity }, {
    rows: () => ++reads === 1 ? [identity, helper] :
      reads === 2 ? [{ ...helper, state: "R" }, { ...identity, state: "Sl" }] : [],
    signal: (...args) => signals.push(args),
  });
  assert.deepEqual(signals, [[-identity.pid, "SIGTERM"]]);
});
test("last-moment birth changes still refuse all signalling", async () => {
  const uid = process.getuid(), birth = "fixture";
  const identity = { pid: 9000001, pgid: 9000001, birth, uid, state: "S" };
  let reads = 0, signals = 0;
  await assert.rejects(stopGroup({ identity }, {
    rows: () => ++reads === 1 ? [identity] : [{ ...identity, birth: "reused" }],
    signal: () => signals++,
  }), /API_GROUP_CHANGED_BEFORE_SIGNAL/);
  assert.equal(signals, 0);
});
test("an unobserved leaderless group is not adopted through a reused numeric group ID", async () => {
  const uid = process.getuid(), birth = "original";
  const identity = { pid: 9000001, pgid: 9000001, birth, uid, state: "S" };
  let signals = 0;
  await assert.rejects(stopGroup({ identity }, { signal: () => signals++,
    rows: () => [{ ...identity, pid: 9000002, birth: "unrelated" }] }), /CONTINUITY_NOT_VERIFIED/);
  assert.equal(signals, 0);
});
test("real loopback health is insufficient unless the listener belongs to the API group", async () => {
  const f = fixture();
  const ready = path.join(f.root, "http-port");
  fs.writeFileSync(f.entry, `import http from "node:http";import fs from "node:fs";
const server=http.createServer((req,res)=>{res.setHeader("content-type","application/json");res.end('{"ok":true}');});
server.listen(0,"127.0.0.1",()=>fs.writeFileSync(${JSON.stringify(ready)},String(server.address().port)));`);
  f.descriptor.sha256 = hash(fs.readFileSync(f.entry));
  const child = await f.adapter.launch(f.descriptor); children.push(child);
  for (let i = 0; i < 100 && !fs.existsSync(ready); i++) await pause(20);
  assert(fs.existsSync(ready));
  const port = Number(fs.readFileSync(ready, "utf8"));
  // HTTP and process groups are real; listener discovery is injected here
  // because this source test is not a Darwin lsof qualification.
  const healthy = nativeAdapter({ root: f.root, port, listeners: () => [child.identity.pid], healthTimeoutMs: 300 });
  assert.equal(await healthy.healthy(child), true);
  const foreign = nativeAdapter({ root: f.root, port, listeners: () => [process.pid], healthTimeoutMs: 150 });
  assert.equal(await foreign.healthy(child), false);
});
test("compiled-byte changes, links, extra descriptor fields and source changes are rejected", () => {
  const f = fixture();
  verifyDescriptor(f.root, f.descriptor, validatePath);
  assert.throws(() => verifyDescriptor(f.root, { ...f.descriptor,
    entry: "relative/artifacts/api-server/dist/index.mjs" }, validatePath), /PINNED_COMPILED_API_REQUIRED/);
  assert.throws(() => verifyDescriptor(f.root, { ...f.descriptor, env: {} }, validatePath), /UNKNOWN_API_DESCRIPTOR/);
  fs.appendFileSync(f.entry, "\n// changed");
  assert.throws(() => verifyDescriptor(f.root, f.descriptor, validatePath), /COMPILED_API_BYTES_CHANGED/);
  const link = path.join(f.root, "linked");
  fs.symlinkSync(path.dirname(f.entry), link);
  assert.throws(() => verifyDescriptor(f.root, { ...f.descriptor,
    entry: path.join(link, "index.mjs") }, validatePath), /PINNED_COMPILED_API_REQUIRED/);
  const source = { kind: "source", digest: sourceDigest(f.root, validatePath) };
  verifyDescriptor(f.root, source, validatePath);
  fs.appendFileSync(path.join(f.api, "src/index.ts"), "// changed");
  assert.throws(() => verifyDescriptor(f.root, source, validatePath), /ORIGINAL_API_SOURCE_CHANGED/);
});
test("native CLI refuses this Linux source-test host without starting or changing services", {
  skip: process.platform === "darwin",
}, () => {
  const cli = fileURLToPath(new URL("../api-component-control.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [cli, "status", "--root", process.cwd()],
    { encoding: "utf8", timeout: 5000 });
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).error, "NATIVE_MAC_NODE22_USER_REQUIRED");
});
test("Hub integration remains opt-in, keeps existing API branches and uses the tracked API slot", () => {
  const file = fileURLToPath(new URL("../start.sh", import.meta.url));
  const source = fs.readFileSync(file, "utf8");
  const start = source.indexOf('if [ "${GP_API_COMPONENT_CONTROL:-0}" = "1" ]; then');
  const end = source.indexOf("API_PID=$!", start);
  assert(start > 0 && end > start);
  const section = source.slice(start, end);
  assert.match(section, /start_logged api-server/);
  assert.match(section, /api-component-supervisor\.mjs/);
  assert.match(section, /elif \[ -n "\$\{SOVEREIGN_RUNTIME_ENTRYPOINT:-\}" \]/);
  assert.match(section, /pnpm --filter @workspace\/api-server run dev/);
  assert.match(source, /_SERVICE_PIDS=\("\$API_PID" "\$ENCODER_PID" "\$DECODER_PID" "\$WEB_PID"\)/);
});
