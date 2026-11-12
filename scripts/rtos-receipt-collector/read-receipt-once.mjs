import fs from 'node:fs/promises';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { agentRequest } from './prepare-ssh.mjs';
import { requireCollectorPolicy, requireCollectorPreferences } from './temporary-client.mjs';
const exec = promisify(execFile);
const hash = b => createHash('sha256').update(b).digest('hex');

function sshOnce(args) {
  return new Promise(resolve => {
    const child = spawn('ssh', args, { detached: true, stdio: ['ignore', 'pipe', 'pipe'],
      env: { PATH: process.env.PATH, HOME: process.env.HOME, LC_ALL: 'C' } });
    let stdout = '', stderr = '', finished = false;
    const kill = () => { if (child.pid) try { process.kill(-child.pid, 'SIGKILL'); } catch {} };
    const finish = result => {
      if (finished) return;
      finished = true; clearTimeout(timer); kill(); resolve({ ...result, stdout, stderr });
    };
    const timer = setTimeout(() => finish({ code: -1, timedOut: true }), 15_000);
    child.on('error', () => finish({ code: -1, unavailable: true }));
    child.stdout.on('data', b => {
      stdout += b.toString();
      if (stdout.length > 131072) finish({ code: -1, oversized: true });
    });
    child.stderr.on('data', b => { stderr = (stderr + b.toString()).slice(0, 16384); });
    child.on('exit', kill);
    child.on('close', code => finish({ code }));
  });
}

