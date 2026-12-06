import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { independentImportSmoke, partitionFiles, verifyCoverage, orderedLanes, runReleaseTests } from "./run-api-release-tests.mjs";
const pure = `import {describe,it,expect} from "vitest";
describe("sample module integrity",()=>{it("exports",async()=>{
const mod=await import("./sample.js");expect(typeof mod.default).toBe("function");
});});`;
test("only exact import-and-assert templates enter concurrent lanes", () => {
  assert.equal(independentImportSmoke("sample.smoke.test.ts", pure), true);
  assert.equal(independentImportSmoke("sample.test.ts", pure), false);
  for (const body of ["writeFileSync('archive','changed');", "await mod.execute();", "process.env.KEY='changed';", "vi.mock('fs');"])
    assert.equal(independentImportSmoke("sample.smoke.test.ts", pure.replace("expect(typeof", body + "expect(typeof")), false);
  assert.equal(independentImportSmoke("other.smoke.test.ts", pure), false);
  assert.equal(independentImportSmoke("sample.smoke.test.ts", pure.replace('expect(typeof mod.default).toBe("function");',
    'expect(typeof mod).toBe("object");expect(Object.keys(mod).length).toBeGreaterThan(0);')), true);
  assert.equal(independentImportSmoke("sample.smoke.test.ts", pure.replace('expect(typeof mod.default).toBe("function");',
    'const router=mod.default??mod[Object.keys(mod).find(k=>typeof mod[k]==="function")??""];expect(router).toBeDefined();expect(typeof router).toBe("function");')), true);
});
test("each discovered file is assigned once and unknown test bodies stay serial", () => {
  const files = ["/tmp/sample.smoke.test.ts", "/tmp/other.test.ts", "/another/sample.smoke.test.ts"];
  const result = partitionFiles(files, file => file.endsWith(".smoke.test.ts") ? pure : "test('mutation',()=>{});");
  assert.equal(result.importsA.length, 1); assert.equal(result.importsB.length, 1);
  assert.deepEqual(result.serial, ["/tmp/other.test.ts"]);
  assert.deepEqual(Object.values(result).flat().sort(), files.sort());
  assert.throws(() => partitionFiles([]));
  assert.throws(() => partitionFiles(["a", "a"]));
});
const report = files => ({ testResults: files.map(name => ({ name, assertionResults: [{}] })),
  numPassedTests: files.length, numFailedTests: 0, numPendingTests: 0 });
test("full coverage requires every discovered test file exactly once", () => {
  assert.deepEqual(verifyCoverage(["/a", "/b"], [report(["/a"]), report(["/b"])]),
    { files: 2, passed: 2, failed: 0, pending: 0 });
  assert.throws(() => verifyCoverage(["/a", "/b"], [report(["/a"])]), /missing/);
  assert.throws(() => verifyCoverage(["/a"], [report(["/a"]), report(["/a"])]), /more than once/);
  assert.throws(() => verifyCoverage(["/a"], [report(["/a", "/b"])]), /unexpected/);
  assert.throws(() => verifyCoverage(["/a"], [{ testResults: [{ name: "/a", assertionResults: [] }] }]), /No assertions/);
});
test("failed and pending assertions remain explicit in the summary", () => {
  const failure = { ...report(["/a"]), numPassedTests: 1, numFailedTests: 2, numPendingTests: 3 };
  assert.deepEqual(verifyCoverage(["/a"], [failure]), { files: 1, passed: 1, failed: 2, pending: 3 });
});
test("serial mutation checks start only after both independent import lanes finish", async () => {
  const events = [], releases = [];
  const pending = orderedLanes({ importsA: ["a"], importsB: ["b"], serial: ["c"] }, async name => {
    events.push(`start:${name}`);
    if (name !== "serial") await new Promise(resolve => releases.push(resolve));
    events.push(`end:${name}`);
    return { name, code: name === "imports-a" ? 17 : 0 };
  });
  assert.deepEqual(events, ["start:imports-a", "start:imports-b"]);
  releases[0](); await Promise.resolve();
  assert.equal(events.includes("start:serial"), false);
  releases[1]();
  const results = await pending;
  assert.equal(results.length, 3);
  assert.equal(results[0].code, 17, "failure is retained, never converted into a pass");
  assert.ok(events.indexOf("start:serial") > events.indexOf("end:imports-a"));
  assert.ok(events.indexOf("start:serial") > events.indexOf("end:imports-b"));
});
test("cancellation never starts the remaining serial lane", async () => {
  const names = [];
  await assert.rejects(orderedLanes({ importsA: [], importsB: [], serial: ["c"] }, async name => {
    names.push(name); return null;
  }, () => true), /cancelled/);
  assert.deepEqual(names, ["imports-a", "imports-b"]);
});

