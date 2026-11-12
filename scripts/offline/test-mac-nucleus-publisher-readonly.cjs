"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto");
const { collect, mirrorSummary } = require("./mac-nucleus-publisher-readonly.cjs");
const { build, render } = require("./render-mac-nucleus-publisher-readonly.cjs");
const host = { platform: "darwin", arch: "arm64", node: 22, uid: process.getuid() };
const discover = () => { throw Error("unavailable"); };
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-publisher-check-"));
  for (const role of ["encoder", "decoder"]) {
    const directory = path.join(root, ".nucleus/credentials", role);
    fs.mkdirSync(directory, { recursive: true });
    const { publicKey } = crypto.generateKeyPairSync("ed25519");
    const pem = publicKey.export({ type: "spki", format: "pem" });
    fs.writeFileSync(path.join(directory, "public-key.pem"), pem);
    fs.writeFileSync(path.join(directory, "enrollment-request.json"), JSON.stringify({
      mode: role, nodeId: `PRIVATE_NODE_${role}`, credentialId: "PRIVATE_CREDENTIAL",
      publicKeyPem: pem, fingerprint: crypto.createHash("sha256")
        .update(publicKey.export({ type: "spki", format: "der" })).digest("hex"),
    }));
    fs.writeFileSync(path.join(directory, "credential-state.json"), "PRIVATE_STATE_MUST_NOT_BE_READ");
  }
  return root;
}
const response = (role, extra = {}) => new Response(JSON.stringify({
  ok: true, mode: role, nodeId: `PRIVATE_NODE_${role}`, token: "PRIVATE_TOKEN", ...extra,
}), { headers: { "content-type": "application/json" } });
test("wrong host and sudo stop before reads or network", async () => {
  for (const invalid of [{ ...host, platform: "linux" }, { ...host, uid: 0 }, { ...host, node: 20 }])
    await assert.rejects(collect({ host: invalid, discover: () => assert.fail("discovery"),
      fetchImpl: () => assert.fail("network") }), /NATIVE_MAC/);
});
test("public identity and four bounded GETs preserve privacy and do not invent signer proof", async () => {
  const root = fixture(), calls = [];
  try {
    const report = await collect({ host, runtimeRoot: root, discover,
      fetchImpl: async (url, options) => {
        calls.push(url); assert.equal(options.method, "GET");
        assert.equal(options.redirect, "error"); assert.equal(options.credentials, "omit");
        assert.equal(options.headers.Authorization, undefined);
        return response(url.includes(":7340") ? "encoder" : "decoder", { telemetryMirror: null });
      } });
    assert.equal(calls.length, 4);
    assert.ok(calls.every(url => /^http:\/\/127\.0\.0\.1:734[01]\/(health|status)$/.test(url)));
    assert.ok(report.roles.every(r => r.publicIdentity.state === "PUBLIC_RECORD_VALIDATED"));
    assert.ok(report.roles.every(r => r.health.nodeIdentifierCorrespondence === "REPORTED_NODE_ID_MATCH_NOT_SIGNER_PROOF"));
    assert.equal(report.roles[0].status.mirror.observation, "MIRROR_NOT_CONFIGURED");
    assert.equal(report.publicRoleKeySeparation, "DISTINCT_PUBLIC_KEYS_NOT_RUNNING_SIGNER_PROOF");
    const serialized = JSON.stringify(report);
    assert.ok(!serialized.includes("PRIVATE_")); assert.ok(!serialized.includes(root));
    assert.equal(report.productionReady, false); assert.equal(report.filesWritten, false);
    assert.equal(report.privateKeysAccessed, false); assert.equal(report.telemetrySent, false);
  } finally { fs.rmSync(root, { recursive: true }); }
});
test("protected status stays unknown, not down, and is not retried with a token", async () => {
  const report = await collect({ host, discover,
    fetchImpl: async url => url.endsWith("/health") ? response(url.includes(":7340") ? "encoder" : "decoder")
      : new Response("PRIVATE_ERROR", { status: 401 }) });
  assert.equal(report.runtimeDiscovery, "UNRESOLVED");
  assert.ok(report.roles.every(r => r.status.observation === "AUTHORIZATION_REQUIRED_NOT_EVIDENCE_OF_DOWN"));
  assert.ok(report.roles.every(r => r.portSource === "SDK_DEFAULT_HINT_NOT_VERIFIED_CONFIGURATION"));
  assert.ok(!JSON.stringify(report).includes("PRIVATE_"));
});
test("unsafe public-file symlinks never disclose or validate their target", async () => {
  const root = fixture();
  try {
    const target = path.join(root, ".nucleus/credentials/encoder/public-key.pem");
    fs.unlinkSync(target); fs.symlinkSync(path.join(root, ".nucleus/credentials/encoder/credential-state.json"), target);
    const report = await collect({ host, runtimeRoot: root, discover, fetchImpl: async () => new Response("", { status: 403 }) });
    assert.equal(report.roles[0].publicIdentity.state, "PUBLIC_RECORD_UNSAFE_OR_INVALID");
    assert.ok(!JSON.stringify(report).includes("PRIVATE_"));
  } finally { fs.rmSync(root, { recursive: true }); }
});
test("explicit invalid or duplicate ports fail closed", async () => {
  for (const options of [{ encoderPort: "7340/x" }, { encoderPort: 0 }, { encoderPort: 9000, decoderPort: 9000 }])
    await assert.rejects(collect({ host, discover, fetchImpl: () => assert.fail("network"), ...options }));
});
test("unowned discovered roots stay unresolved and public records are never adopted", async () => {
  const root = fixture();
  try {
    const report = await collect({ host: { ...host, uid: host.uid + 1 },
      discover: (_file, key) => {
        if (key === "WorkingDirectory") return root;
        throw Error("ports unavailable");
      }, fetchImpl: async () => new Response("", { status: 401 }) });
    assert.equal(report.runtimeDiscovery, "UNRESOLVED");
    assert.ok(report.roles.every(r => r.publicIdentity.state === "RUNTIME_ROOT_UNRESOLVED"));
  } finally { fs.rmSync(root, { recursive: true }); }
});
test("explicit actual ports are respected without scanning alternatives", async () => {
  const calls = [];
  await collect({ host, discover, encoderPort: 17340, decoderPort: 17341,
    fetchImpl: async url => { calls.push(url); return new Response("", { status: 401 }); } });
  assert.deepEqual(calls, ["http://127.0.0.1:17340/health", "http://127.0.0.1:17340/status",
    "http://127.0.0.1:17341/health", "http://127.0.0.1:17341/status"]);
});
test("oversized bodies, wrong roles, login pages and redirects never become observations", async () => {
  const replies = [new Response("x".repeat(16385), { headers: { "content-type": "application/json" } }),
    response("decoder"), new Response("<html>PRIVATE</html>"), new Response("", { status: 302 })];
  const report = await collect({ host, discover, fetchImpl: async () => replies.shift() });
  assert.ok(report.roles.every(r => r.health.observation !== "REPORTED_ROLE_STATUS" &&
    r.status.observation !== "REPORTED_ROLE_STATUS"));
});
test("mirror projection reports only bounded counters and sanitized errors", () => {
  const now = Date.now(), mirror = { destination: "https://receiver.invalid/api", state: "delivery-error",
    queuedEvents: 2, accepted: { heartbeat: 3, receipt: 1 }, issued: { heartbeat: 5, receipt: 2 },
    lastAcknowledgedAt: new Date(now - 61000).toISOString(), errorCode: "PRIVATE_ERROR",
    acceptance: "receiver-acknowledgement-only", privateKey: "PRIVATE_KEY" };
  const result = mirrorSummary({ telemetryMirror: mirror }, now);
  assert.equal(result.acknowledgementAge, "HISTORICAL_REPORTED");
  assert.equal(result.errorCode, "UNCLASSIFIED_REDACTED");
  assert.ok(!JSON.stringify(result).includes("PRIVATE_"));
  assert.ok(!JSON.stringify(result).includes("receiver.invalid"));
  assert.equal(mirrorSummary({ telemetryMirror: { ...mirror, queuedEvents: -1 } }, now).observation, "MIRROR_STATUS_INVALID");
  assert.equal(mirrorSummary({ telemetryMirror: { ...mirror, destination: "https://user:secret@receiver.invalid" } }, now).observation, "MIRROR_STATUS_INVALID");
});
test("copy/paste document has parseable complete command and honest scope", () => {
  const { command } = build();
  assert.ok(command.startsWith("/usr/bin/env -u NODE_OPTIONS -u NODE_PATH -u NODE_USE_ENV_PROXY "));
  for (const key of ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"])
    assert.ok(command.split("\n")[0].includes(`-u ${key}`));
  new Function(command.slice(command.indexOf("\n") + 1, command.lastIndexOf("GP_MAC_PUBLISHER_READONLY")));
  const html = render();
  assert.ok(html.includes("without sudo")); assert.ok(html.includes("protected status route may return 401/403"));
  assert.ok(html.includes("productionReady: false")); assert.ok(html.includes("Existing servers may log"));
  assert.ok(!command.includes("find-generic-password"));
  assert.ok(html.includes("stop; do not install or upgrade tools"));
});