async function main(scopeFile, expiry, claimFile) {
  const c = JSON.parse(await fs.readFile(scopeFile, 'utf8'));
  if (typeof c.sourceIp !== 'string' || typeof c.macNodeId !== 'string')
    throw Error('approved_source_binding_missing');
  const expiresAt = Number(expiry);
  if (!Number.isSafeInteger(expiresAt) || Date.now() + 15000 >= expiresAt)
    throw Error('grant_expired_or_too_close_to_expiry');
  const status = JSON.parse((await exec('tailscale',
    [`--socket=${c.tailscaleSocket}`, 'status', '--json'], { timeout: 5000 })).stdout);
  if (status.BackendState !== 'Running' || status.Self?.ID !== c.collectorNodeId ||
      JSON.stringify(status.Self?.Tags) !== '["tag:gp-rtos-receipt-reader"]')
    throw Error('original_collector_unavailable');
  requireCollectorPreferences(JSON.parse((await exec('tailscale',
    [`--socket=${c.tailscaleSocket}`, 'debug', 'prefs'], { timeout: 5000 })).stdout));
  const sourceIp = status.Self.TailscaleIPs.find(ip => /^\d+\./.test(ip));
  if (sourceIp !== c.sourceIp) throw Error('installed_source_address_changed');
  const pub = (await fs.readFile(c.publicKeyFile, 'utf8')).trim().split(/\s+/);
  const identities = await agentRequest(c.agentSocket, Buffer.from([11]));
  if (identities.length < 9 || identities[0] !== 12 || identities.readUInt32BE(1) !== 1 ||
      !identities.subarray(9, 9 + identities.readUInt32BE(5)).equals(Buffer.from(pub[1], 'base64')))
    throw Error('prepared_agent_identity_unavailable');
  const require = createRequire(new URL('../../artifacts/api-server/package.json', import.meta.url));
  const { ReplitConnectors } = await import(pathToFileURL(require.resolve('@replit/connectors-sdk')).href);
  const connector = new ReplitConnectors();
  const p = await connector.proxy('tailscale', '/v2/tailnet/-/acl', { headers: { Accept: 'application/json' } });
  if (!p.ok) throw Error('policy_read_failed');
  requireCollectorPolicy(await p.json(), c.macIp);
  const d = await connector.proxy('tailscale', `/v2/device/${encodeURIComponent(c.macNodeId)}`);
  if (!d.ok) throw Error('source_binding_read_failed');
  const device = await d.json();
  if (!device.authorized || !device.addresses?.includes(c.macIp) || (device.tags?.length ?? 0) !== 0)
    throw Error('source_binding_changed');
  const known = (await fs.readFile(c.knownHostsFile, 'utf8')).trim().split(/\s+/);
  const fingerprint = 'SHA256:' + createHash('sha256').update(Buffer.from(known[2] ?? '', 'base64')).digest('base64').replace(/=+$/, '');
  if (known[0] !== c.macIp || known[1] !== 'ssh-ed25519' || fingerprint !== c.hostFingerprint)
    throw Error('verified_host_pin_changed');
  if (Date.now() + 15000 >= expiresAt) throw Error('grant_expired_during_preflight');
  const claim = { startedUtc: new Date().toISOString(), target: c.macIp,
    command: 'gp-rtos-receipt-v1', status: 'ATTEMPT_STARTED', rawCopySaved: false };
  await fs.writeFile(claimFile, JSON.stringify(claim), { flag: 'wx', mode: 0o600 });
  try {
    const options = [
      '-F', '/dev/null', '-T', '-i', c.publicKeyFile,
      '-o', `IdentityAgent=${c.agentSocket}`, '-o', 'IdentitiesOnly=yes',
      '-o', 'BatchMode=yes', '-o', 'PreferredAuthentications=publickey',
      '-o', 'PasswordAuthentication=no', '-o', 'KbdInteractiveAuthentication=no',
      '-o', 'GSSAPIAuthentication=no', '-o', 'HostbasedAuthentication=no',
      '-o', 'StrictHostKeyChecking=yes', '-o', `UserKnownHostsFile=${c.knownHostsFile}`,
      '-o', 'GlobalKnownHostsFile=/dev/null', '-o', 'HostKeyAlgorithms=ssh-ed25519',
      '-o', 'PubkeyAcceptedAlgorithms=ssh-ed25519', '-o', 'VerifyHostKeyDNS=no',
      '-o', 'UpdateHostKeys=no', '-o', 'ClearAllForwardings=yes', '-o', 'ForwardAgent=no',
      '-o', 'ForwardX11=no', '-o', 'PermitLocalCommand=no',
      '-o', 'ControlMaster=no', '-o', 'ControlPath=none',
      '-o', 'ConnectionAttempts=1', '-o', 'ConnectTimeout=8',
      '-o', `ProxyCommand=tailscale --socket=${c.tailscaleSocket} nc %h %p`,
      '-l', c.account, c.macIp, 'gp-rtos-receipt-v1',
    ];
    const result = await sshOnce(options);
    if (result.code !== 0) {
      const message = /Permission denied/.test(result.stderr) ? 'ssh_authentication_failed' :
        /DENIED: receipt-only/.test(result.stderr) ? 'remote_scope_denied' :
        /Host key verification failed|IDENTIFICATION HAS CHANGED/.test(result.stderr) ? 'host_identity_check_failed' :
        result.timedOut ? 'ssh_attempt_timed_out' : 'ssh_attempt_failed';
      throw Error(message);
    }
    const envelope = JSON.parse(result.stdout);
    if (envelope.kind !== 'gp-rtos-receipt-export-v1' || envelope.sourcePath !== c.receiptPath ||
        envelope.bytes !== c.expectedBytes || envelope.bytes > 65536 ||
        envelope.receiptVerification !== 'NOT_VERIFIED' ||
        typeof envelope.contentBase64 !== 'string' ||
        !/^[A-Za-z0-9+/]*={0,2}$/.test(envelope.contentBase64))
      throw Error('unexpected_export_envelope');
    const bytes = Buffer.from(envelope.contentBase64, 'base64');
    if (bytes.length !== envelope.bytes || bytes.toString('base64') !== envelope.contentBase64 ||
        hash(bytes) !== envelope.sha256) throw Error('transport_checksum_or_length_mismatch');
    const document = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!document || typeof document !== 'object' || Array.isArray(document)) throw Error('receipt_not_json_object');
    const integer = value => Number.isSafeInteger(value) && value >= 0 && value <= 1000000 ? value : null;
    const rows = Array.isArray(document.receipts) && document.receipts.length <= 256 ? document.receipts : null;
    const summary = {
      status: 'RECEIPT_READ_AND_INSPECTED', completedUtc: new Date().toISOString(),
      authenticatedSsh: true, strictHostPinMatched: true, attempts: 1,
      byteCount: bytes.length, sha256: hash(bytes), transportChecksumMatched: true,
      reportedPayloads: integer(document.summary?.payloads),
      reportedPass: integer(document.summary?.pass), reportedFail: integer(document.summary?.fail),
      reportedResult: ['PASS', 'FAIL'].includes(document.summary?.result) ? document.summary.result : 'UNRECOGNIZED',
      reportedReceiptCount: rows?.length ?? null,
      roundtripValidTrue: rows?.filter(r => r?.roundtripValid === true).length ?? null,
      roundtripValidFalse: rows?.filter(r => r?.roundtripValid === false).length ?? null,
      reportedHostedPosixDisclaimer: document.honesty === 'POSIX simulator port on build host (pthreads). NOT on-target, NOT WCET, NOT cert.',
      receiptSignatureVerification: 'NOT_PERFORMED', hardwareTimingQualification: 'NOT_ESTABLISHED',
      rawCopySaved: false, databaseWritten: false, projectImported: false,
    };
    await fs.writeFile(claimFile, JSON.stringify({ ...claim, ...summary }), { mode: 0o600 });
    console.log(JSON.stringify(summary));
  } catch (error) {
    await fs.writeFile(claimFile, JSON.stringify({ ...claim, status: 'ATTEMPT_FAILED',
      error: /^[a-z_]+$/.test(error?.message ?? '') ? error.message : 'receipt_read_or_inspection_failed' }), { mode: 0o600 });
    throw error;
  }
}
main(...process.argv.slice(2)).catch(error => {
  console.error(JSON.stringify({ stopped: true, error:
    /^[a-z_]+$/.test(error?.message ?? '') ? error.message : 'receipt_read_or_inspection_failed',
    automaticRetry: false, rawCopySaved: false }));
  process.exitCode = 1;
});
