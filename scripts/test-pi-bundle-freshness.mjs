import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";

// Exercise the maintained shell guard, including real session/process cleanup.
// No real package build, network, API key, database, or application is used.
function fixture(t, mode = "success") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pi-freshness-fixture-"));
  const bin = path.join(root, "bin");
  fs.mkdirSync(bin);
  fs.mkdirSync(path.join(root, "scripts"));
  fs.mkdirSync(path.join(root, "artifacts/api-server/dist"), { recursive: true });
  fs.writeFileSync(path.join(root, "artifacts/api-server/dist/index.mjs"), "// synthetic\n");
  const script = path.join(root, "scripts/check-pi-bundle-freshness.sh");
  fs.copyFileSync(new URL("./check-pi-bundle-freshness.sh", import.meta.url), script);
  const writeTool = (name, body) => fs.writeFileSync(path.join(bin, name),
    "#!/usr/bin/env bash\nset -eu\n" + body, { mode: 0o700 });
  writeTool("pnpm", "exit 0\n");
  writeTool("node", `if [[ "$1" != dist/index.mjs ]]; then exit 0; fi
exec "$FIXTURE_NODE" -e '
const fs = require("node:fs");
if (process.env.FIXTURE_MODE === "ignore-term") {
  process.on("SIGTERM", () => {});
  const child = require("node:child_process").spawn(process.execPath,
    ["-e", "process.on(\\"SIGTERM\\",()=>{}); setInterval(()=>{},1000)"], {stdio:"ignore"});
  fs.writeFileSync(process.env.FIXTURE_ROOT + "/descendant", String(child.pid));
}
fs.writeFileSync(process.env.FIXTURE_ROOT + "/probe", String(process.pid));
setInterval(() => {}, 1000);
'
`);
  writeTool("curl", `url="\${!#}"
if [[ "$url" == */healthz ]]; then
  for ((i=0; i<100; i++)); do [[ -f "$FIXTURE_ROOT/probe" ]] && break; sleep 0.01; done
  echo '{"phase":"ready"}'
  exit 0
fi
touch "$FIXTURE_ROOT/requested"
if [[ "$FIXTURE_MODE" == request-failure ]]; then echo 'synthetic timeout' >&2; exit 28; fi
output=""; headers=""
while (( $# )); do
  case "$1" in
    --output) output="$2"; shift 2;;
    --dump-header) headers="$2"; shift 2;;
    *) shift;;
  esac
done
status=200
[[ "$FIXTURE_MODE" != bad-status ]] || status=503
printf 'HTTP/1.1 %s\\r\\nContent-Type: application/gzip\\r\\nContent-Length: 6000000\\r\\n\\r\\n' "$status" > "$headers"
: > "$output"
`);
  const child = spawn("bash", [script], {
    cwd: root,
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FIXTURE_ROOT: root,
      FIXTURE_NODE: process.execPath, FIXTURE_MODE: mode, KOJIE_API_KEY: "synthetic-never-log-this" },
  });
  let output = "";
  child.stdout.on("data", chunk => { output += chunk; });
  child.stderr.on("data", chunk => { output += chunk; });
  const done = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code, signal) => resolve({ code, signal }));
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    await done;
    fs.rmSync(root, { recursive: true, force: true });
  });
  return { root, child, done, output: () => output };
}

async function awaitMarker(root, name) {
  for (let n = 0; n < 300; n++) {
    if (fs.existsSync(path.join(root, name))) return;
    await delay(10);
  }
  assert.fail(`Fixture never wrote ${name}`);
}

function assertNoRunningProcess(pid) {
  try {
    // A killed orphan may remain briefly as an inert zombie until init reaps it.
    const state = fs.readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1][0];
    assert.equal(state, "Z", `owned process ${pid} is still running`);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

for (const [mode, code] of [["success", 0], ["bad-status", 1], ["request-failure", 1], ["ignore-term", 0]]) {
  test(`bundle guard ${mode} preserves its result and terminates owned processes`, { timeout: 15_000 }, async t => {
    const h = fixture(t, mode);
    assert.equal((await h.done).code, code, h.output());
    assertNoRunningProcess(Number(fs.readFileSync(path.join(h.root, "probe"), "utf8")));
    if (mode === "ignore-term") {
      assertNoRunningProcess(Number(fs.readFileSync(path.join(h.root, "descendant"), "utf8")));
    }
    assert.equal(h.output().includes("All pi-bundle-freshness checks passed"), code === 0);
    assert.ok(!h.output().includes("synthetic-never-log-this"));
  });
}

test("cancelling a bundle guard terminates its session without reporting success", { timeout: 15_000 }, async t => {
  const h = fixture(t, "ignore-term");
  await awaitMarker(h.root, "probe");
  h.child.kill("SIGTERM");
  assert.equal((await h.done).code, 143, h.output());
  assertNoRunningProcess(Number(fs.readFileSync(path.join(h.root, "probe"), "utf8")));
  assertNoRunningProcess(Number(fs.readFileSync(path.join(h.root, "descendant"), "utf8")));
  assert.ok(!h.output().includes("All pi-bundle-freshness checks passed"));
});
