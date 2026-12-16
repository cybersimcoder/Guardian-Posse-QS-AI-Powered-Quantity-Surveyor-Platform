import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
const { build } = createRequire(new URL("../../artifacts/api-server/package.json", import.meta.url))("esbuild");
const ts = createRequire(new URL("../../artifacts/api-server/package.json", import.meta.url))("typescript");

const source = new URL("../../artifacts/api-server/src/lib/cloudPilotBootPolicy.ts", import.meta.url);
async function policy(cloud) {
  const output = await build({ entryPoints: [source.pathname], bundle: true, write: false,
    platform: "node", format: "esm", minify: true, define: { __GP_CLOUD_PILOT__: String(cloud) } });
  return import("data:text/javascript;base64," + Buffer.from(output.outputFiles[0].text).toString("base64"));
}

test("cloud build never invokes startup/DDL/seeds or the requested training callback", async () => {
  const p = await policy(true);
  const calls = [];
  p.runAutomaticBootWork(() => calls.push("startup"), () => calls.push("training"), true);
  assert.deepEqual(calls, []);
  assert.equal(p.automaticBootPolicy().mutableRuntimeRelayAllowed, false);
  assert.equal(p.automaticBootPolicy().runtimeOverride, false);
});

test("normal builds preserve startup and explicit training opt-in", async () => {
  const p = await policy(false);
  const calls = [];
  p.runAutomaticBootWork(() => calls.push("startup"), () => calls.push("training"), false);
  assert.deepEqual(calls, ["startup"]);
  p.runAutomaticBootWork(() => calls.push("startup"), () => calls.push("training"), true);
  assert.deepEqual(calls, ["startup", "startup", "training"]);
});

