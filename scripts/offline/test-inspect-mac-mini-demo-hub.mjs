import test from "node:test";
import assert from "node:assert/strict";
import { inspectMini } from "./inspect-mac-mini-demo-hub.mjs";

test("cloud observations never become hardware evidence or execute Mac probes", () => {
  const r = inspectMini({ platform: "linux", arch: "arm64", run: () => { throw new Error("must not run"); } });
  assert.equal(r.productionReady, false);
  assert.equal(r.memoryGiB, null);
  assert.equal(r.status, "NOT_READY");
});
test("Mac inspection is bounded and read-only; preserves Edge and gateway observations", () => {
  const commands = [];
  const r = inspectMini({ platform: "darwin", arch: "arm64", run: (cmd, args, opts) => {
    commands.push([cmd, args]);
    assert.equal(opts.timeout, 5000);
    let stdout = "";
    if (args.includes("hw.memsize")) stdout = "25769803776\n";
    if (args.includes("machdep.cpu.brand_string")) stdout = "Apple M4\n";
    if (cmd.endsWith("launchctl")) stdout = "PID Status Label\n42 0 com.guardianposse.edge\n";
    if (cmd.endsWith("lsof")) stdout = "p42\ncnginx\nn127.0.0.1:8080\n";
    return { status: 0, stdout };
  }});
  assert.equal(r.memoryGiB, 24);
  assert.equal(r.proposedModel, "llama3.1:8b");
  assert.deepEqual(r.gpSupervisors, ["com.guardianposse.edge"]);
  assert.deepEqual(r.listeners, [{ command: "nginx", port: 8080 }]);
  assert.equal(r.productionReady, false);
  assert.equal(commands.length, 4);
  assert.ok(!JSON.stringify(r).includes("127.0.0.1"));
});
test("failed probes stay unknown", () => {
  const r = inspectMini({ platform: "darwin", arch: "arm64", run: () => ({ status: 1, stdout: "" }) });
  assert.equal(r.memoryGiB, null);
  assert.ok(r.blockers.some(b => b.includes("Listener probe unavailable")));
});
test("Rosetta and low-memory targets are explicit", () => {
  assert.equal(inspectMini({ platform: "darwin", arch: "x64" }).memoryGiB, null);
  const r = inspectMini({ platform: "darwin", arch: "arm64", run: () => ({ status: 0, stdout: "8589934592\n" }) });
  assert.equal(r.proposedModel, "llama3.2:3b");
  assert.equal(r.productionReady, false);
});
