"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { collect } = require("./mac-nucleus-runtime-observer.cjs");
const { build, render } = require("./render-mac-nucleus-runtime-observer.cjs");
const host = { platform: "darwin", arch: "arm64", node: 22, uid: 1000 };
test("observes four known loopback routes, with no credentials, POSTs or raw identity output", async () => {
  const calls = [], result = await collect({ host, fetchImpl: async (url, options) => {
    calls.push(url); assert.equal(options.method, "GET"); assert.equal(options.redirect, "error");
    assert.equal(options.credentials, "omit"); assert.equal(options.headers.Authorization, undefined);
    return new Response(JSON.stringify({ mode: "external", encoder: { up: true, nodeId: "PRIVATE_NODE" },
      decoder: { up: true }, token: "PRIVATE_TOKEN" }), { headers: { "content-type": "application/json" } });
  } });
  assert.equal(calls.length, 4); assert.ok(calls.every(u => u.startsWith("http://127.0.0.1:")));
  assert.equal(result.status, "RUNTIME_ROUTES_OBSERVED_NOT_FLOW_PROOF");
  assert.ok(!JSON.stringify(result).includes("PRIVATE_"));
  assert.equal(result.liveFlowWitness, "NOT_PERFORMED"); assert.equal(result.productionReady, false);
});
test("missing servers, sign-in pages, oversized bodies and invalid JSON never imply a witnessed flow", async () => {
  const responses = [new Response("login", { status: 401 }), new Response("x".repeat(16385),
    { headers: { "content-type": "application/json" } }), new Response("{bad",
    { headers: { "content-type": "application/json" } })];
  const r = await collect({ host, fetchImpl: async () => {
    if (responses.length) return responses.shift(); throw Error("unavailable");
  } });
  assert.equal(r.status, "NO_CODEC_ROUTE_OBSERVED"); assert.equal(r.observations.length, 4);
  assert.equal(r.pcmGovernanceAcceptance, "NOT_VERIFIED");
});
test("wrong host stops before network observation", async () => {
  let calls = 0;
  await assert.rejects(collect({ host: { ...host, platform: "linux" }, fetchImpl: () => { calls++; } }), /NATIVE_MAC/);
  assert.equal(calls, 0);
});
test("frontend inspection recognizes a legacy provider/capture contract mismatch without exporting source or credentials", async () => {
  const calls = [];
  const result = await collect({ host, inspectFrontend: true, fetchImpl: async (url, options) => {
    calls.push(url); assert.equal(options.credentials, "omit"); assert.equal(options.method, "GET");
    if (url.includes("/src/")) return new Response(url.includes("authContext")
      ? 'useLocalHubSession(); const privateFixture="DO_NOT_EXPORT";'
      : 'if (auth.authSource !== "platform") throw Error("blocked");',
    { headers: { "content-type": "application/javascript" } });
    return new Response("{}", { headers: { "content-type": "application/json" } });
  } });
  assert.equal(calls.length, 6);
  assert.equal(result.frontendSessionContract.status, "LEGACY_PROVIDER_MARKER_MISMATCH_OBSERVED");
  assert.equal(result.frontendSessionContract.sessionAuthorityVerified, false);
  assert.ok(!JSON.stringify(result).includes("DO_NOT_EXPORT"));
});
test("missing frontend source does not invent an authentication diagnosis", async () => {
  const result = await collect({ host, inspectFrontend: true, fetchImpl: async () => new Response("login", { status: 401 }) });
  assert.equal(result.frontendSessionContract.status, "REVIEW_SOURCE_MARKERS");
  assert.equal(result.frontendSessionContract.modules.provider.status, "SOURCE_UNAVAILABLE");
  assert.equal(result.frontendSessionContract.modules.provider.httpStatus, 401);
  assert.equal(result.frontendSessionContract.modules.provider.reason, "HTTP_NOT_OK");
});
test("frontend HTML fallback, missing source and connection failure remain distinguishable", async () => {
  for (const [send, expected] of [
    [async () => new Response("<html>PRIVATE_BODY</html>", { headers: { "content-type": "text/html" } }),
      { httpStatus: 200, responseType: "text/html", reason: "NOT_JAVASCRIPT" }],
    [async () => new Response("PRIVATE_BODY", { status: 404 }),
      { httpStatus: 404, responseType: "OTHER_OR_MISSING", reason: "HTTP_NOT_OK" }],
    [async () => { throw Error("PRIVATE_CONNECTION_DETAILS"); },
      { httpStatus: null, reason: "REQUEST_FAILED" }],
  ]) {
    const result = await collect({ host, inspectFrontend: true, fetchImpl: send });
    assert.equal(result.frontendSessionContract.status, "REVIEW_SOURCE_MARKERS");
    const observed = result.frontendSessionContract.modules.provider;
    for (const [key, value] of Object.entries(expected)) assert.equal(observed[key], value);
    assert.ok(!JSON.stringify(result).includes("PRIVATE_"));
    assert.equal(result.sessionAuthorityVerified, undefined);
    assert.equal(result.productionReady, false);
  }
});
test("copyable observer parses and disclosures preserve the old pin and activation boundary", () => {
  const { command } = build(), marker = "GP_NUCLEUS_RUNTIME_READONLY";
  new Function(command.slice(command.indexOf("\n") + 1, command.lastIndexOf(marker)));
  const html = render();
  assert.ok(html.includes("its inventory cannot attest these later installer/legal changes"));
  assert.ok(html.includes('liveFlowWitness: "NOT_PERFORMED"'));
  assert.ok(html.includes("Existing servers may log the requests"));
});
