"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { webIndex } = require("./apply-mac-hub-ui-repair.cjs");

async function server(t, handler) {
  const sockets = new Set();
  const app = http.createServer(handler);
  app.on("connection", socket => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  await new Promise(resolve => app.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    for (const socket of sockets) socket.destroy();
    await new Promise(resolve => app.close(resolve));
  });
  return app.address().port;
}

test("each probe opens a fresh socket and returns exact bytes without global fetch", async t => {
  const connections = [];
  const port = await server(t, (req, res) => {
    connections.push(req.socket.remotePort);
    assert.equal(req.headers.connection, "close");
    assert.equal(req.headers["accept-encoding"], "identity");
    res.end(Buffer.from([60, 104, 116, 109, 108, 62, 0, 255]));
  });
  const first = await webIndex({ port });
  const second = await webIndex({ port });
  assert.deepEqual(first, Buffer.from([60, 104, 116, 109, 108, 62, 0, 255]));
  assert.deepEqual(second, first);
  assert.equal(connections.length, 2);
  assert.notEqual(connections[0], connections[1]);
});
test("redirects fail closed instead of following a different web binding", async t => {
  const port = await server(t, (_, res) => {
    res.writeHead(302, { Location: "http://example.invalid/" }); res.end();
  });
  await assert.rejects(webIndex({ port }), { code: "WEB_HTTP_302" });
});
test("non-success HTTP responses are not accepted as browser pages", async t => {
  const port = await server(t, (_, res) => { res.writeHead(503); res.end("unavailable"); });
  await assert.rejects(webIndex({ port }), { code: "WEB_HTTP_503" });
});
test("response byte limit is enforced while streaming", async t => {
  const port = await server(t, (_, res) => res.end(Buffer.alloc(1024 * 1024 + 1)));
  await assert.rejects(webIndex({ port }), { code: "WEB_RESPONSE_TOO_LARGE" });
});
test("a stalled response has an absolute deadline", async t => {
  const port = await server(t, (_, res) => { res.writeHead(200); res.write("partial"); });
  await assert.rejects(webIndex({ port, timeoutMs: 100 }), { code: "WEB_TIMEOUT" });
});
test("a dropped connection reports the actual network error", async t => {
  const port = await server(t, req => req.socket.destroy());
  await assert.rejects(webIndex({ port }), { code: "ECONNRESET" });
});