function coordinatorFixture(t, waitForSignal = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "api-release-coordinator-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const api = path.join(root, "artifacts/api-server"), bin = path.join(root, "bin"), trace = path.join(root, "trace");
  for (const folder of [path.join(api, "src/a"), path.join(api, "src/b"), path.join(api, "scripts"), bin])
    fs.mkdirSync(folder, { recursive: true });
  const files = [path.join(api, "src/a/sample.smoke.test.ts"), path.join(api, "src/b/sample.smoke.test.ts"), path.join(api, "src/serial.test.ts")];
  for (const file of files) fs.writeFileSync(file, file.endsWith(".smoke.test.ts") ? pure : "unknown mutation-sensitive test");
  fs.writeFileSync(path.join(bin, "pnpm"), `#!${process.execPath}\nconsole.log(${JSON.stringify(JSON.stringify(files.map(file => ({ file }))))});\n`, { mode: 0o700 });
  const fake = path.join(root, "synthetic-lane.mjs");
  fs.writeFileSync(fake, `import fs from 'node:fs'; import path from 'node:path';
const args=process.argv.slice(2), out=args.find(a=>a.startsWith('--outputFile=')).slice('--outputFile='.length);
const name=path.basename(out,'.json'), trace=${JSON.stringify(trace)};
fs.appendFileSync(trace,'start:'+name+'\\n');
if (${waitForSignal}) {
  process.once('SIGTERM',()=>{fs.appendFileSync(trace,'stopped:'+name+'\\n');process.exit(143);});
  setInterval(()=>{},1000);
} else {
  await new Promise(r=>setTimeout(r,50));
  const files=args.filter(a=>a.endsWith('.test.ts'));
  fs.writeFileSync(out,JSON.stringify({success:true,numPassedTests:files.length,numFailedTests:0,numPendingTests:0,
    testResults:files.map(name=>({name,assertionResults:[{status:'passed'}]}))}));
  fs.appendFileSync(trace,'end:'+name+'\\n');
}\n`);
  fs.writeFileSync(path.join(api, "scripts/test-with-ephemeral-db.sh"), `#!/usr/bin/env bash\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(fake)} "$@"\n`);
  return { root, api, bin, trace, files };
}
test("synthetic coordinator exercises real discovery, process invocation, reports and exhaustive coverage", async t => {
  const f = coordinatorFixture(t), previous = process.env.PATH;
  process.env.PATH = `${f.bin}:${previous}`;
  try {
    const summary = await runReleaseTests(f.api);
    assert.equal(summary.ok, true); assert.equal(summary.files, 3);
    const events = fs.readFileSync(f.trace, "utf8").trim().split("\n");
    assert.ok(events.indexOf("start:serial") > events.indexOf("end:imports-a"));
    assert.ok(events.indexOf("start:serial") > events.indexOf("end:imports-b"));
  } finally { process.env.PATH = previous; }
});
test("coordinator forwards cancellation to both owned process groups and never starts serial checks", { timeout: 12000 }, async t => {
  const f = coordinatorFixture(t, true);
  const cli = path.join(f.api, "scripts/run-api-release-tests.mjs");
  fs.copyFileSync(new URL("./run-api-release-tests.mjs", import.meta.url), cli);
  const child = spawn(process.execPath, [cli], { env: { ...process.env, PATH: `${f.bin}:${process.env.PATH}` }, stdio: "ignore" });
  t.after(() => { try { child.kill("SIGTERM"); } catch { /* already exited */ } });
  const exit = new Promise(resolve => child.once("close", (code, signal) => resolve({ code, signal })));
  let started = false;
  for (let i = 0; i < 400; i++) {
    const trace = fs.existsSync(f.trace) ? fs.readFileSync(f.trace, "utf8") : "";
    if (trace.includes("start:imports-a") && trace.includes("start:imports-b")) { started = true; break; }
    await delay(10);
  }
  assert.equal(started, true, "both synthetic lanes must have started");
  child.kill("SIGTERM");
  assert.deepEqual(await exit, { code: 143, signal: null });
  const events = fs.readFileSync(f.trace, "utf8");
  assert.match(events, /stopped:imports-a/); assert.match(events, /stopped:imports-b/);
  assert.equal(events.includes("start:serial"), false);
});
