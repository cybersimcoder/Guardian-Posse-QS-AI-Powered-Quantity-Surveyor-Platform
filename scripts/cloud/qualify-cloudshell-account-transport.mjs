#!/usr/bin/env node
// Execute the actual candidate's identity request function with synthetic inputs.
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import ts from "typescript";

const file = process.argv[2];
if (!file) throw new Error("Pass the candidate cloud-local-account-gate.ts source.");
const text = fs.readFileSync(file, "utf8");
const parsed = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
const fn = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "api");
assert.ok(fn, "Candidate identity request function missing.");
const code = ts.transpileModule(fn.getText(parsed) + "\nmodule.exports = api;", {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const calls = [];
const context = vm.createContext({
  module: { exports: {} }, window: { location: { origin: "https://8080-cs-fixture.cloudshell.dev" } },
  URL, AbortController, setTimeout, clearTimeout,
  fetch: async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ user: { active: true } }) };
  },
});
vm.runInContext(code, context);
const api = context.module.exports;
await api("/api", "login", undefined, { email: "synthetic@example.test", password: "synthetic-only" });
await api("/api", "me", "synthetic-platform-token");
assert.equal(calls.length, 2);
for (const { options } of calls) {
  assert.equal(options.credentials, "same-origin");
  assert.equal(options.redirect, "error");
  assert.equal(options.cache, "no-store");
}
assert.equal(calls[0].options.headers.Authorization, undefined);
assert.equal(calls[1].options.headers.Authorization, "Bearer synthetic-platform-token");
await assert.rejects(api("https://attacker.example/api", "login", undefined, {}), /same origin/);
assert.equal(calls.length, 2, "Cross-origin credentials must never be sent.");
console.log(JSON.stringify({ status: "PASS", scope: "actual candidate request function, synthetic transport",
  sameOriginProxyCookies: true, crossOriginBlockedBeforeFetch: true,
  redirectsRejected: true, platformBearerPreserved: true, realVmLoginVerified: false }));
