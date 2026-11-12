"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { inspectBuildToolPresence } = require("./mac-build-tool-presence-readonly.cjs");
function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-tool-presence-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  return { home, host: { platform: "darwin", arch: "arm64", node: 22, uid: process.getuid() },
    write(relative, value) {
      const p = path.join(home, relative); fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, value);
    } };
}
test("missing expected private manager is distinct from cached candidate metadata, with no execution", t => {
  const f = fixture(t);
  f.write(".cache/node/corepack/v1/pnpm/10.26.1/package.json", JSON.stringify({
    name: "pnpm", version: "10.26.1", privateMarker: "NEVER_PRINT_THIS" }));
  f.write(".cache/node/corepack/v1/pnpm/10.26.1/bin/pnpm.cjs", "throw Error('NEVER_EXECUTE');");
  const r = inspectBuildToolPresence(f);
  assert.equal(r.tools[0].directory, "MISSING");
  assert.equal(r.tools[1].pnpm10261Metadata, true);
  assert.equal(r.tools[1].qualification, "NOT_EXECUTED_OR_VERIFIED");
  assert.equal(r.writes, false); assert.equal(r.toolsExecuted, false);
  assert.ok(!JSON.stringify(r).includes("NEVER_PRINT")); assert.ok(!JSON.stringify(r).includes(f.home));
});
test("linked cache parents are not followed and occupied source is not changed", t => {
  const f = fixture(t);
  fs.symlinkSync("/does-not-exist", path.join(f.home, ".cache"));
  f.write("GuardianPosseHub-twelve-ccbab141b6e1-review/KEEP", "keep");
  const r = inspectBuildToolPresence(f);
  assert.equal(r.tools[1].directory, "LINK_NOT_FOLLOWED");
  assert.equal(r.sourceDirectory, "PRESENT");
  assert.equal(fs.readFileSync(path.join(f.home, "GuardianPosseHub-twelve-ccbab141b6e1-review/KEEP"), "utf8"), "keep");
});
test("unsupported host refuses before any filesystem access, including actual delivered stdin", () => {
  const io = { lstatSync() { throw Error("MUST_NOT_READ"); } };
  assert.equal(inspectBuildToolPresence({ host: { platform: "linux" }, io }).reason, "NATIVE_MAC_NODE22_USER_REQUIRED");
  const result = require("node:child_process").spawnSync(process.execPath, ["--input-type=commonjs"], {
    input: `console.log(JSON.stringify((${inspectBuildToolPresence.toString()})()));`,
    encoding: "utf8", timeout: 10000,
  });
  assert.equal(result.status, 0);
  assert.equal(JSON.parse(result.stdout).toolsExecuted, false);
  assert.equal(result.stderr, "");
});
test("self-contained delivery returns the same bounded metadata through simulated Mac defaults", t => {
  const f = fixture(t), output = [];
  const command = `console.log(JSON.stringify((${inspectBuildToolPresence.toString()})()));`;
  require("node:vm").runInNewContext(command, { require,
    process: { env: { HOME: f.home }, platform: "darwin", arch: "arm64",
      versions: { node: "22.23.1" }, getuid: () => f.host.uid },
    console: { log: s => output.push(s) },
  }, { timeout: 10000 });
  assert.equal(output.length, 1);
  assert.deepEqual(JSON.parse(output[0]), inspectBuildToolPresence(f));
  assert.deepEqual(fs.readdirSync(f.home), []);
});
