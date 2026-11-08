import fs from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { connect, isIP } from 'node:net';
import { createHash, generateKeyPairSync, randomBytes, verify } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const exec = promisify(execFile);
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const field = value => { const b = Buffer.from(value); return Buffer.concat([u32(b.length), b]); };

function takeField(buffer, offset = 0) {
  if (offset + 4 > buffer.length) throw new Error('invalid_agent_response');
  const size = buffer.readUInt32BE(offset);
  if (offset + 4 + size > buffer.length) throw new Error('invalid_agent_response');
  return { value: buffer.subarray(offset + 4, offset + 4 + size), end: offset + 4 + size };
}

// Standard OpenSSH agent protocol. This is a local IPC client, not an SSH
// server, a network connection or a replacement cryptographic implementation.
export function agentRequest(socket, message) {
  return new Promise((resolve, reject) => {
    const stream = connect(socket);
    let response = Buffer.alloc(0);
    let done = false;
    const finish = (error, value) => {
      if (done) return;
      done = true; stream.destroy();
      if (error) reject(new Error(error)); else resolve(value);
    };
    stream.setTimeout(5000, () => finish('agent_timeout'));
    stream.on('error', () => finish('agent_unavailable'));
    stream.on('end', () => { if (!done) finish('agent_response_incomplete'); });
    stream.on('connect', () => stream.write(Buffer.concat([u32(message.length), message])));
    stream.on('data', chunk => {
      response = Buffer.concat([response, chunk]);
      if (response.length > 65_540) return finish('agent_response_oversized');
      if (response.length < 4) return;
      const size = response.readUInt32BE(0);
      if (size > 65_536) return finish('agent_response_oversized');
      if (response.length >= size + 4) finish(null, response.subarray(4, size + 4));
    });
  });
}

export function denyAllKeyLine(publicKey, sourceIp) {
  const key = publicKey.trim();
  if (!/^ssh-ed25519 [A-Za-z0-9+/=]+ gp-rtos-receipt-reader$/.test(key) ||
      isIP(sourceIp) !== 4 || !sourceIp.startsWith('100.') ||
      Number(sourceIp.split('.')[1]) < 64 || Number(sourceIp.split('.')[1]) > 127)
    throw new Error('invalid_public_key_or_source_address');
  return `restrict,from="${sourceIp}",command="/usr/bin/false" ${key}\n`;
}

