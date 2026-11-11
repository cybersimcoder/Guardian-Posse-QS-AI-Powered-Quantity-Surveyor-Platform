import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import http from "node:http";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "pi-transport-security-"));
process.env.NODE_ENV = "test";
process.env.PI_FLEET_ROOT = path.join(temp, "state");
process.env.PI_FLEET_CONFIG = path.join(temp, "agent.json");
const agent = await import("./pi-fleet-agent.mjs");
agent.enableTestOwnerOverride();
const originalFetch = globalThis.fetch;
function config(apiBaseUrl = "https://hub.example") {
  fs.writeFileSync(process.env.PI_FLEET_CONFIG, JSON.stringify({
    apiBaseUrl, nodeId: "transport-test", role: "sovereign", label: "Fixture",
  }), { mode: 0o600 });
}
test.after(() => {
  globalThis.fetch = originalFetch;
  fs.rmSync(temp, { recursive: true, force: true });
});

test("enrollment disables redirects and rejects redirect replies", async () => {
  config();
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.redirect, "error");
    return { status: 307, ok: false, redirected: false };
  };
  await assert.rejects(agent.enroll("FIXTURE_TICKET"), /redirects/);
  assert.notEqual(JSON.parse(fs.readFileSync(process.env.PI_FLEET_CONFIG)).enrolled, true);
});

test("peer error bodies never appear in operator errors", async () => {
  config();
  globalThis.fetch = async () => ({
    status: 403, ok: false, json: async () => ({ error: "REFLECTED_TICKET_SECRET" }),
  });
  await assert.rejects(agent.enroll("FIXTURE_TICKET"), error =>
    error.message === "HTTP 403: request failed" && !error.message.includes("SECRET"));
});

test("a real redirect cannot forward enrollment to a second listener", async () => {
  globalThis.fetch = originalFetch;
  let receiverRequests = 0;
  const receiver = http.createServer((_req, res) => { receiverRequests++; res.end("{}"); });
  const redirect = http.createServer((_req, res) => {
    res.writeHead(307, { location: `http://127.0.0.1:${receiver.address().port}/stolen` });
    res.end();
  });
  const listen = server => new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const close = server => new Promise(resolve => server.close(resolve));
  await listen(receiver);
  await listen(redirect);
  try {
    config(`http://127.0.0.1:${redirect.address().port}`);
    await assert.rejects(agent.enroll("FIXTURE_ONLY"));
    assert.equal(receiverRequests, 0);
    assert.notEqual(JSON.parse(fs.readFileSync(process.env.PI_FLEET_CONFIG)).enrolled, true);
  } finally {
    await Promise.all([close(receiver), close(redirect)]);
  }
});
