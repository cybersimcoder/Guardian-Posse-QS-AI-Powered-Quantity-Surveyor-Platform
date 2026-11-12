import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync, copyFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = mkdtempSync(join(tmpdir(), "gp-full-platforms-"));
try {
  const envFile = join(root, "config.env");
  const original = "CORE_ONLY=1\nPORT=8080\n";
  writeFileSync(envFile, original, { mode: 0o600 });
  writeFileSync(join(root, "uname"), "#!/bin/sh\nprintf 'Linux\\n'\n", { mode: 0o700 });
  writeFileSync(join(root, "ss"), `#!/bin/sh
case "$*" in
  *5177*) printf 'LISTEN 0 128 127.0.0.1:5177 0.0.0.0:* users:(("node",pid=123,fd=9))\\n' ;;
esac
exit 0
`, { mode: 0o700 });
  const run = (extra) => spawnSync("bash", [
    resolve("scripts/offline/check-hub-port-collisions.sh"),
    "--env-file", envFile, "--local-config-only", ...extra,
  ], { encoding: "utf8", timeout: 15000,
    env: { ...process.env, PATH: `${root}:${process.env.PATH}` } });
  const core = run([]);
  assert.equal(core.status, 0, core.stderr);
  assert.equal(core.stdout.trim().split("\n").length, 4);
  assert.ok(!core.stdout.includes("guardian-crm"));

  const full = run(["--full-platforms"]);
  assert.equal(full.status, 1);
  assert.ok(full.stdout.includes('"service":"guardian-crm","port":5177,"status":"occupied"'));
  assert.equal(full.stdout.trim().split("\n").length, 14);
  assert.ok(!full.stdout.includes("bfs-recruiter-guide-reference"));
  assert.equal(readFileSync(envFile, "utf8"), original,
    "full-platform preflight must not change the preserved configuration");

  const installer = readFileSync("scripts/offline/install-mac-hub.sh", "utf8");
  assert.ok(installer.includes("--full-platforms)"));
  assert.ok(installer.includes("_PORT_GUARD_ARGS+=(--full-platforms)"));
  assert.ok(installer.includes('set_env_var "CORE_ONLY" "0"'));
  const fixture = join(root, "fixture");
  mkdirSync(join(fixture, "scripts/offline"), { recursive: true });
  mkdirSync(join(fixture, ".mac-hub-migration"));
  const startFile = join(fixture, "scripts/offline/start.sh");
  copyFileSync("scripts/offline/start.sh", startFile);
  writeFileSync(join(fixture, ".mac-hub-migration/NOT_READY"), "interrupted");
  const start = () => spawnSync("bash", [startFile, "--no-open", "--keep-running-not-ready"],
    { encoding: "utf8", timeout: 3000 });
  let blocked = start();
  assert.equal(blocked.status, 22);
  assert.ok(blocked.stderr.includes("migration is NOT_READY"));
  assert.ok(!blocked.stderr.includes(".env.offline not found"),
    "migration must block before loading environment or provisioning keys");
  rmSync(join(fixture, ".mac-hub-migration"), { recursive: true });
  const unstarted = start();
  assert.equal(unstarted.status, 1);
  assert.ok(unstarted.stderr.includes(".env.offline not found"));
  symlinkSync(root, join(fixture, ".mac-hub-migration"), "dir");
  blocked = start();
  assert.equal(blocked.status, 22);
  console.log("PASS: full-platform migration probes every surface before configuration changes");
} finally {
  rmSync(root, { recursive: true, force: true });
}