import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";

// Only the declared TypeScript compiler is real. Hook/auth/query/network
// boundaries below are scripted fixtures, not a React/browser acceptance run.
const { transpileModule, ModuleKind, ScriptTarget } = createRequire(import.meta.url)("typescript");
const source = fs.readFileSync(new URL("./use-guardian-fabric.ts", import.meta.url), "utf8");
const compiled = transpileModule(source, { reportDiagnostics: true,
  compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 } });
assert.equal((compiled.diagnostics ?? []).filter(value => value.category === 1).length, 0);
function fixture(changes = {}, response = Response.json([])) {
  const calls = [];
  const auth = {
    authSource: "clerk", userId: "user_fixture", isLoaded: true, isSignedIn: true,
    apiSessionStatus: "ready", getApiToken: async () => "fresh-fixture-token", ...changes,
  };
  const exports = {};
  const modules = {
    "@tanstack/react-query": { useQuery: options => options },
    "@/lib/authContext": { useAuth: () => auth },
    "@/lib/api": { getApiBase: () => "", apiHeaders: () => ({ Authorization: "Bearer stale-fixture-token" }) },
  };
  vm.runInNewContext(compiled.outputText, {
    exports,
    require(name) {
      assert.ok(Object.hasOwn(modules, name), "unexpected module in mocked hook graph");
      return modules[name];
    },
    fetch: async (...args) => { calls.push(args); return response; },
  });
  return { query: exports.useGetProjects(), calls };
}
for (const changes of [
  { isLoaded: false }, { isSignedIn: false }, { userId: undefined },
  { apiSessionStatus: "loading" }, { apiSessionStatus: "error" },
]) {
  test("project query waits for verified identity and a ready API session", () => {
    const { query, calls } = fixture(changes);
    assert.equal(query.enabled, false); assert.equal(calls.length, 0);
  });
}
test("project query cache is scoped to authority and user, not another account's list", () => {
  assert.deepEqual(Array.from(fixture().query.queryKey), ["projects", "clerk", "user_fixture"]);
  assert.deepEqual(Array.from(fixture({ authSource: "platform", userId: "local_fixture" }).query.queryKey),
    ["projects", "platform", "local_fixture"]);
});
test("project query obtains a fresh API token instead of forwarding stale storage", async () => {
  const { query, calls } = fixture({}, Response.json([{ id: 1, name: "Owned fixture project" }]));
  assert.equal(query.enabled, true);
  assert.deepEqual(await query.queryFn(), [{ id: 1, name: "Owned fixture project" }]);
  assert.equal(calls[0][0], "/api/projects");
  assert.equal(calls[0][1].headers.Authorization, "Bearer fresh-fixture-token");
});
test("failed exchange never falls back to a stale token or contacts projects", async () => {
  const { query, calls } = fixture({ getApiToken: async () => null });
  await assert.rejects(query.queryFn(), { message: "Your verified application session is unavailable." });
  assert.equal(calls.length, 0);
});
test("project errors do not become a fabricated successful empty list", async () => {
  const { query } = fixture({}, Response.json({}, { status: 503 }));
  await assert.rejects(query.queryFn(), { message: "Failed to fetch projects" });
});
