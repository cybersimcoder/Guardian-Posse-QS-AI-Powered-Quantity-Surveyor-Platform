import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "pi-fleet-local-evidence-"));
const root = path.join(temp, "state");
const spool = path.join(root, "spool");
const configFile = path.join(temp, "agent.json");
const nodeId = "pi-evidence-test";
const keyId = `${nodeId}-ed25519`;
process.env.NODE_ENV = "test";
process.env.PI_FLEET_ROOT = root;
process.env.PI_FLEET_CONFIG = configFile;
const agent = await import("./pi-fleet-agent.mjs?local-evidence-test");
agent.enableTestOwnerOverride();
fs.mkdirSync(spool, { recursive: true, mode: 0o700 });
fs.chmodSync(root, 0o700);
fs.chmodSync(spool, 0o700);
fs.writeFileSync(configFile, JSON.stringify({
  apiBaseUrl: "https://hub.example",
  nodeId,
  keyId,
  role: "pentest",
  label: "Evidence Pi",
  enrolled: true,
  ticket: "MUST_NOT_BE_EXPOSED",
  privatePayload: "MUST_NOT_BE_EXPOSED",
}) + "\n", { mode: 0o600 });
fs.chmodSync(configFile, 0o600);

try {
  const empty = agent.localEvidenceStatus();
  assert.equal(empty.enrollment, "configured");
  assert.equal(empty.chainJournal, "unavailable");
  assert.equal(empty.chainTip, null);
  assert.equal(empty.reportedAcceptance, null);
  assert.equal(empty.spool.receipts, 0);
  assert.equal(typeof empty.capturedAt, "string");
  assert.equal(empty.network.status, "not_observed");
  assert.equal(empty.governance.activeActionsAuthorized, false);
  assert.equal(empty.governance.hubAdmission, "not_established_by_this_view");
  fs.symlinkSync(temp, path.join(root, "network-governance"));
  assert.equal(agent.localEvidenceStatus().network.status, "unavailable");
  assert.equal(agent.localEvidenceStatus().spool.receipts, 0);
  fs.unlinkSync(path.join(root, "network-governance"));

  const acceptedHash = "a".repeat(64);
  const issuedAt = new Date().toISOString();
  const verifiedAt = new Date().toISOString();
  fs.writeFileSync(path.join(root, "chain.json"), JSON.stringify({
    epochSeq: 4,
    receiptHash: acceptedHash,
    lastAcceptedHeartbeat: { nodeId, keyId, issuedAt, verifiedAt, receiptHash: acceptedHash },
  }) + "\n", { mode: 0o600 });
  fs.chmodSync(path.join(root, "chain.json"), 0o600);
  fs.writeFileSync(path.join(spool, "00000000000000000005.json"),
    '{"payload":"PRIVATE_PAYLOAD_DO_NOT_RETURN"}\n', { mode: 0o600 });
  fs.chmodSync(path.join(spool, "00000000000000000005.json"), 0o600);
  const populated = agent.localEvidenceStatus();
  assert.equal(populated.transportSecurity, "authenticated_tls");
  assert.equal(populated.acceptanceInterpretation,
    "TLS-authenticated Hub response plus locally signed receipt; not proof of hardware identity.");
  assert.deepEqual(populated.chainTip, { sequence: 4, hash: acceptedHash });
  assert.deepEqual(populated.reportedAcceptance, {
    issuedAt, verifiedAt, sequence: 4, hash: acceptedHash,
  });
  assert.equal(populated.reportedAcceptanceFresh, true);
  assert.equal(populated.spool.receipts, 1);
  assert.ok(populated.spool.bytes > 0);
  assert.equal(JSON.stringify(populated).includes("PRIVATE_PAYLOAD"), false);
  assert.equal(JSON.stringify(populated).includes("MUST_NOT_BE_EXPOSED"), false);
  assert.equal(JSON.stringify(populated).includes(temp), false);

  const config = JSON.parse(fs.readFileSync(configFile, "utf8"));
  config.apiBaseUrl = "http://192.168.1.20:8080";
  fs.writeFileSync(configFile, JSON.stringify(config) + "\n", { mode: 0o600 });
  fs.chmodSync(configFile, 0o600);
  const insecureTransport = agent.localEvidenceStatus();
  assert.equal(insecureTransport.transportSecurity, "unauthenticated_http");
  assert.equal(insecureTransport.acceptanceInterpretation,
    "Reported acceptance over unauthenticated HTTP; not proof of Hub acceptance.");
  assert.ok(insecureTransport.reportedAcceptance);
  config.apiBaseUrl = "https://hub.example";
  fs.writeFileSync(configFile, JSON.stringify(config) + "\n", { mode: 0o600 });
  fs.chmodSync(configFile, 0o600);

  const malformed = path.join(root, "chain.json");
  fs.writeFileSync(malformed, "{bad\n", { mode: 0o600 });
  fs.chmodSync(malformed, 0o600);
  assert.throws(() => agent.localEvidenceStatus(), /malformed/);
  fs.writeFileSync(malformed, JSON.stringify({
    epochSeq: 4, receiptHash: acceptedHash,
    lastAcceptedHeartbeat: { nodeId, keyId, issuedAt, verifiedAt, receiptHash: "b".repeat(64) },
  }), { mode: 0o600 });
  fs.chmodSync(malformed, 0o600);
  assert.throws(() => agent.localEvidenceStatus(), /inconsistent/);
  fs.writeFileSync(malformed, JSON.stringify({
    epochSeq: 4, receiptHash: acceptedHash,
    lastAcceptedHeartbeat: { nodeId, keyId, issuedAt, verifiedAt, receiptHash: acceptedHash },
  }), { mode: 0o600 });
  fs.chmodSync(malformed, 0o600);

  const badSpoolFile = path.join(spool, "00000000000000000006.json");
  fs.symlinkSync(malformed, badSpoolFile);
  assert.throws(() => agent.localEvidenceStatus(), /unsafe/);
  fs.unlinkSync(badSpoolFile);
  assert.throws(() => agent.createLocalEvidenceServer({ host: "0.0.0.0", port: 8765 }), /loopback/);

  const probe = net.createServer();
  await new Promise(resolve => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const server = await agent.startLocalEvidenceServer({ host: "127.0.0.1", port });
  try {
    const page = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /Read-only, on-device view/);
    assert.match(html, /data\.acceptanceInterpretation/);
    const response = await fetch(`http://127.0.0.1:${port}/api/status`);
    assert.equal(response.status, 200);
    const secureBody = await response.json();
    assert.equal(secureBody.transportSecurity, "authenticated_tls");
    assert.match(secureBody.acceptanceInterpretation, /TLS-authenticated Hub response plus locally signed receipt/);
    assert.match(JSON.stringify(secureBody), /"sequence":4/);
    const reboundStatus = await new Promise((resolve, reject) => {
      const request = http.get(`http://127.0.0.1:${port}/api/status`,
        { headers: { host: `untrusted.example:${port}` } }, response => {
          response.resume(); resolve(response.statusCode);
        });
      request.on("error", reject);
    });
    assert.equal(reboundStatus, 403);
    const forwardedStatus = await new Promise((resolve, reject) => {
      const request = http.get(`http://127.0.0.1:${port}/api/status`,
        { headers: { host: "127.0.0.1:18765" } }, response => {
          response.resume(); resolve(response.statusCode);
        });
      request.on("error", reject);
    });
    assert.equal(forwardedStatus, 200, "a different local SSH-forward port remains usable");
    const crossOrigin = await fetch(`http://127.0.0.1:${port}/api/status`,
      { headers: { origin: "https://untrusted.example" } });
    assert.equal(crossOrigin.status, 403);
    const crossSite = await fetch(`http://127.0.0.1:${port}/api/status`,
      { headers: { "sec-fetch-site": "cross-site" } });
    assert.equal(crossSite.status, 403);
    const httpConfig = JSON.parse(fs.readFileSync(configFile, "utf8"));
    httpConfig.apiBaseUrl = "http://192.168.1.20:8080";
    fs.writeFileSync(configFile, JSON.stringify(httpConfig) + "\n", { mode: 0o600 });
    fs.chmodSync(configFile, 0o600);
    const httpResponse = await fetch(`http://127.0.0.1:${port}/api/status`);
    const httpBody = await httpResponse.json();
    assert.equal(httpBody.transportSecurity, "unauthenticated_http");
    assert.match(httpBody.acceptanceInterpretation,
      /Reported acceptance over unauthenticated HTTP; not proof of Hub acceptance/);
    assert.equal(JSON.stringify(httpBody).includes("PRIVATE_PAYLOAD"), false);
    assert.equal(JSON.stringify(httpBody).includes("MUST_NOT_BE_EXPOSED"), false);
    const post = await fetch(`http://127.0.0.1:${port}/api/status`, { method: "POST" });
    assert.equal(post.status, 405);
    const notFound = await fetch(`http://127.0.0.1:${port}/private`);
    assert.equal(notFound.status, 404);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
  process.stdout.write("Pi fleet local evidence tests passed\n");
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}