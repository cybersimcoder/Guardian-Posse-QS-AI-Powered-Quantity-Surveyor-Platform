'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const helper = require('./edge-hosted-presence.cjs');

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-hosted-presence-test-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const root = path.join(directory, helper.ROOT_NAME);
  const legacy = path.join(directory, '.guardian-posse-edge');
  fs.mkdirSync(legacy);
  fs.writeFileSync(path.join(legacy, 'heartbeat.js'), 'legacy sentinel');
  const config = helper.prepare(root, 'https://hub.example.test/api-server');
  return { directory, root, legacy, config };
}
function reply(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}
function accepted(nodeId) {
  return { ok: true, nodeId, status: 'online', lastSeen: new Date().toISOString() };
}

test('prepares separate private state and never overwrites legacy or companion keys', t => {
  const { root, legacy, config } = fixture(t);
  assert.match(config.nodeId, /^GP-EdgeHosted-[a-f0-9]{24}$/);
  assert.equal(fs.statSync(path.join(root, 'private.pem')).mode & 0o777, 0o600);
  assert.equal(fs.statSync(root).mode & 0o777, 0o700);
  const original = fs.readFileSync(path.join(root, 'private.pem'));
  assert.throws(() => helper.prepare(root, config.hubBase), /EEXIST/);
  assert.deepEqual(fs.readFileSync(path.join(root, 'private.pem')), original);
  assert.equal(fs.readFileSync(path.join(legacy, 'heartbeat.js'), 'utf8'), 'legacy sentinel');
});

test('rejects cleartext, credentials, queries, fragments and unrelated API paths', () => {
  for (const url of ['http://10.0.0.1:8080', 'https://user:password@hub.test',
    'https://hub.test?token=secret', 'https://hub.test#secret', 'https://hub.test/unrelated']) {
    assert.throws(() => helper.hubBase(url));
  }
  assert.equal(helper.hubBase('https://hub.test/api-server/'), 'https://hub.test/api-server');
});

test('signs exact metadata-only bytes, persists sequence and forbids redirects', async t => {
  const { root, config } = fixture(t);
  const observed = [];
  const request = async (url, options) => {
    assert.equal(url, config.hubBase + '/api/telemetry/edge/signed-heartbeat');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.authorization, undefined);
    const { signature, ...body } = JSON.parse(options.body);
    assert.deepEqual(Object.keys(body), ['nodeId', 'sequence', 'timestamp', 'nonce']);
    assert.equal(crypto.verify(null, Buffer.from(JSON.stringify(body)),
      fs.readFileSync(path.join(root, 'public.pem')), Buffer.from(signature, 'base64')), true);
    observed.push(body.sequence);
    return reply(200, accepted(config.nodeId));
  };
  await helper.beat(root, request);
  await helper.beat(root, request);
  assert.deepEqual(observed, [1, 2]);
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'sequence.json'))), 2);
});

test('pairs once with exact public key then records only historical acknowledgement', async t => {
  const { root, config } = fixture(t);
  const credential = 'fixture-pairing-credential-00000000000000000';
  let enrolled = false;
  await helper.pair(root, async () => credential, async (url, options) => {
    if (url.endsWith('/enroll')) {
      const body = JSON.parse(options.body);
      assert.deepEqual(Object.keys(body), ['nodeId', 'pairingCredential', 'publicKeyPem']);
      assert.equal(body.pairingCredential, credential);
      enrolled = true;
      return reply(201, { ok: true, nodeId: config.nodeId, keyFingerprint: config.keyFingerprint });
    }
    return enrolled ? reply(200, accepted(config.nodeId)) : reply(403, {});
  });
  const record = JSON.parse(fs.readFileSync(path.join(root, 'enrollment.json')));
  assert.equal(record.qualification, 'NOT_QUALIFIED');
  assert.equal(record.componentHealth, 'UNKNOWN');
  for (const file of fs.readdirSync(root)) {
    if (fs.statSync(path.join(root, file)).isFile()) assert.equal(fs.readFileSync(path.join(root, file), 'utf8').includes(credential), false);
  }
});

test('recovers lost enrollment replies and restarts with retained keys, never a new claim', async t => {
  const { root, config } = fixture(t);
  let enrolled = false;
  let issued = 0;
  const request = async url => {
    if (url.endsWith('/enroll')) {
      issued++; enrolled = true; throw new Error('lost reply');
    }
    return enrolled ? reply(200, accepted(config.nodeId)) : reply(403, {});
  };
  await helper.pair(root, async () => 'fixture-pairing-credential-00000000000000000', request);
  await helper.pair(root, async () => { throw new Error('must not ask for another credential'); }, request);
  assert.equal(issued, 1);
  assert.equal(helper.load(root).config.nodeId, config.nodeId);
});

test('denied enrollment, malformed acknowledgements and counter loss never become successful pairing', async t => {
  const { root } = fixture(t);
  await assert.rejects(helper.pair(root, async () => 'fixture-pairing-credential-00000000000000000',
    async () => reply(403, {})), /Hub HTTP 403/);
  assert.equal(fs.existsSync(path.join(root, 'enrollment.json')), false);
  await assert.rejects(helper.beat(root, async () => reply(200, accepted('wrong-node'))), /acknowledgement/);
  fs.unlinkSync(path.join(root, 'sequence.json'));
  await assert.rejects(helper.beat(root), /ENOENT/);
  assert.equal(fs.existsSync(path.join(root, 'enrollment.json')), false);
});

test('changed keys and permissive private files fail closed', t => {
  const { root } = fixture(t);
  fs.chmodSync(path.join(root, 'private.pem'), 0o644);
  assert.throws(() => helper.load(root), /private regular files/);
  fs.chmodSync(path.join(root, 'private.pem'), 0o600);
  const other = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(path.join(root, 'public.pem'), other.publicKey.export({ type: 'spki', format: 'pem' }));
  assert.throws(() => helper.load(root), /continuity/);
});

test('launchd uses an independent label and escaped absolute paths without credentials', () => {
  const plist = helper.launchAgent('/Users/test A&B/' + helper.ROOT_NAME, '/Users/test A&B', '/opt/node/bin/node');
  assert.match(plist, /com\.guardianposse\.edge-hosted-presence/);
  assert.match(plist, /test A&amp;B/);
  assert.match(plist, /<string>run<\/string>/);
  assert.doesNotMatch(plist, /edge-heartbeat\.plist|nginx|pairingCredential|private\.pem|KOJIE_API_KEY/);
});