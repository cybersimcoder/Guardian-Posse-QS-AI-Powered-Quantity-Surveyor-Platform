import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { extractReadinessAgent } from "./export-pi2-readiness.mjs";
const require = createRequire(import.meta.url);
const ts = require("typescript");
const source = fs.readFileSync("artifacts/api-server/src/routes/kojie-hub.ts", "utf8");
const agent = extractReadinessAgent(source);
const ast = ts.createSourceFile("agent.mjs", agent, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const functions = new Map(ast.statements.filter(ts.isFunctionDeclaration)
  .map(node => [node.name.text, node.getText(ast)]));
const AsyncFunction = Object.getPrototypeOf(async function() {}).constructor;

test("export is cooked valid JS, contains no installer substitutions or install operations", () => {
  assert.equal(ast.parseDiagnostics.length, 0);
  assert.match(agent, /`\$\{GP_BASE\}\/api-server\$\{path\}`/);
  assert.doesNotMatch(agent, /__BUILD_INPUT_NOT_EXPORTED__|apt-get|sudo systemctl/);
  assert.throws(() => extractReadinessAgent(source.replaceAll(
    'target === "pentest-pi"', 'target === "missing"')));
});

test("native self-test executes before key initialization without credentials or network configuration", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-pi2-test-"));
  try {
    const file = path.join(dir, "agent.mjs");
    fs.writeFileSync(file, agent);
    const run = spawnSync(process.execPath, [file, "--readiness-self-test"], {
      encoding: "utf8", timeout: 5000, env: {},
    });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(JSON.parse(run.stdout), { profile: "readiness-only", selfTest: "PASS",
      activeExecution: false, automaticCapture: false, networkRequests: 0 });
    assert.ok(agent.indexOf('process.argv.includes("--readiness-self-test")') <
      agent.indexOf("fs.readFileSync(PI2_ENROLLMENT_FILE"));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("every non-status command is denied before authorization, shell execution or local mutation", async () => {
  const denied = ["nmap_scan", "arp_harvest", "l2_harvest", "pcap_start", "pcap_stop",
    "ping_host", "port_check", "wifi_scan", "pineapple_scan", "sharkjack_capture",
    "bunny_run", "create_engagement", "ls_engagement", "hak5_status", "unknown", null, ""];
  for (const command of denied) {
    const results = [];
    const execute = await new AsyncFunction("postCommandResult", "console",
      `${functions.get("readinessCommandAllowed")}\n${functions.get("executeCmd")}\nreturn executeCmd;`
    )(async (...args) => results.push(args), { log() {} });
    // All other dependencies are intentionally absent: accessing them throws.
    await execute({ cmdId: "fixture", command, params: { target: "DO_NOT_CONTACT" } });
    assert.equal(results.length, 1);
    assert.equal(results[0][1], "error");
    assert.equal(results[0][2], "active_execution_blocked_readiness_only");
  }
});

test("direct capture invocation rejects without accessing fs, tools or fetch", async () => {
  const capture = await new AsyncFunction(`${functions.get("pcapSnapshot")};return pcapSnapshot;`)();
  await assert.rejects(capture(), /packet_capture_blocked_readiness_only/);
});

test("startup and timer callbacks do not call capture or neighbor harvesting", () => {
  const statements = ast.statements.filter(ts.isExpressionStatement);
  const text = statements.map(node => node.getText(ast)).join("\n");
  assert.doesNotMatch(text, /\b(?:pcapSnapshot|l2Harvest)\s*\(/);
  assert.match(text, /void checkin\(\)/);
  assert.match(text, /setInterval.*pollC2/);
});

test("status remains behind stop, authorization, acknowledgement and signed-result adapter", async () => {
  async function run({ stopped = false, authorized = true, acknowledged = true } = {}) {
    const results = [], authorizationCalls = [];
    const execute = await new AsyncFunction("postCommandResult", "console", "localStopRequested",
      "apiPost", "NODE_ID", "PLATFORM", "IFACE", "getHak5Devices", "currentEid", "process",
      `${functions.get("readinessCommandAllowed")}\n${functions.get("executeCmd")}; return executeCmd;`
    )(async (...args) => {
      results.push(args);
      return { ok: args[1] !== "executing" || acknowledged };
    }, { log() {}, warn() {} }, () => stopped, async (...args) => {
      authorizationCalls.push(args); return { authorized };
    }, "test-node", "pi", "test-interface", () => [], null, { uptime: () => 1 });
    await execute({ cmdId: "fixture", command: "status_check", params: {} });
    return { results, authorizationCalls };
  }
  const ok = await run();
  assert.deepEqual(ok.results.map(result => result[1]), ["executing", "done"]);
  assert.equal(JSON.parse(ok.results[1][2]).activeExecution, false);
  assert.equal((await run({ stopped: true })).authorizationCalls.length, 0);
  assert.deepEqual((await run({ authorized: false })).results.map(r => r[1]), ["error"]);
  assert.deepEqual((await run({ acknowledged: false })).results.map(r => r[1]), ["executing"]);
});

test("HTTP failure is not treated as a successful authorization body", async () => {
  const apiPost = await new AsyncFunction("fetch", "GP_BASE", "AUTH", "AbortSignal",
    `${functions.get("apiPost")};return apiPost;`)(
    async () => ({ ok: false, json: () => Promise.resolve({ authorized: true }) }),
    "http://not-contacted", {}, { timeout: () => undefined });
  assert.equal(await apiPost("/fixture", {}), null);
});
