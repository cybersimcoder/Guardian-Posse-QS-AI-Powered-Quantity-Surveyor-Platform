import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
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
  assert.match(index, /runAutomaticBootWork\(\(\) => \{ void runStartupTasks\(\)/);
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
      if (!/CREATE (?:TABLE|EXTENSION)|ALTER TABLE|^(?:ensure|init|bootstrap)\w*\(|^(?:void\s+)?(?:pool|db)\.(?:query|execute)\(/.test(code) && !timer) continue;
      checked++;
      if (!code.includes("CLOUD_PILOT_BUILD"))
        unsafe.push(name + ":" + (source.getLineAndCharacterOfPosition(node.getStart()).line + 1));
    }
  }
  assert.deepEqual(unsafe, [], "eager SQL or automatic work needs an explicit cloud policy guard");
  assert.ok(checked > 80, "the audit must actually examine the guarded route bootstrap declarations; examined " + checked);
});