/** Generate through Node's crypto library; retain private material only in RAM. */
export async function prepareAgentKey({ agentSocket, outputDirectory, sourceIp }) {
  const socket = await fs.lstat(agentSocket);
  if (!socket.isSocket() || socket.uid !== process.getuid() || (socket.mode & 0o077) !== 0)
    throw new Error('ssh_agent_socket_not_private');
  const identities = await agentRequest(agentSocket, Buffer.from([11]));
  if (identities.length !== 5 || identities[0] !== 12 || identities.readUInt32BE(1) !== 0)
    throw new Error('dedicated_agent_must_be_empty');
  await fs.mkdir(outputDirectory, { recursive: true, mode: 0o700 });
  const output = await fs.lstat(outputDirectory);
  if (!output.isDirectory() || output.uid !== process.getuid() || (output.mode & 0o077) !== 0)
    throw new Error('public_output_directory_not_private');
  const publicFile = path.join(outputDirectory, 'collector_ed25519.pub');
  const denyFile = path.join(outputDirectory, 'authorized-key.deny-all');
  for (const name of [publicFile, denyFile]) {
    if (await fs.lstat(name).then(() => true, e => e.code === 'ENOENT' ? false : Promise.reject(e)))
      throw new Error('ssh_preparation_already_exists');
  }
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const jwk = privateKey.export({ format: 'jwk' });
  const publicBytes = Buffer.from(jwk.x, 'base64url');
  const seed = Buffer.from(jwk.d, 'base64url');
  const publicBlob = Buffer.concat([field('ssh-ed25519'), field(publicBytes)]);
  const publicLine = `ssh-ed25519 ${publicBlob.toString('base64')} gp-rtos-receipt-reader`;
  const denyLine = denyAllKeyLine(publicLine, sourceIp);
  // SSH2_AGENTC_ADD_ID_CONSTRAINED (25), lifetime constraint (1), 3600 seconds.
  const privateBytes = Buffer.concat([seed, publicBytes]);
  const add = Buffer.concat([Buffer.from([25]), field('ssh-ed25519'), field(publicBytes),
    field(privateBytes), field('gp-rtos-receipt-reader'), Buffer.from([1]), u32(3600)]);
  let loaded = false;
  let published = false;
  let wrotePublic = false;
  let wroteDeny = false;
  try {
    const added = await agentRequest(agentSocket, add);
    if (added.length !== 1 || added[0] !== 6) throw new Error('agent_key_add_failed');
    loaded = true;
    const challenge = randomBytes(32);
    const signed = await agentRequest(agentSocket, Buffer.concat([Buffer.from([13]),
      field(publicBlob), field(challenge), u32(0)]));
    if (signed[0] !== 14) throw new Error('agent_signature_failed');
    const signatureBlob = takeField(signed, 1).value;
    const algorithm = takeField(signatureBlob);
    const signature = takeField(signatureBlob, algorithm.end);
    if (algorithm.value.toString() !== 'ssh-ed25519' ||
        !verify(null, challenge, publicKey, signature.value)) throw new Error('agent_signature_failed');
    await fs.writeFile(publicFile, `${publicLine}\n`, { flag: 'wx', mode: 0o600 });
    wrotePublic = true;
    await fs.writeFile(denyFile, denyLine, { flag: 'wx', mode: 0o600 });
    wroteDeny = true;
    published = true;
    return { fingerprint: `SHA256:${createHash('sha256').update(publicBlob).digest('base64').replace(/=+$/, '')}`,
      publicFile, denyFile, agentSignatureTestPassed: true, sourceIp,
      privateKeyStorage: 'process_and_native_agent_memory_only', keyLifetimeSeconds: 3600,
      macChanged: false, sshLoginStarted: false };
  } finally {
    seed.fill(0); privateBytes.fill(0); add.fill(0);
    // Best-effort buffer clearing is not an attestation of secure RAM erasure.
    if (!published) {
      if (loaded) {
        const removed = await agentRequest(agentSocket, Buffer.concat([Buffer.from([18]), field(publicBlob)]));
        if (removed.length !== 1 || removed[0] !== 6) throw new Error('agent_failure_cleanup_not_confirmed');
      }
      if (wrotePublic) await fs.unlink(publicFile);
      if (wroteDeny) await fs.unlink(denyFile);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [tailscaleSocket, agentSocket, outputDirectory] = process.argv.slice(2);
  (async () => {
    if (![tailscaleSocket, agentSocket, outputDirectory].every(v => v && path.isAbsolute(v)))
      throw new Error('absolute_local_paths_required');
    const status = JSON.parse((await exec('tailscale', [`--socket=${tailscaleSocket}`, 'status', '--json'], { timeout: 10_000 })).stdout);
    if (status.BackendState !== 'Running' || JSON.stringify(status.Self?.Tags) !== '["tag:gp-rtos-receipt-reader"]')
      throw new Error('restricted_collector_not_running');
    return prepareAgentKey({ agentSocket, outputDirectory, sourceIp: status.Self.TailscaleIPs.find(ip => isIP(ip) === 4) });
  })().then(result => console.log(JSON.stringify(result)), error => {
    const code = /^[a-z_]+$/.test(error?.message ?? '') ? error.message : 'ssh_preparation_failed';
    console.error(JSON.stringify({ error: code, macChanged: false }));
    process.exitCode = 1;
  });
}
