"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), { spawnSync } = require("node:child_process");
const source = fs.readFileSync(require.resolve("./unload-legacy-api-agent.sh"), "utf8");
const quote = s => "'" + s.replaceAll("'", "'\\''") + "'";
function run(t, scenario, confirmed = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-unload-fixture-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  function tool(name, body) {
    const file = path.join(dir, name); fs.writeFileSync(file, "#!/bin/bash\n" + body, { mode: 0o700 }); return file;
  }
  const uname = tool("uname", 'if [ "$SCENARIO" = wrongHost ]; then echo Linux; else echo Darwin; fi\n');
  const id = tool("id", 'if [ "$SCENARIO" = root ]; then echo 0; else echo 501; fi\n');
  const lc = tool("launchctl", `
printf '%s\\n' "$*" >> "$FIXTURE/calls"
case "$1" in
  list)
    [ "$SCENARIO" != listFailure ] || exit 1
    printf '%s\\n' 'PID Status Label' '790 0 com.guardianposse.hub' '791 0 com.guardianposse.desktop-agent' '- 1 com.guardianposse.ollama' '99 0 private.unrelated'
    ;;
  print)
    if [ "$2" = gui/501 ]; then [ "$SCENARIO" != domainFailure ]; exit $?; fi
    [ "$2" = gui/501/com.guardianposse.api-server ] || exit 88
    [ "$SCENARIO" != absent ] || exit 113
    if [ -f "$FIXTURE/unloaded" ] && [ "$SCENARIO" != stillLoaded ]; then exit 113; fi
    ;;
  bootout)
    [ "$2" = gui/501/com.guardianposse.api-server ] || exit 89
    [ "$SCENARIO" != bootoutFailure ] || { echo PRIVATE_FIXTURE_ERROR >&2; exit 5; }
    : > "$FIXTURE/unloaded"
    ;;
  *) exit 90 ;;
esac
`);
  const script = source.replaceAll("/usr/bin/uname", quote(uname)).replaceAll("/usr/bin/id", quote(id)).replaceAll("/bin/launchctl", quote(lc));
  const r = spawnSync("/bin/bash", ["-s", "--", ...(confirmed ? ["--confirm-temporary-unload"] : [])], {
    input: script, env: { PATH: "/usr/bin:/bin", SCENARIO: scenario, FIXTURE: dir }, encoding: "utf8", timeout: 5000,
  });
  const calls = fs.existsSync(path.join(dir, "calls")) ? fs.readFileSync(path.join(dir, "calls"), "utf8").trim().split("\n") : [];
  assert.doesNotMatch(r.stdout + r.stderr, /PRIVATE_FIXTURE_ERROR|private\.unrelated/);
  assert.ok(calls.every(c => c === "list" || /^print gui\/501(?:\/com\.guardianposse\.api-server)?$/.test(c) ||
    c === "bootout gui/501/com.guardianposse.api-server"));
  return { ...r, calls };
}
test("exact delivered shell body unloads only the approved agent and verifies the GUI domain", t => {
  const r = run(t, "success");
  assert.equal(r.status, 0);
  assert.match(r.stdout, /TEMPORARY_UNLOAD_CONFIRMED/);
  assert.equal(r.calls.filter(c => c.startsWith("bootout ")).length, 1);
  assert.match(r.stdout, /790 0 com\.guardianposse\.hub/);
  assert.match(r.stdout, /791 0 com\.guardianposse\.desktop-agent/);
  assert.doesNotMatch(r.stdout, /REVIEW:/);
});
test("missing confirmation, non-Mac and root stop before any launchctl command", t => {
  for (const [scenario, confirmed] of [["success", false], ["wrongHost", true], ["root", true]]) {
    const r = run(t, scenario, confirmed);
    assert.equal(r.status, 1);
    assert.equal(r.calls.length, 0);
  }
});
test("already absent is a verified-domain no-op, not a retry or permanent disable", t => {
  const r = run(t, "absent");
  assert.equal(r.status, 0);
  assert.match(r.stdout, /NO_ACTION/);
  assert.equal(r.calls.filter(c => c.startsWith("bootout ")).length, 0);
  assert.ok(r.calls.includes("print gui/501"));
});
test("failed bootout, failed verification and unavailable snapshots never report success", t => {
  for (const scenario of ["bootoutFailure", "stillLoaded", "domainFailure", "listFailure"]) {
    const r = run(t, scenario);
    assert.equal(r.status, 1, scenario);
    assert.doesNotMatch(r.stdout, /TEMPORARY_UNLOAD_CONFIRMED/);
    assert.ok(r.calls.filter(c => c.startsWith("bootout ")).length <= 1);
  }
});
