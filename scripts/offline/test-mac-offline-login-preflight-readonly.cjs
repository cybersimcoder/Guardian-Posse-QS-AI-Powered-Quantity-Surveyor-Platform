"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const preflight = require("./mac-offline-login-preflight-readonly.cjs");
const { build, render, MARKER } = require("./render-mac-offline-login-preflight-readonly.cjs");
const privateValue = "synthetic-private-do-not-return";
const host = { platform: "darwin", arch: "arm64", node: 22, uid: 501 };
function fixture(options = {}) {
  const http = [], tools = [];
  const execute = (exe, args, settings) => {
    tools.push({ exe, args, settings });
    assert.equal(exe, "lsof");
    assert.equal(settings.env.DATABASE_URL, undefined);
    assert.equal(settings.env.CLERK_SECRET_KEY, undefined);
    assert.equal(settings.env.HOME, "/nonexistent");
    return options.toolFailure ? { status: 1 } : { status: 0,
      stdout: options.listener || (options.changed && tools.length > 1 ? "p41\ncnode\n" : "p40\ncnode\n") };
  };
  const fetchImpl = async (url, request) => {
    http.push({ url, request });
    assert.equal(request.method, "GET");
    assert.equal(request.redirect, "error");
    assert.equal(request.credentials, "omit");
    assert.equal(request.headers.Authorization, undefined);
    assert.equal(request.headers.Cookie, undefined);
    assert.equal(request.body, undefined);
    if (options.networkFailure) throw Error(privateValue);
    if (options.response) return options.response(url);
    const setup = url.endsWith("/setup-status");
    return new Response(JSON.stringify(setup
      ? { setupComplete: options.setupComplete ?? false, deploymentName: privateValue }
      : { error: "platform_auth_required", message: privateValue }), {
      status: setup ? 200 : 401, headers: { "Content-Type": "application/json" }
    });
  };
  return { http, tools, deps: { host, execute, fetchImpl, envPath: "/fixture/bin" } };
}
test("expected interfaces require an owned stable API and only three bounded unauthenticated GETs", async () => {
  const f = fixture(), result = await preflight.collect(f.deps);
  assert.equal(result.status, "OFFLINE_LOGIN_INTERFACES_OBSERVED");
  assert.equal(result.ownedApiListenerStable, true);
  assert.equal(f.tools.length, 2);
  assert.deepEqual(f.http.map(r => new URL(r.url).pathname), preflight.ROUTES.map(r => r[1]));
  assert.ok(f.http.every(r => new URL(r.url).origin === "http://127.0.0.1:18080"));
  assert.equal(JSON.stringify(result).includes(privateValue), false);
});
test("a passing interface observation never authorizes enrollment or claims runtime/recovery acceptance", async () => {
  const result = await preflight.collect(fixture().deps);
  assert.equal(result.enrollmentMayProceed, false);
  assert.equal(result.loadedRuntimeBinding, "NOT_VERIFIED");
  assert.equal(result.acceptedRecovery, "NOT_VERIFIED");
  for (const key of ["accountsCreated", "accountWrites", "configFilesWritten", "servicesRestarted",
    "credentialsUsed", "configurationFilesRead", "encodeRequested", "telemetryCaptured"])
    assert.equal(result[key], false);
});
test("already-complete local setup stops subsequent requests; never resets or initializes", async () => {
  const f = fixture({ setupComplete: true }), result = await preflight.collect(f.deps);
  assert.equal(result.blocker, "LOCAL_SETUP_ALREADY_COMPLETE_DO_NOT_INITIALIZE");
  assert.equal(f.http.length, 1);
  assert.equal(result.enrollmentMayProceed, false);
});
test("missing setup interface stops without probing private routes", async () => {
  const f = fixture({ response: () => new Response("missing", { status: 404 }) });
  const result = await preflight.collect(f.deps);
  assert.equal(result.blocker, "LOCAL_SETUP_INTERFACE_UNVERIFIED");
  assert.equal(f.http.length, 1);
});
test("unexpected identity gate stops before attempting the Nucleus read", async () => {
  const f = fixture({ response: url => new Response(JSON.stringify(url.endsWith("/setup-status")
    ? { setupComplete: false } : { error: privateValue }), {
      status: url.endsWith("/setup-status") ? 200 : 500,
      headers: { "Content-Type": "application/json" }
    }) });
  const result = await preflight.collect(f.deps);
  assert.equal(result.blocker, "LOCAL_IDENTITY_AUTH_INTERFACE_UNVERIFIED");
  assert.equal(f.http.length, 2);
  assert.equal(JSON.stringify(result).includes(privateValue), false);
});
test("Clerk-dependent or missing Nucleus interface is a blocker, not reason to issue Encode", async () => {
  const f = fixture({ response: url => new Response(JSON.stringify(url.endsWith("/setup-status")
    ? { setupComplete: false } : { error: url.endsWith("/me") ? "platform_auth_required" : privateValue }), {
      status: url.endsWith("/setup-status") ? 200 : url.endsWith("/me") ? 401 : 500,
      headers: { "Content-Type": "application/json" }
    }) });
  const result = await preflight.collect(f.deps);
  assert.equal(result.blocker, "LOCAL_NUCLEUS_AUTH_INTERFACE_UNVERIFIED");
  assert.equal(result.encodeRequested, false);
});
test("unauthenticated 200 on a protected route does not qualify as successful authentication", async () => {
  const row = await preflight.observe("LOCAL_IDENTITY_GATE", "/api/platform/me", async () =>
    new Response(JSON.stringify({ user: privateValue }), { status: 200,
      headers: { "Content-Type": "application/json" } }));
  assert.equal(row.observation, "EXPECTED_AUTH_BOUNDARY_NOT_OBSERVED");
  assert.equal(JSON.stringify(row).includes(privateValue), false);
});
test("oversized, malformed and non-JSON responses remain unsupported and sanitized", async () => {
  for (const response of [
    () => new Response(JSON.stringify({ user: "x".repeat(9000) }), { headers: { "Content-Type": "application/json" } }),
    () => new Response("{", { headers: { "Content-Type": "application/json" } }),
    () => new Response(privateValue, { headers: { "Content-Type": "text/html" } })
  ]) {
    const row = await preflight.observe("LOCAL_IDENTITY_GATE", "/api/platform/me", async () => response());
    assert.notEqual(row.observation, "LOCAL_PLATFORM_AUTH_REQUIRED");
    assert.equal(JSON.stringify(row).includes(privateValue), false);
  }
});
test("network exceptions never return raw error text or widen the target", async () => {
  const f = fixture({ networkFailure: true }), result = await preflight.collect(f.deps);
  assert.equal(result.blocker, "LOCAL_SETUP_INTERFACE_UNVERIFIED");
  assert.equal(f.http.length, 1);
  assert.equal(JSON.stringify(result).includes(privateValue), false);
});
test("root, non-Mac, wrong architecture and invalid Node versions stop before tools or HTTP", async () => {
  for (const patch of [{ platform: "linux" }, { uid: 0 }, { arch: "x64" }, { node: 20 }, { node: NaN }]) {
    const f = fixture();
    await assert.rejects(preflight.collect({ ...f.deps, host: { ...host, ...patch } }),
      e => e.code === "NATIVE_MAC_NODE22_USER_REQUIRED");
    assert.equal(f.tools.length, 0);
    assert.equal(f.http.length, 0);
  }
});
test("missing or ambiguous owned listeners stop before network requests", async () => {
  for (const options of [{ toolFailure: true }, { listener: "p40\ncnode\np41\ncnode\n" },
    { listener: "p40\ncother\n" }]) {
    const f = fixture(options);
    await assert.rejects(preflight.collect(f.deps));
    assert.equal(f.http.length, 0);
  }
});
test("changing owned API listener invalidates observations without account writes", async () => {
  const f = fixture({ changed: true });
  await assert.rejects(preflight.collect(f.deps), e => e.code === "API_LISTENER_CHANGED_DURING_OBSERVATION");
  assert.equal(f.tools.length, 2);
});
test("unknown failures are sanitized and never authorize enrollment", () => {
  const result = preflight.failure({ code: privateValue, message: privateValue });
  assert.equal(result.reason, "OFFLINE_LOGIN_PREFLIGHT_UNAVAILABLE");
  assert.equal(JSON.stringify(result).includes(privateValue), false);
  assert.equal(result.enrollmentMayProceed, false);
});
test("Nucleus-only mission check makes exactly one GET and never inspects setup or initializes", async () => {
  const f = fixture(), result = await preflight.collect({ ...f.deps, nucleusOnly: true });
  assert.equal(f.http.length, 1);
  assert.equal(result.observations[0].id, "LOCAL_NUCLEUS_READ_GATE");
  assert.equal(result.status, "NUCLEUS_READ_GATE_OBSERVED");
  assert.equal(result.accountsCreated, false);
  assert.equal(result.encodeRequested, false);
  assert.equal(result.pcmAcceptance, "NOT_VERIFIED");
  assert.equal(result.databaseQueryScope, "NO_DIRECT_SQL_REMOTE_NUCLEUS_HANDLER_READS_NOT_VERIFIED");
});
test("Nucleus response hints are fixed labels, not raw error disclosure or cause proof", async () => {
  for (const [error, expected] of [
    ["pcm4_codebook_registry_unavailable", "CODEBOOK_REGISTRY_UNAVAILABLE_CODE"],
    ["unauthorized", "HOSTED_AUTH_REQUIRED_CODE"],
    ["@clerk/express: Missing publishableKey. " + privateValue, "CLERK_KEY_CONFIGURATION_TEXT_PATTERN_NOT_CAUSE_PROOF"],
    [privateValue, "UNCLASSIFIED_RESPONSE_NO_RAW_TEXT_RETURNED"]
  ]) {
    const result = await preflight.observe("LOCAL_NUCLEUS_READ_GATE", "/api/nucleus/codebooks/status",
      async () => new Response(JSON.stringify({ error, message: privateValue }), {
        status: 500, headers: { "Content-Type": "application/json" }
      }));
    assert.equal(result.errorSignal, expected);
    assert.equal(JSON.stringify(result).includes(privateValue), false);
    assert.equal(result.observation, "EXPECTED_LOCAL_INTERFACE_NOT_OBSERVED");
  }
});
test("Nucleus-only macro compiles, keeps one-route mode and refuses unsupported host", () => {
  const renderer = require("./render-mac-offline-login-preflight-readonly.cjs");
  const { spawnSync } = require("node:child_process"), { createHash } = require("node:crypto");
  const { command, sha256 } = renderer.build({ nucleusOnly: true });
  assert.equal(createHash("sha256").update(command).digest("hex"), sha256);
  assert.match(command, /collect\(\{nucleusOnly:true\}\)/);
  const body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf(renderer.NUCLEUS_MARKER));
  const check = spawnSync(process.execPath, ["--check", "--input-type=commonjs"], { input: body, encoding: "utf8" });
  assert.equal(check.status, 0, check.stderr);
  if (process.platform !== "darwin") {
    const run = spawnSync(process.execPath, ["--input-type=commonjs"], { input: body, encoding: "utf8", timeout: 5000 });
    assert.equal(run.status, 1);
    assert.equal(JSON.parse(run.stdout).status, "STOPPED");
    assert.equal(run.stderr, "");
  }
});
test("self-contained macro compiles and refuses unsupported host before native activity", () => {
  const { spawnSync } = require("node:child_process"), { createHash } = require("node:crypto");
  const { command, sha256 } = build();
  assert.equal(createHash("sha256").update(command).digest("hex"), sha256);
  const body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf(MARKER));
  const check = spawnSync(process.execPath, ["--check", "--input-type=commonjs"], { input: body, encoding: "utf8" });
  assert.equal(check.status, 0, check.stderr);
  if (process.platform !== "darwin" || process.arch !== "arm64" || !process.getuid?.()) {
    const run = spawnSync(process.execPath, ["--input-type=commonjs"], { input: body, encoding: "utf8", timeout: 5000 });
    assert.equal(run.status, 1);
    assert.equal(JSON.parse(run.stdout).reason, "NATIVE_MAC_NODE22_USER_REQUIRED");
  }
});
test("rendered Copy and manual fallback provide exactly the tested macro", async () => {
  const { createRequire } = require("node:module");
  const { JSDOM } = createRequire(process.cwd() + "/artifacts/guardian-qs/package.json")("jsdom");
  for (const options of [{}, { nucleusOnly: true }]) {
  assert.doesNotMatch(render(options), /<(?:script|link|img)[^>]+(?:src|href)=/i);
  const dom = new JSDOM(render(options), { runScripts: "dangerously", url: "https://local.example/" });
  let copied;
  Object.defineProperty(dom.window.navigator, "clipboard", { value: {
    writeText: async x => { copied = x; }
  } });
  dom.window.document.getElementById("copy").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(copied, build(options).command);
  dom.window.navigator.clipboard.writeText = async () => { throw Error("blocked"); };
  dom.window.document.getElementById("copy").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  const box = dom.window.document.getElementById("command");
  assert.equal(box.selectionEnd - box.selectionStart, build(options).command.length);
  dom.window.close();
  }
});
