import { createServer, isIP } from 'node:net';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { requireCollectorPreferences } from './temporary-client.mjs';
const exec = promisify(execFile);

export function verifyScan(output, expectedFingerprint) {
  const rows = output.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#'));
  if (rows.length !== 1) throw new Error('one_host_key_required');
  const parts = rows[0].split(/\s+/);
  if (parts.length !== 3 || parts[1] !== 'ssh-ed25519' || !/^[A-Za-z0-9+/]+={0,2}$/.test(parts[2]))
    throw new Error('invalid_ed25519_scan');
  const blob = Buffer.from(parts[2], 'base64');
  if (blob.length !== 51 || blob.readUInt32BE(0) !== 11 ||
      blob.subarray(4, 15).toString() !== 'ssh-ed25519' || blob.readUInt32BE(15) !== 32)
    throw new Error('invalid_ed25519_blob');
  const fingerprint = `SHA256:${createHash('sha256').update(blob).digest('base64').replace(/=+$/, '')}`;
  if (fingerprint !== expectedFingerprint) {
    const error = new Error('host_key_fingerprint_mismatch');
    error.observedFingerprint = fingerprint;
    throw error;
  }
  return { fingerprint, key: `ssh-ed25519 ${parts[2]}` };
}

/** One unauthenticated keyscan, through one loopback bridge and one tailnet TCP connection. */
export async function scanOnce(socket, target) {
  return new Promise((resolve, reject) => {
    let scanner, transport, connection, accepted = 0, output = '', finished = false;
    const server = createServer(client => {
      if (accepted !== 0 || finished) { client.destroy(); return; }
      accepted++;
      connection = client;
      server.close();
      transport = spawn('tailscale', [`--socket=${socket}`, 'nc', target, '22'], { stdio: ['pipe', 'pipe', 'pipe'] });
      transport.on('error', () => finish(new Error('tailnet_transport_unavailable')));
      transport.stderr.on('data', () => {});
      transport.stdin.on('error', () => client.destroy());
      transport.stdout.on('error', () => client.destroy());
      client.on('error', () => transport.kill('SIGTERM'));
      client.on('close', () => transport.kill('SIGTERM'));
      client.pipe(transport.stdin);
      transport.stdout.pipe(client);
    });
    function finish(error) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      server.close();
      connection?.destroy();
      scanner?.kill('SIGKILL');
      transport?.kill('SIGKILL');
      if (error) reject(error);
      else resolve({ output, tailnetConnectionAttempts: accepted });
    }
    const timer = setTimeout(() => finish(new Error('host_key_probe_timeout')), 20_000);
    server.on('error', () => finish(new Error('loopback_bridge_failed')));
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      scanner = spawn('ssh-keyscan', ['-T', '8', '-t', 'ed25519', '-p', String(port), '127.0.0.1'],
        { stdio: ['ignore', 'pipe', 'pipe'] });
      scanner.on('error', () => finish(new Error('host_key_scanner_unavailable')));
      scanner.stderr.on('data', () => {});
      scanner.stdout.on('data', b => {
        output += b.toString();
        if (output.length > 16_384) finish(new Error('host_key_scan_oversized'));
      });
      scanner.on('close', code => {
        if (code !== 0) finish(new Error('host_key_scan_failed'));
        else if (accepted !== 1) finish(new Error('unexpected_connection_count'));
        else finish();
      });
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [socket, target, expectedFingerprint, knownHostsFile] = process.argv.slice(2);
  (async () => {
    if (!path.isAbsolute(socket ?? '') || !path.isAbsolute(knownHostsFile ?? '') ||
        isIP(target) !== 4 || !target.startsWith('100.') ||
        Number(target.split('.')[1]) < 64 || Number(target.split('.')[1]) > 127 ||
        !/^SHA256:[A-Za-z0-9+/]{43}$/.test(expectedFingerprint ?? ''))
      throw new Error('invalid_probe_arguments');
    // The caller must also verify the current provider policy/source binding.
    const status = JSON.parse((await exec('tailscale', [`--socket=${socket}`, 'status', '--json'], { timeout: 5000 })).stdout);
    if (status.BackendState !== 'Running' || JSON.stringify(status.Self?.Tags) !== '["tag:gp-rtos-receipt-reader"]')
      throw new Error('restricted_collector_not_running');
    const prefs = JSON.parse((await exec('tailscale', [`--socket=${socket}`, 'debug', 'prefs'], { timeout: 5000 })).stdout);
    requireCollectorPreferences(prefs);
    try {
      await fs.lstat(knownHostsFile);
      throw new Error('known_hosts_file_already_exists');
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    const scan = await scanOnce(socket, target);
    const verified = verifyScan(scan.output, expectedFingerprint);
    await fs.writeFile(knownHostsFile, `${target} ${verified.key}\n`, { flag: 'wx', mode: 0o600 });
    console.log(JSON.stringify({
      verified: true, fingerprint: verified.fingerprint, target, port: 22,
      tailnetConnectionAttempts: scan.tailnetConnectionAttempts,
      knownHostsFile, authenticationAttempted: false, shellOpened: false, receiptsRead: false,
    }));
  })().catch(error => {
    const code = /^[a-z_]+$/.test(error?.message ?? '') ? error.message : 'host_key_probe_failed';
    console.error(JSON.stringify({ verified: false, error: code, observedFingerprint: error.observedFingerprint }));
    process.exitCode = 1;
  });
}
