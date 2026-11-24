import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NativeConnectors } from "../dist/connectors.js";
import { SkillGovernance, APPROVAL_WINDOW_MS } from "../dist/skill-governance.js";

const hook = "https://hooks.zapier.com/hooks/catch/12345/fixtureSecret/";
const tool = {
  name: "read_status", description: "Read the test service status",
  annotations: { readOnlyHint: true },
  inputSchema: { type: "object", properties: { site: { type: "string" } }, required: ["site"] },
};

async function fixture(t) {
  const state = { zap: [], calls: [], methods: [], tool: { ...tool }, online: true, httpStatus: 200, rpcError: false };
  const server = createServer(async (req, res) => {
    try {
      if (req.method === "DELETE") { res.writeHead(405).end(); return; }
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw);
      if (req.url === "/zap") {
        state.zap.push(body);
        res.writeHead(state.httpStatus, { "Content-Type": "text/plain", Location: "/never" }).end(`test response ${hook}`);
        return;
      }
      state.methods.push(body.method);
      if (body.method !== "initialize") assert.equal(req.headers["mcp-session-id"], "fixture-session");
      if (body.method === "notifications/initialized") { res.writeHead(202).end(); return; }
      let result;
      switch (body.method) {
        case "initialize":
          res.setHeader("Mcp-Session-Id", "fixture-session");
          result = { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "fixture", version: "1" } };
          break;
        case "tools/list":
          result = { tools: [state.tool, { name: "mutate", annotations: { readOnlyHint: false } }] };
          break;
        case "tools/call":
          state.calls.push(body.params);
          result = { isError: state.rpcError, content: [{ type: "text", text: "<b>Untrusted data</b>" }] };
          break;
        default: throw new Error("Unexpected network method.");
      }
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result }));
    } catch { res.writeHead(500).end(); }
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const endpoint = `http://127.0.0.1:${server.address().port}/mcp`;
  const root = await mkdtemp(path.join(os.tmpdir(), "lsoa-connectors-"));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  });
  let clock = Date.now();
  const controls = { authorize: async () => "hash-only", advance: () => { clock += APPROVAL_WINDOW_MS; } };
  const governor = new SkillGovernance({ root, key: async () => Buffer.alloc(32, 17), runtimeHash: async () => "fixture",
    now: () => clock, authorize: (...args) => controls.authorize(...args) });
  const connector = new NativeConnectors(governor, async (url, init) => {
    if (!state.online) throw new TypeError("Fixture offline");
    assert.equal(init.redirect, "manual");
    return fetch(url === hook ? endpoint.replace("/mcp", "/zap") : url, init);
  });
  const configureMcp = () => connector.configure("mcp", endpoint, tool.name, '{"site":"demo"}');
  return { state, controls, governor, connector, configureMcp, root, endpoint };
}

test("test Zap reviews exact one-shot payload, records real HTTP response and redacts the hook", async t => {
  const { connector: c, governor, state, controls, root } = await fixture(t);
  assert.equal(c.dryRun().sent, false);
  assert.equal(state.zap.length, 0);
  await assert.rejects(c.configure("zapier", "https://hooks.zapier.com.example.org/hooks/catch/123/test"), /HTTPS Catch Hook/);
  await c.configure("zapier", hook);
  const draft = c.dryRun();
  controls.authorize = async (skill, request) => {
    assert.equal(skill, "connector.zapier.send");
    assert.ok(request.connectorReview.includes(hook));
    assert.ok(request.connectorReview.includes(draft.payload));
    return "retain"; // Connector custody remains hash-only even with this response.
  };
  const pending = c.send(draft.id);
  await assert.rejects(c.send(draft.id), /consumed/);
  const result = await pending;
  assert.deepEqual(state.zap, [JSON.parse(draft.payload)]);
  assert.equal(result.sent, "http-response-observed");
  assert.equal(result.accepted, "http-accepted");
  assert.equal(result.downstreamCompletion, "not-verified");
  assert.match(result.response, /test response/);
  assert.doesNotMatch(JSON.stringify(result), /fixtureSecret/);
  assert.equal(result.receipt.retained, false);
  assert.equal(result.receipt.meta.connectorOutcome.eventId, draft.id);
  assert.equal((await governor.verify()).valid, true);
  assert.doesNotMatch(await readFile(path.join(root, "ledger.jsonl"), "utf8"), /fixtureSecret|test response/);
});

