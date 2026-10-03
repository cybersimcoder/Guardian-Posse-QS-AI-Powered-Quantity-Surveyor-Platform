#!/usr/bin/env node
'use strict';
// Operator-installed presence companion, NOT a signed/qualified appliance release.
// Does not read or modify the legacy Edge directory, nginx, or Pi services.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { Writable } = require('node:stream');
const readline = require('node:readline');

const LABEL = 'com.guardianposse.edge-hosted-presence';
const ROOT_NAME = '.guardian-posse-edge-hosted-presence';
const CADENCE_MS = 60000;

function hubBase(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('A trusted HTTPS Hub API base without credentials/query/fragment is required');
  }
  if (url.pathname !== '/' && !/^\/api-server\/?$/.test(url.pathname)) {
    throw new Error('Use the hosted API base, for example https://your-host/api-server');
  }
  return url.href.replace(/\/$/, '');
}

function exclusive(file, data) {
  fs.writeFileSync(file, data, { flag: 'wx', mode: 0o600 });
}

function atomicJson(file, value) {
  const temporary = file + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
  let fd;
  try {
    fd = fs.openSync(temporary, 'wx', 0o600);
    fs.writeFileSync(fd, JSON.stringify(value) + '\n');
    fs.fsyncSync(fd);
    fs.closeSync(fd); fd = undefined;
    fs.renameSync(temporary, file);
    const dir = fs.openSync(path.dirname(file), 'r');
    try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}

function fingerprint(publicKey) {
  return crypto.createHash('sha256')
    .update(crypto.createPublicKey(publicKey).export({ type: 'spki', format: 'der' })).digest('hex');
}

function prepare(root, base, source = __filename) {
  const normalized = hubBase(base);
  // Exclusive directory creation deliberately refuses preexisting/symlinked state.
  fs.mkdirSync(root, { mode: 0o700 });
  const keys = crypto.generateKeyPairSync('ed25519');
  const privatePem = keys.privateKey.export({ type: 'pkcs8', format: 'pem' });
  const publicPem = keys.publicKey.export({ type: 'spki', format: 'pem' });
  const config = {
    version: 1, purpose: 'hosted-presence-only',
    nodeId: 'GP-EdgeHosted-' + crypto.randomBytes(12).toString('hex'),
    hubBase: normalized, keyFingerprint: fingerprint(publicPem),
  };
  exclusive(path.join(root, 'private.pem'), privatePem);
  exclusive(path.join(root, 'public.pem'), publicPem);
  exclusive(path.join(root, 'config.json'), JSON.stringify(config) + '\n');
  exclusive(path.join(root, 'sequence.json'), '0\n');
  fs.copyFileSync(source, path.join(root, 'companion.cjs'), fs.constants.COPYFILE_EXCL);
  fs.chmodSync(path.join(root, 'companion.cjs'), 0o600);
  return config;
}

function load(root) {
  if (fs.lstatSync(root).isSymbolicLink()) throw new Error('Symlinked companion state is refused');
  for (const name of ['config.json', 'private.pem', 'public.pem', 'sequence.json']) {
    const stat = fs.lstatSync(path.join(root, name));
    if (!stat.isFile() || stat.isSymbolicLink() || (stat.mode & 0o077)) {
      throw new Error('Companion state must be private regular files');
    }
  }
  const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));
  if (config.version !== 1 || config.purpose !== 'hosted-presence-only' ||
      !/^GP-EdgeHosted-[a-f0-9]{24}$/.test(config.nodeId)) throw new Error('Invalid companion configuration');
  config.hubBase = hubBase(config.hubBase);
  const publicPem = fs.readFileSync(path.join(root, 'public.pem'), 'utf8');
  const privateKey = crypto.createPrivateKey(fs.readFileSync(path.join(root, 'private.pem')));
  if (privateKey.asymmetricKeyType !== 'ed25519' ||
      fingerprint(publicPem) !== config.keyFingerprint ||
      fingerprint(crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' })) !== config.keyFingerprint) {
    throw new Error('Companion key continuity failed; do not replace keys');
  }
  return { config, publicPem, privateKey };
}

function reserveSequence(root) {
  const lock = path.join(root, 'sequence.lock');
  fs.mkdirSync(lock, { mode: 0o700 });
  try {
    const file = path.join(root, 'sequence.json');
    const previous = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Number.isSafeInteger(previous) || previous < 0 || previous >= Number.MAX_SAFE_INTEGER) {
      throw new Error('Invalid sequence state; automatic reset is refused');
    }
    const next = previous + 1;
    atomicJson(file, next);
    return next;
  } finally { fs.rmdirSync(lock); }
}

