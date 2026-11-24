import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { request } from "node:http";
import { createTestServer, TEST_STATUS } from "../scripts/mcp-local-test-server.mjs";
import { openMcp } from "../dist/connector-transport.js";

async function setup(t) {
  const events = [];
  const server = createTestServer(event => events.push(event));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  });
  const endpoint = `http://127.0.0.1:${server.address().port}/mcp`;
  const authority = { signal: new AbortController().signal, assertAuthority() {} };
  return { endpoint, events, authority, server };
}

test("standalone helper matches Jacob's actual MCP transport and executes only one exact synthetic read", async t => {
  const { endpoint, events, authority } = await setup(t);
  const client = await openMcp(fetch, endpoint, authority);
  const descriptor = await client.descriptor("read_test_status");
  assert.match(descriptor.hash, /^[a-f0-9]{64}$/);
  assert.equal(events.filter(event => event.startsWith("READ EXECUTED")).length, 0);
  const result = await client.read("read_test_status", { label: "jacob-test" });
  assert.equal(result.toolReportedError, false);
  assert.equal(result.untrustedOutput.content[0].text, TEST_STATUS);
  assert.equal(events.filter(event => event.startsWith("READ EXECUTED")).length, 1);
  client.close();
});

test("helper rejects origins, host rebinding, wrong tools, altered arguments and oversized requests", async t => {
  const { endpoint, events } = await setup(t);
  const body = { jsonrpc: "2.0", id: "fixture", method: "tools/call", params: { name: "read_test_status", arguments: { label: "jacob-test" } } };
  const post = (value, headers = {}) => fetch(endpoint, {
    method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(value),
  });
  assert.equal((await post(body, { Origin: "https://example.invalid" })).status, 403);
  const rebound = await new Promise((resolve, reject) => {
    const req = request(endpoint, { method: "POST", headers: { Host: "example.invalid", "Content-Type": "application/json" } },
      res => { res.resume(); resolve(res.statusCode); });
    req.on("error", reject);
    req.end(JSON.stringify(body));
  });
  assert.equal(rebound, 403);
  assert.equal((await post(body, { Authorization: "Bearer fixture-not-a-secret" })).status, 400);
  for (const params of [
    { name: "shell", arguments: {} },
    { name: "read_test_status", arguments: { label: "other" } },
    { name: "read_test_status", arguments: { label: "jacob-test", extra: true } },
  ]) assert.equal((await post({ ...body, params })).status, 400);
  assert.equal((await post({ ...body, method: "resources/read" })).status, 400);
  assert.equal((await post({ padding: "a".repeat(5000) })).status, 413);
  assert.equal((await fetch(endpoint)).status, 400);
  assert.equal(events.filter(event => event.startsWith("READ EXECUTED")).length, 0);
});