test("both HTTP and WebSocket mutable relays are guarded and the compiler pins the choice", () => {
  const index = fs.readFileSync(new URL("../../artifacts/api-server/src/index.ts", import.meta.url), "utf8");
  const app = fs.readFileSync(new URL("../../artifacts/api-server/src/app.ts", import.meta.url), "utf8");
  const compiler = fs.readFileSync(new URL("../../artifacts/api-server/build.ts", import.meta.url), "utf8");
  assert.match(index, /if \(!CLOUD_PILOT_BUILD && process\.env\.SOVEREIGN_RUNTIME_LANE/);
  assert.match(index, /runAutomaticBootWork\(\(\) => \{ (?:void runStartupTasks\(\)|backgroundNow\(runStartupTasks\))/);
  assert.match(app, /if \(CLOUD_PILOT_BUILD \|\| process\.env\.SOVEREIGN_RUNTIME_LANE/);
  assert.match(compiler, /"__GP_CLOUD_PILOT__": process\.argv\.includes\("--cloud-pilot"\)/);
});

test("observed import-time migrations, demo seeds and EIA timer are suppressed in cloud builds", () => {
  const routes = new URL("../../artifacts/api-server/src/routes/", import.meta.url);
  for (const name of ["cmmc", "chain-engine", "spiderclaw-install", "verigate-nuclear", "fpe", "eia", "crm-clients"]) {
    const code = fs.readFileSync(new URL(name + ".ts", routes), "utf8");
    assert.match(code, /import \{ CLOUD_PILOT_BUILD \}/, name);
    assert.match(code, /(?:if \(!CLOUD_PILOT_BUILD\)|CLOUD_PILOT_BUILD \? Promise\.resolve\(\)|= CLOUD_PILOT_BUILD \|\|)/, name);
  }
});

test("route-wide audit rejects unguarded eager SQL bootstrap and automatic work", () => {
  // Inspect executed expressions, not handler bodies or words in strings.
  // Promise callbacks and immediately invoked functions do execute at import.
  function automatic(node) {
    if (ts.isFunctionLike(node)) return false;
    if (ts.isCallExpression(node)) {
      let callee = node.expression;
      while (ts.isParenthesizedExpression(callee)) callee = callee.expression;
      if ((ts.isArrowFunction(callee) || ts.isFunctionExpression(callee)) && automatic(callee.body))
        return true;
      if (ts.isIdentifier(callee) &&
          /^(?:(?:ensure|init|bootstrap|seed)\w*|\w*TableReady|setInterval|setImmediate|setTimeout)$/.test(callee.text))
        return true;
      if (ts.isPropertyAccessExpression(callee)) {
        if (ts.isIdentifier(callee.expression) && /^(pool|db)$/.test(callee.expression.text) &&
            /^(query|execute)$/.test(callee.name.text)) return true;
        if (/^(then|catch|finally)$/.test(callee.name.text) &&
            node.arguments.some(arg => (ts.isArrowFunction(arg) || ts.isFunctionExpression(arg)) &&
              automatic(arg.body))) return true;
      }
    }
    return !!ts.forEachChild(node, child => automatic(child) ? true : undefined);
  }
  const directory = new URL("../../artifacts/api-server/src/routes/", import.meta.url);
  const unsafe = [];
  let checked = 0;
  for (const name of fs.readdirSync(directory).filter(name => name.endsWith(".ts") && !name.includes(".test."))) {
    const text = fs.readFileSync(new URL(name, directory), "utf8");
    const source = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
    for (const node of source.statements) {
      if (!ts.isVariableStatement(node) && !ts.isExpressionStatement(node) && !ts.isIfStatement(node)) continue;
      const code = node.getText(source);
      if (ts.isVariableStatement(node) && node.declarationList.declarations.every(declaration =>
        !declaration.initializer || ts.isArrowFunction(declaration.initializer) ||
        ts.isFunctionExpression(declaration.initializer) || ts.isStringLiteral(declaration.initializer) ||
        ts.isNoSubstitutionTemplateLiteral(declaration.initializer))) continue;
      if (/^(?:\w*(?:router|Router)|app)\.(?:get|post|put|patch|delete|use|ws)\s*\(/.test(code)) continue;
      const timer = /^set(?:Interval|Immediate|Timeout)\s*\(/.test(code);
      if (timer && ["calc-events.ts", "calc-sessions.ts", "chat.ts"].includes(name)) {
        assert.doesNotMatch(code, /(?:pool|db)\.|fetch\(|axios|https?:/, name + " must remain memory-only");
        continue;
      }
      if (!automatic(node)) continue;
      checked++;
      if (!code.includes("CLOUD_PILOT_BUILD"))
        unsafe.push(name + ":" + (source.getLineAndCharacterOfPosition(node.getStart()).line + 1));
    }
  }
  assert.deepEqual(unsafe, [], "eager SQL or automatic work needs an explicit cloud policy guard");
  assert.ok(checked > 80, "the audit must actually examine the guarded route bootstrap declarations; examined " + checked);
});

test("recovered aliased initializers and promise callbacks execute only in normal builds", async () => {
  const routes = new URL("../../artifacts/api-server/src/routes/", import.meta.url);
  const sites = [
    ["index.ts", /cacTableReady\(\)/],
    ["index.ts", /iopTableReady\(\)/],
    ["hns.ts", /void ensureHnsTables\(\)/],
    ["zapier-evidence-bridge.ts", /^export const zebTableReady/],
    ["otw.ts", /otwTableReady\.then\(/],
    ["zeroclaw.ts", /seedBaseline\(\);/],
    ["zeroclaw.ts", /DB coverage load failed/],
    ["ats.ts", /atsTableReady\.then\(/],
    ["cpm.ts", /cpmTableReady\.then\(/],
    ["govrnd-chain-relay.ts", /Promise\.all\(\[staTableReady, scmTableReady\]\)/],
    ["log-agg.ts", /function scheduleAutoSnapshot/],
    ["pentest-pi.ts", /void ensureC2Tables\(\)/],
    ["pi-commissioning.ts", /void ensurePiCommissioningTables\(\)/],
    ["pi-commissioning.ts", /^const monitor =/],
    ["soc.ts", /socTableReady\.then\(/, 2],
    ["stc.ts", /stcTableReady\.then\(/],
    ["ztn.ts", /ztnTableReady\.then\(/],
  ];
  const statements = sites.map(([name, pattern, count = 1]) => {
    const text = fs.readFileSync(new URL(name, routes), "utf8");
    const source = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
    const matches = source.statements.filter(node =>
      (ts.isVariableStatement(node) || ts.isExpressionStatement(node) || ts.isIfStatement(node)) &&
      pattern.test(node.getText(source)));
    assert.equal(matches.length, count, `${name}: startup statement must stay covered`);
    return matches.map(node => node.getText(source)).join("\n");
  }).join("\n");
  for (const cloud of [true, false]) {
    const calls = [];
    const callback = name => async () => { calls.push(name); };
    const output = await build({ stdin: { contents: statements, loader: "ts" },
      write: false, platform: "node", format: "cjs",
      define: { CLOUD_PILOT_BUILD: String(cloud) } });
    runInNewContext(output.outputFiles[0].text, {
      exports: {}, module: { exports: {} }, Promise,
      console: { log() {}, error() {} },
      cacTableReady: callback("cac"), iopTableReady: callback("iop"),
      ensureHnsTables: callback("hns"), ensureSchema: callback("zeb"),
      otwTableReady: Promise.resolve(), runOtwSweep: callback("otw"),
      setInterval: () => { calls.push("timer"); return 1; },
      backgroundInterval: () => { calls.push("timer"); return 1; },
      backgroundNow: fn => { void fn(); },
      setTimeout: () => { calls.push("snapshot-timer"); return 1; },
      backgroundTimeout: () => { calls.push("snapshot-timer"); return 1; },
      atsTableReady: Promise.resolve(), cpmTableReady: Promise.resolve(),
      staTableReady: Promise.resolve(), scmTableReady: Promise.resolve(),
      socTableReady: Promise.resolve(), stcTableReady: Promise.resolve(),
      ztnTableReady: Promise.resolve(),
      snapshotAndDetectDrift: callback("drift"), aggregateAlerts: callback("alerts"),
      ensureC2Tables: callback("pentest"), ensurePiCommissioningTables: callback("commissioning"),
      seedBaseline: () => calls.push("baseline"),
      pool: { query: async () => { calls.push("coverage-read"); return { rows: [] }; } },
    });
    await new Promise(resolve => setImmediate(resolve));
    if (cloud) assert.deepEqual(calls, [], "cloud imports must perform none of this work");
    else for (const name of ["cac", "iop", "hns", "zeb", "otw", "timer", "baseline", "coverage-read",
      "snapshot-timer", "drift", "alerts", "pentest", "commissioning"])
      assert.ok(calls.includes(name), `${name}: normal behavior must be preserved`);
  }
});
