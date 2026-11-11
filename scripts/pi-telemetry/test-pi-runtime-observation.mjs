import assert from "node:assert/strict";
import test from "node:test";
import { collectPiRuntime } from "./observe-pi-runtime.mjs";

test("both Pi roles use only bounded metadata reads and mask home usernames", () => {
  for (const role of ["pi1", "pi2"]) {
    const calls = [];
    const report = collectPiRuntime(role, {
      run(file, args) {
        calls.push({ file, args });
        if (file === "readlink") return { ok: false, text: "" };
        return { ok: true, text: "MainPID=42\nWorkingDirectory=/home/private-user/.guardian-posse/pi1\nActiveState=active\nEnvironment=DO_NOT_EMIT\nExecStart=DO_NOT_EMIT\n" };
      },
      present: () => "unavailable",
    });
    const json = JSON.stringify(report);
    assert.equal(report.roleDeclaredByOperator, role);
    assert.equal(report.status, "NOT_READY");
    assert.equal(report.signature, "NOT_PROVIDED");
    assert.ok(!json.includes("private-user") && !json.includes("DO_NOT_EMIT"));
    assert.ok(json.includes("$USER_HOME"));
    assert.ok(calls.every(c => c.file === "readlink" ||
      (c.file === "systemctl" && c.args.includes("show") &&
       !c.args.some(a => /ExecStart|Environment/.test(a)))));
  }
});
test("unavailable services do not become inactive or absent claims", () => {
  const report = collectPiRuntime("pi2", {
    run: () => ({ ok: false, text: "ActiveState=active" }), present: () => "not_observed",
  });
  assert.ok(report.services.every(s => s.query === "unavailable" && !s.ActiveState));
  assert.throws(() => collectPiRuntime("unknown"), /explicit/);
});