async function post(base, endpoint, body, request = fetch) {
  const response = await request(hubBase(base) + endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const error = new Error('Hub HTTP ' + response.status);
    error.status = response.status;
    throw error; // Never log a response body or submitted credential.
  }
  return response.json();
}

async function beat(root, request = fetch) {
  const { config, privateKey } = load(root);
  const body = {
    nodeId: config.nodeId, sequence: reserveSequence(root),
    timestamp: new Date().toISOString(), nonce: crypto.randomBytes(18).toString('base64url'),
  };
  body.signature = crypto.sign(null, Buffer.from(JSON.stringify(body)), privateKey).toString('base64');
  const result = await post(config.hubBase, '/api/telemetry/edge/signed-heartbeat', body, request);
  if (result?.ok !== true || result.nodeId !== config.nodeId || result.status !== 'online' ||
      !Number.isFinite(Date.parse(result.lastSeen))) throw new Error('Invalid signed-heartbeat acknowledgement');
  return result;
}

function markEnrollment(root, acknowledgement) {
  atomicJson(path.join(root, 'enrollment.json'), {
    evidence: 'historical-server-accepted-signed-heartbeat',
    nodeId: acknowledgement.nodeId, lastSeen: acknowledgement.lastSeen,
    qualification: 'NOT_QUALIFIED', componentHealth: 'UNKNOWN',
  });
}

async function pair(root, readCredential, request = fetch) {
  const { config, publicPem } = load(root);
  // Recover a lost enrollment reply using the exact retained key, not a new ticket/key.
  try {
    const accepted = await beat(root, request);
    markEnrollment(root, accepted);
    return accepted;
  } catch (error) {
    if (error.status !== 403) throw error;
  }
  let credential = await readCredential();
  try {
    if (!/^[A-Za-z0-9_-]{32,256}$/.test(credential)) throw new Error('Invalid pairing credential format');
    try {
      const result = await post(config.hubBase, '/api/telemetry/edge/enroll', {
        nodeId: config.nodeId, pairingCredential: credential, publicKeyPem: publicPem,
      }, request);
      if (result?.ok !== true || result.nodeId !== config.nodeId ||
          result.keyFingerprint !== config.keyFingerprint) throw new Error('Invalid enrollment acknowledgement');
    } catch (error) {
      // This is confirmation only: never automatically re-enroll or rotate a key.
      const recovered = await beat(root, request).catch(() => null);
      if (!recovered) throw error;
      markEnrollment(root, recovered);
      return recovered;
    }
    const accepted = await beat(root, request);
    markEnrollment(root, accepted);
    return accepted;
  } finally { credential = ''; }
}

function xml(value) {
  return String(value).replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character]);
}