test("Zapier rejects denied, stale, revoked, changed and disconnected approvals without sending", async t => {
  const { connector: c, controls, governor, state } = await fixture(t);
  await c.configure("zapier", hook);
  for (const authorize of [
    async () => "deny",
    async () => { controls.advance(); return "hash-only"; },
    async () => {
      await governor.setSkillEnabled("connector.zapier.send", false);
      await governor.setSkillEnabled("connector.zapier.send", true);
      return "hash-only";
    },
    async () => { c.dryRun(); return "hash-only"; },
    async () => { await c.disconnect("zapier"); return "hash-only"; },
  ]) {
    const draft = c.dryRun();
    controls.authorize = authorize;
    await assert.rejects(c.send(draft.id), /denied/);
  }
  assert.equal(state.zap.length, 0);
  assert.equal(c.status().zapier.state, "disconnected");
  assert.equal((await governor.status()).events.filter(row => row.skillId === "connector.zapier.send" && row.phase === "denied").length, 5);
});

test("Zapier offline and HTTP rejection are explicit; reconnect cannot replay", async t => {
  const { connector: c, state } = await fixture(t);
  await c.configure("zapier", hook);
  const old = c.dryRun();
  state.online = false;
  const offline = await c.send(old.id);
  assert.equal(offline.sent, "unknown");
  assert.equal(offline.accepted, "unknown");
  state.online = true;
  await c.disconnect("zapier");
  await c.configure("zapier", hook);
  await assert.rejects(c.send(old.id), /stale/);
  assert.equal(state.zap.length, 0);
  state.httpStatus = 302;
  const refused = await c.send(c.dryRun().id);
  assert.equal(refused.httpStatus, 302);
  assert.equal(refused.accepted, "not-confirmed");
  assert.equal(state.zap.length, 1);
});

test("MCP negotiates, lists, then executes precisely one pinned read with a real JSON-RPC response", async t => {
  const { connector: c, governor, state, controls, configureMcp } = await fixture(t);
  await configureMcp();
  assert.equal(state.methods.length, 0);
  assert.equal((await c.discover()).state, "tool-allowlisted");
  assert.deepEqual(state.methods, ["initialize", "notifications/initialized", "tools/list"]);
  assert.equal(state.calls.length, 0);
  const id = c.status().mcp.requestId;
  controls.authorize = async (skill, request) => {
    assert.equal(skill, "connector.mcp.read");
    assert.match(request.connectorReview, /read_status[\s\S]*\{"site":"demo"\}/);
    return "hash-only";
  };
  const pending = c.read(id);
  await assert.rejects(c.read(id), /Discover/);
  const result = await pending;
  assert.deepEqual(state.calls, [{ name: "read_status", arguments: { site: "demo" } }]);
  assert.equal(result.state, "tool-result-received");
  assert.equal(result.untrustedOutput.content[0].text, "<b>Untrusted data</b>");
  assert.equal(result.receipt.meta.connectorOutcome.requestId, id);
  assert.equal((await governor.verify()).valid, true);
});

test("MCP rejects expired and revoked approval, descriptor drift, write tools and offline replay", async t => {
  const { connector: c, state, controls, governor, configureMcp, endpoint } = await fixture(t);
  await configureMcp();
  for (const authorize of [
    async () => "deny",
    async () => { controls.advance(); return "hash-only"; },
    async () => { await governor.setPaused(true); await governor.setPaused(false); return "hash-only"; },
    async () => { await c.disconnect("mcp"); return "hash-only"; },
  ]) {
    controls.authorize = async () => "hash-only";
    await c.discover();
    controls.authorize = authorize;
    await assert.rejects(c.read(c.status().mcp.requestId), /denied/);
  }
  controls.authorize = async () => "hash-only";
  await configureMcp();
  await c.discover();
  state.tool.description = "Changed since review";
  const drift = await c.read(c.status().mcp.requestId);
  assert.equal(drift.state, "execution-failed");
  assert.match(drift.error, /changed/);
  await c.discover();
  state.online = false;
  const old = c.status().mcp.requestId;
  const offline = await c.read(old);
  assert.equal(offline.toolAttempted, false);
  assert.match(offline.error, /no HTTP response/);
  state.online = true;
  await c.discover();
  await assert.rejects(c.read(old), /Discover/);
  assert.equal(state.calls.length, 0);
  state.rpcError = true;
  assert.equal((await c.read(c.status().mcp.requestId)).state, "tool-reported-error");
  await c.configure("mcp", endpoint, "mutate", "{}");
  assert.equal((await c.discover()).state, "discovery-failed");
  assert.equal(c.status().mcp.requestId, null);
  assert.equal(state.calls.length, 1);
});
