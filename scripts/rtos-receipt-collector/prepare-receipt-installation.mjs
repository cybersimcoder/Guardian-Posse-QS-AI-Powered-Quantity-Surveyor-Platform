import fs from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { agentRequest } from './prepare-ssh.mjs';
import { requireCollectorPreferences } from './temporary-client.mjs';
import { makeInstaller } from './receipt-only-install.mjs';
const exec = promisify(execFile);
const shellQuote = s => "'" + s.replace(/'/g, "'\\''") + "'";

async function main(scopeFile, destination) {
  const s = JSON.parse(await fs.readFile(scopeFile, 'utf8'));
  const status = JSON.parse((await exec('tailscale', [`--socket=${s.tailscaleSocket}`, 'status', '--json'], { timeout: 5000 })).stdout);
  if (status.BackendState !== 'Running' || status.Self?.ID !== s.collectorNodeId ||
      JSON.stringify(status.Self?.Tags) !== '["tag:gp-rtos-receipt-reader"]')
    throw new Error('original_restricted_collector_not_running');
  requireCollectorPreferences(JSON.parse((await exec('tailscale',
    [`--socket=${s.tailscaleSocket}`, 'debug', 'prefs'], { timeout: 5000 })).stdout));
  const sourceIp = status.Self.TailscaleIPs.find(ip => /^\d+\./.test(ip));
  if (s.sourceIp !== undefined && sourceIp !== s.sourceIp) throw new Error('approved_collector_address_changed');
  const publicKey = (await fs.readFile(s.publicKeyFile, 'utf8')).trim();
  const keyBlob = Buffer.from(publicKey.split(/\s+/)[1] ?? '', 'base64');
  const identities = await agentRequest(s.agentSocket, Buffer.from([11]));
  if (identities.length < 9 || identities[0] !== 12 || identities.readUInt32BE(1) !== 1 ||
      !identities.subarray(9, 9 + identities.readUInt32BE(5)).equals(keyBlob))
    throw new Error('prepared_ssh_identity_missing_or_expired');
  const known = (await fs.readFile(s.knownHostsFile, 'utf8')).trim().split(/\s+/);
  const knownFingerprint = `SHA256:${createHash('sha256').update(Buffer.from(known[2] ?? '', 'base64')).digest('base64').replace(/=+$/, '')}`;
  if (known[0] !== s.macIp || known[1] !== 'ssh-ed25519' || knownFingerprint !== s.hostFingerprint)
    throw new Error('verified_host_pin_missing_or_changed');
  const created = (await fs.lstat(s.tailscaleSocket)).birthtimeMs;
  if (!created || created > Date.now()) throw new Error('collector_lifetime_unknown');
  const expiresAt = Math.floor(Math.min(Date.now() + 600_000, created + 3_600_000 - 60_000) / 1000) * 1000;
  if (expiresAt - Date.now() < 120_000) throw new Error('temporary_collector_near_expiry');
  const code = makeInstaller({
    account: s.account, home: s.home, nodePath: s.nodePath, receiptPath: s.receiptPath,
    expectedBytes: s.expectedBytes, expectedMtime: s.expectedMtime, hostFingerprint: s.hostFingerprint,
    expectedStamp: s.expectedStamp,
    macIp: s.macIp, sourceIp, publicKey, expiresAt,
  });
  const block = '/usr/bin/env -u NODE_OPTIONS -u NODE_PATH ' + shellQuote(s.nodePath) +
    " --input-type=commonjs <<'GP_INSTALL_RECEIPT_KEY'\n" + code + "GP_INSTALL_RECEIPT_KEY\n";
  await fs.writeFile(destination, block, { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({
    prepared: true, destination, expiresUtc: new Date(expiresAt).toISOString(),
    sourceIp, receiptPath: s.receiptPath, maxReceiptBytes: 65536, receiptContentsRead: false,
    installedOnMac: false, loginAttempted: false, authorizationIsSingleUse: false,
  }));
}
main(...process.argv.slice(2)).catch(error => {
  console.error(JSON.stringify({ prepared: false,
    error: /^[a-z_]+$/.test(error?.message ?? '') ? error.message : 'receipt_installation_preparation_failed' }));
  process.exitCode = 1;
});