function launchAgent(root, home, executable) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${LABEL}</string>
<key>ProgramArguments</key><array><string>${xml(executable)}</string><string>${xml(path.join(root, 'companion.cjs'))}</string><string>run</string></array>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
<key>ThrottleInterval</key><integer>30</integer>
<key>EnvironmentVariables</key><dict><key>HOME</key><string>${xml(home)}</string></dict>
<key>StandardOutPath</key><string>${xml(path.join(root, 'heartbeat.log'))}</string>
<key>StandardErrorPath</key><string>${xml(path.join(root, 'heartbeat.err'))}</string>
</dict></plist>\n`;
}

async function hiddenCredential() {
  if (!process.stdin.isTTY) throw new Error('Pairing requires an interactive terminal; do not put credentials in argv or files');
  process.stdout.write('Paste the five-minute pairing credential (hidden), then press Return: ');
  const muted = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const input = readline.createInterface({ input: process.stdin, output: muted, terminal: true });
  try {
    return await new Promise((resolve, reject) => {
      input.once('line', resolve);
      input.once('SIGINT', () => reject(new Error('Pairing cancelled')));
      input.once('close', () => reject(new Error('Pairing input closed')));
    });
  } finally { input.close(); process.stdout.write('\n'); }
}

async function main() {
  if (process.platform !== 'darwin' || process.getuid?.() === 0) {
    throw new Error('Run as the installing macOS user, without sudo');
  }
  if (Number(process.versions.node.split('.')[0]) < 20) throw new Error('Node.js 20 or newer is required; no packages are installed by this helper');
  const home = os.homedir();
  const root = path.join(home, ROOT_NAME);
  const plist = path.join(home, 'Library/LaunchAgents', LABEL + '.plist');
  const [command, option, value, ...extra] = process.argv.slice(2);
  if (extra.length || (command === 'prepare' ? option !== '--hub' || !value : option !== undefined)) {
    throw new Error('Usage: prepare --hub https://host/api-server | pair | install | status | stop | run');
  }
  if (command === 'prepare') {
    if (fs.existsSync(plist)) throw new Error('Companion LaunchAgent already exists; no changes made');
    const config = prepare(root, value);
    console.log('Prepared separate hosted presence. Legacy Edge services were not changed.');
    console.log('Node ID: ' + config.nodeId);
    console.log('Hub API: ' + config.hubBase);
    console.log('Create a pairing credential for this Node ID on that Hub, then run this helper with pair.');
  } else if (command === 'pair') {
    if (fs.existsSync(plist)) throw new Error('Already installed; do not re-pair a supervised service');
    const accepted = await pair(root, hiddenCredential);
    console.log('Hosted Hub accepted a signed heartbeat for ' + accepted.nodeId + '. Component health remains UNKNOWN.');
  } else if (command === 'install') {
    const { config } = load(root);
    const receipt = JSON.parse(fs.readFileSync(path.join(root, 'enrollment.json'), 'utf8'));
    if (receipt.nodeId !== config.nodeId) throw new Error('Pairing receipt mismatch');
    const labels = execFileSync('/bin/launchctl', ['list'], { encoding: 'utf8' })
      .split('\n').map(line => line.trim().split(/\s+/).at(-1));
    if (fs.existsSync(plist) || labels.includes(LABEL)) throw new Error('Occupied companion service; refusing overwrite');
    await beat(root);
    fs.mkdirSync(path.dirname(plist), { recursive: true });
    exclusive(plist, launchAgent(root, home, fs.realpathSync(process.execPath)));
    execFileSync('/usr/bin/plutil', ['-lint', plist], { stdio: 'ignore' });
    execFileSync('/bin/launchctl', ['bootstrap', 'gui/' + process.getuid(), plist], { stdio: 'ignore' });
    console.log('Separate hosted-presence LaunchAgent registered. Verify fresh reporting in the hosted dashboard.');
    console.log('NOT_QUALIFIED: unsigned operator helper; no appliance release or component-health attestation.');
  } else if (command === 'run') {
    load(root);
    if (!fs.existsSync(path.join(root, 'enrollment.json'))) throw new Error('Pairing acknowledgement required');
    let busy = false;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        const accepted = await beat(root);
        console.log(new Date().toISOString() + ' signed beat accepted ' + accepted.nodeId);
      } catch (error) {
        console.error(new Date().toISOString() + ' signed beat unavailable ' + (error.status || 'local_or_network_error'));
      } finally { busy = false; }
    };
    await tick();
    const timer = setInterval(tick, CADENCE_MS);
    const stop = () => { clearInterval(timer); process.exit(0); };
    process.once('SIGTERM', stop); process.once('SIGINT', stop);
  } else if (command === 'status') {
    const { config } = load(root);
    console.log(JSON.stringify({
      nodeId: config.nodeId, hubBase: config.hubBase,
      historicalPairingReceiptPresent: fs.existsSync(path.join(root, 'enrollment.json')),
      launchAgentFilePresent: fs.existsSync(plist),
      currentPresence: 'CHECK_HOSTED_DASHBOARD', componentHealth: 'UNKNOWN', qualification: 'NOT_QUALIFIED',
    }, null, 2));
  } else if (command === 'stop') {
    if (fs.lstatSync(root).isSymbolicLink()) throw new Error('Symlinked companion state is refused');
    if (!fs.existsSync(plist) || fs.readFileSync(plist, 'utf8') !== launchAgent(root, home, fs.realpathSync(process.execPath))) {
      throw new Error('Companion service does not match this helper; stop refused');
    }
    execFileSync('/bin/launchctl', ['bootout', 'gui/' + process.getuid() + '/' + LABEL], { stdio: 'ignore' });
    fs.unlinkSync(plist);
    console.log('Hosted companion stopped. Keys, sequence and receipts retained; local Edge unchanged.');
  } else {
    throw new Error('Usage: prepare --hub https://host/api-server | pair | install | status | stop');
  }
}

module.exports = { LABEL, ROOT_NAME, CADENCE_MS, hubBase, prepare, load, reserveSequence, post, beat, pair, launchAgent };
if (require.main === module) main().catch(error => {
  // Suppress native exceptions: URL/HTTP input and child-process errors may contain secrets.
  const code = error.status ? 'HUB_HTTP_' + error.status
    : ['EEXIST', 'ENOENT', 'EACCES', 'EPERM'].includes(error.code) ? error.code : 'VALIDATION_OR_SERVICE_FAILURE';
  console.error('Companion operation failed (' + code + '); no READY claim. Preserve state. Check command, HTTPS, pairing, permissions, or service occupancy.');
  process.exitCode = 1;
});