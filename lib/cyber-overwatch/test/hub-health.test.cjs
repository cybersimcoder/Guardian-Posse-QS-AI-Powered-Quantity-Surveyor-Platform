const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { once } = require('node:events');
const test = require('node:test');
const { checkConfiguredHub } = require('../index.cjs');

test('checks only the configured health route without credentials', async (t) => {
  const requests = [];
  let mode = 'ok';
  const server = createServer((req, res) => {
    requests.push({ method: req.method, url: req.url, auth: req.headers.authorization, cookie: req.headers.cookie });
    res.setHeader('Content-Type', 'application/json');
    if (mode === 'redirect') res.writeHead(302, { Location: '/not-approved' });
    res.end(mode === 'large' ? 'x'.repeat(5000) : JSON.stringify({ status: mode }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const invalid of ['', `${base}/api?secret=x`, `${base}/api/api`, 'http://example.test/api', `${base}/different`]) {
    assert.equal((await checkConfiguredHub(invalid)).status, 'blocked');
  }
  assert.equal(requests.length, 0);
  const result = await checkConfiguredHub(`${base}/hub/api`);
  assert.equal(result.status, 'observed');
  assert.deepEqual(result.signals, { dns: 'not-applicable', connection: 'passed', tls: 'not-applicable', health: 'passed' });
  for (const [next, reason] of [['redirect', 'unexpected-response'], ['large', 'response-too-large'], ['wrong', 'unexpected-response']]) {
    mode = next;
    const rejected = await checkConfiguredHub(`${base}/hub/api`);
    assert.equal(rejected.status, 'failed');
    assert.equal(rejected.reason, reason);
  }
  assert.deepEqual(requests, Array.from({ length: 4 }, () => ({
    method: 'GET', url: '/hub/api/healthz', auth: undefined, cookie: undefined,
  })));
});

test('a listening server that never answers is not a healthy Hub', async (t) => {
  const server = createServer(() => {});
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }));
  const result = await checkConfiguredHub(`http://127.0.0.1:${server.address().port}/api`);
  assert.equal(result.status, 'unknown');
  assert.equal(result.reason, 'timeout');
  assert.equal(result.signals.connection, 'passed');
  assert.equal(result.signals.health, 'unknown');
});
