"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), vm = require("node:vm");
const { reviewHubStartup, nativeCommand } = require("./mac-hub-startup-path-review-readonly.cjs");
function fixture(t, options = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-startup-path-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const root = path.join(home, "GuardianPosseHub"), calls = [];
  fs.mkdirSync(root, { mode: 0o700 });
  for (const relative of ["scripts/offline","artifacts/api-server/src","artifacts/api-server/node_modules/.bin","lib/nucleus-sdk"])
    fs.mkdirSync(path.join(root, relative), { recursive: true, mode: 0o700 });
  const reference = "#!/bin/bash\npnpm --filter @workspace/api-server run dev\n";
  const installed = reference + (options.added || "echo PRIVATE_SECRET_FIELD_FIX\n");
  fs.writeFileSync(path.join(root, "scripts/offline/start.sh"), installed);
  fs.writeFileSync(path.join(root, "artifacts/api-server/package.json"), JSON.stringify({
    name: "@workspace/api-server", scripts: { dev: options.dev || "NODE_ENV=development tsx ./src/index.ts",
      start: "node ./dist/index.mjs", unrelated: "PRIVATE_SECRET" } }));
  fs.writeFileSync(path.join(root, "artifacts/api-server/src/index.ts"), "DO_NOT_EXECUTE");
  fs.symlinkSync("../../../missing-tsx", path.join(root, "artifacts/api-server/node_modules/.bin/tsx"));
  const execute = (tool, args, opts) => {
    calls.push({ tool, args, opts });
    assert.equal(opts.env.GIT_OPTIONAL_LOCKS, "0");
    assert.equal(opts.env.GIT_CONFIG_GLOBAL, "/dev/null");
    assert.equal(opts.env.GIT_NO_LAZY_FETCH, "1");
    assert.equal(opts.timeout, 4000);
    if (tool === "/bin/launchctl") return { status: 0, stdout:
      "\tworking directory = " + root + "\n\targuments = {\n\t\t/bin/bash\n\t\t" +
      (options.otherLauncher ? "/other/start.sh" : root + "/scripts/offline/start.sh") +
      "\n\t\tPRIVATE_SECRET\n\t}\n\tenvironment = {\n\t\tKEY = PRIVATE_SECRET\n\t}\n" };
    assert.equal(tool, "/usr/bin/git");
    if (options.gitFailure) return { status: 1, stderr: "PRIVATE_SECRET" };
    if (args.includes("--show-toplevel")) return { status: 0, stdout: root + "\n" };
    if (args.includes("HEAD")) return { status: 0, stdout: "a".repeat(40) + "\n" };
    if (args.includes("show")) {
      options.onReference?.({ root });
      return { status: 0, stdout: reference };
    }
    throw Error("unexpected command");
  };
  return { root, calls, run: () => reviewHubStartup({ home, uid: process.getuid(), platform: "darwin", execute }) };
}
test("reviews actual selected source and package paths without exposing source, args or secrets", t => {
  const f = fixture(t), r = f.run();
  assert.equal(r.status, "READ_ONLY_STARTUP_PATH_REVIEW");
  assert.equal(r.localChanges.exactStartBytesMatchHead, false);
  assert.equal(r.localChanges.addedDistinctContentLines, 1);
  assert.equal(r.installedStart.references.API_PNPM_DEV, 1);
  assert.equal(r.apiPackage.devMatchesKnownSourceCommand, true);
  assert.equal(r.paths.find(p => p.relative.endsWith("dist/index.mjs")).status, "MISSING");
  assert.equal(r.paths.find(p => p.relative.endsWith(".bin/tsx")).symlink, true);
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE_SECRET|DO_NOT_EXECUTE|gp-startup-path-/);
  assert.equal(f.calls.length, 4);
  for (const name of ["filesWritten","servicesChanged","envFilesRead","logsRead","databaseConnected","applicationCodeExecuted"])
    assert.equal(r[name], false);
});
test("recognizes only bounded categories of changes, not unknown script values", t => {
  const r = fixture(t, { added: 'node "$SOVEREIGN_RUNTIME_ENTRYPOINT"\n# ollama comment\n',
    dev: "PRIVATE_SECRET_COMMAND" }).run();
  assert.equal(r.localChanges.addedReferences.RUNTIME_ENTRY_OVERRIDE_REFERENCE, 1);
  assert.equal(r.apiPackage.devMatchesKnownSourceCommand, false);
  assert.equal(r.installedStart.references.OLLAMA_REFERENCE, 0);
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE_SECRET_COMMAND/);
});
test("absent git reference does not prevent metadata inspection or invoke repair", t => {
  const r = fixture(t, { gitFailure: true }).run();
  assert.equal(r.localChanges.status, "REFERENCE_COMPARISON_UNAVAILABLE_NO_SOURCE_CHANGED");
  assert.equal(r.apiPackage.expectedWorkspaceName, true);
});
test("different loaded launcher stops before any git review", t => {
  const f = fixture(t, { otherLauncher: true }), r = f.run();
  assert.equal(r.reason, "LOADED_LAUNCHER_SELECTION_REQUIRES_REVIEW");
  assert.equal(f.calls.length, 1);
});
test("changed source during review is never reported stable", t => {
  const f = fixture(t, { onReference: ({ root }) =>
    fs.appendFileSync(path.join(root, "scripts/offline/start.sh"), "changed\n") });
  assert.equal(f.run().reason, "SOURCE_CHANGED_DURING_REVIEW");
});
test("symlinked public source and unsafe root stop without execution", t => {
  const f = fixture(t), script = path.join(f.root, "scripts/offline/start.sh");
  fs.renameSync(script, script + "-preserved"); fs.symlinkSync(script + "-preserved", script);
  assert.equal(f.run().status, "STARTUP_REVIEW_STOPPED");
  fs.chmodSync(f.root, 0o777);
  assert.equal(f.run().reason, "HUB_ROOT_REQUIRES_REVIEW");
});
test("delivered command is self-contained source and refuses non-Mac hosts", () => {
  const command = nativeCommand(), script = command.slice(command.indexOf("\n") + 1,
    command.lastIndexOf("GP_STARTUP_PATH_REVIEW")), logs = [];
  new vm.Script(script);
  vm.runInNewContext(script, { require, process, console: { log: v => logs.push(v) } });
  assert.equal(JSON.parse(logs[0]).reason, "NATIVE_MAC_USER_REQUIRED");
  assert.doesNotMatch(command, /base64|gunzip|execSync|eval\(/);
});
