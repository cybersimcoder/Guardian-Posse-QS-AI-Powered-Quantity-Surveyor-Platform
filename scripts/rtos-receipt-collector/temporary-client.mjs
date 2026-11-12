import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

export const COLLECTOR_TAG = 'tag:gp-rtos-receipt-reader';
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function requireCollectorPolicy(policy, target) {
  const grants = policy?.grants;
  const member = grants?.find(g => equal(g.src, ['autogroup:member']) && equal(g.dst, ['*']) && equal(g.ip, ['*']));
  const collector = grants?.find(g => equal(g.src, [COLLECTOR_TAG]) && equal(g.dst, [target]) && equal(g.ip, ['tcp:22']));
  if (!member || !collector || grants.length !== 2 || (policy.acls?.length ?? 0) !== 0)
    throw new Error('collector_policy_not_as_approved');
  if (!equal([...(policy.tagOwners?.[COLLECTOR_TAG] ?? [])].sort(), ['autogroup:admin', 'autogroup:owner']))
    throw new Error('collector_tag_ownership_changed');
}

export function enrollmentKeyRequest(hostname) {
  if (!/^gp-rtos-reader-[a-z0-9-]{1,40}$/.test(hostname)) throw new Error('invalid_collector_hostname');
  return {
    description: hostname,
    expirySeconds: 3600,
    capabilities: { devices: { create: {
      reusable: false, ephemeral: true, preauthorized: false, tags: [COLLECTOR_TAG],
    } } },
  };
}

export function runCommand(command, args, input) {
  return new Promise(resolve => {
    // Node's spawned stdin is a socketpair on this host. An actual shell pipe
    // is needed so the CLI can reopen file:/dev/stdin without ENXIO.
    const child = input === undefined
      ? spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] })
      : spawn('sh', ['-c', 'cat | "$@"', 'gp-credential-pipe', command, ...args], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let oversized = false;
    const timeout = setTimeout(() => child.kill('SIGKILL'), 35_000);
    child.stdout.on('data', b => {
      if (out.length + b.length > 2_000_000) { oversized = true; child.kill('SIGKILL'); }
      else out += b.toString();
    });
    // Never echo credential-bearing subprocess output or provider error bodies.
    child.stderr.on('data', () => {});
    child.stdin.on('error', () => {});
    child.on('error', () => { clearTimeout(timeout); resolve({ code: -1, out: '' }); });
    child.on('close', code => { clearTimeout(timeout); resolve({ code: oversized ? -1 : code, out }); });
    child.stdin.end(input ?? '');
  });
}

const cli = (socket, args, input) => runCommand('tailscale', [`--socket=${socket}`, ...args], input);

export function safeStatus(status) {
  return {
    backendState: status.BackendState,
    nodeId: status.Self?.ID ?? null,
    addresses: status.Self?.TailscaleIPs ?? [],
    tags: status.Self?.Tags ?? [],
  };
}

export function requireCollectorPreferences(prefs) {
  if (prefs.CorpDNS !== false || prefs.RouteAll !== false || prefs.RunSSH !== false ||
      prefs.ShieldsUp !== true || (prefs.AdvertiseRoutes?.length ?? 0) !== 0 ||
      prefs.ExitNodeID || (prefs.ExitNodeIP && prefs.ExitNodeIP !== 'invalid IP'))
    throw new Error('collector_network_preferences_not_as_approved');
}

async function main(socket, hostname, target, expectedMacNode) {
  if (!socket || !path.isAbsolute(socket) || !/^100\.\d+\.\d+\.\d+$/.test(target ?? '') || !expectedMacNode)
    throw new Error('invalid_collector_arguments');
  const request = enrollmentKeyRequest(hostname);
  const require = createRequire(new URL('../../artifacts/api-server/package.json', import.meta.url));
  const { ReplitConnectors } = await import(pathToFileURL(require.resolve('@replit/connectors-sdk')).href);
  const connectors = new ReplitConnectors();
  async function api(url, options = {}) {
    const response = await connectors.proxy('tailscale', url, options);
    if (!response.ok) {
      const error = new Error(`provider_http_${response.status}`);
      const body = await response.json().catch(() => ({}));
      if (typeof body.message === 'string') error.providerDetail = body.message.slice(0, 240).replace(/tskey-[A-Za-z0-9_-]+/g, '[redacted]');
      throw error;
    }
    return response;
  }
  const policy = await (await api('/v2/tailnet/-/acl', { headers: { Accept: 'application/json' } })).json();
  requireCollectorPolicy(policy, target);
  const mac = await (await api(`/v2/device/${encodeURIComponent(expectedMacNode)}`)).json();
  if (!mac.authorized || !(mac.addresses ?? []).includes(target) || (mac.tags?.length ?? 0) !== 0)
    throw new Error('source_device_binding_changed');
  const before = await cli(socket, ['status', '--json']);
  let state;
  try { state = JSON.parse(before.out); } catch { throw new Error('collector_daemon_unavailable'); }
  if (state.BackendState !== 'NeedsLogin') throw new Error('collector_already_has_identity');

  let keyId;
  let result;
  let keyRevoked = false;
  try {
    const created = await (await api('/v2/tailnet/-/keys', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request),
    })).json();
    keyId = created.id;
    if (typeof keyId !== 'string' || typeof created.key !== 'string') throw new Error('enrollment_key_not_confirmed');
    // The key stays in process memory and an anonymous pipe: never argv, logs,
    // environment variables, source files or persistent Tailscale state.
    await cli(socket, [
      'up', '--auth-key=file:/dev/stdin', `--hostname=${hostname}`,
      `--advertise-tags=${COLLECTOR_TAG}`, '--accept-dns=false', '--accept-routes=false',
      '--advertise-routes=', '--advertise-exit-node=false', '--exit-node=',
      '--ssh=false', '--shields-up=true', '--timeout=20s',
    ], created.key);
    delete created.key;
    const after = await cli(socket, ['status', '--json']);
    let status;
    try { status = JSON.parse(after.out); } catch { throw new Error('collector_status_unavailable'); }
    result = safeStatus(status);
    if (!equal(result.tags, [COLLECTOR_TAG])) throw new Error('collector_identity_tag_not_confirmed');
    if (!['Running', 'NeedsMachineAuth'].includes(result.backendState)) throw new Error('collector_enrollment_not_ready');
    const preferences = await cli(socket, ['debug', 'prefs']);
    let prefs;
    try { prefs = JSON.parse(preferences.out); } catch { throw new Error('collector_preferences_unavailable'); }
    requireCollectorPreferences(prefs);
    const devices = await (await api('/v2/tailnet/-/devices')).json();
    const saved = devices.devices?.find(d => d.nodeId === result.nodeId);
    if (!saved || !equal(saved.tags, [COLLECTOR_TAG])) throw new Error('provider_device_binding_not_confirmed');
    result.authorized = saved.authorized;
    result.providerVerified = true;
    result.sshStarted = false;
    result.receiptsCollected = false;
  } catch (error) {
    if (keyId) {
      const logout = await cli(socket, ['logout']);
      if (logout.code !== 0) throw new Error('collector_failure_logout_not_confirmed');
    }
    throw error;
  } finally {
    if (keyId) {
      const revoked = await connectors.proxy('tailscale', `/v2/tailnet/-/keys/${encodeURIComponent(keyId)}`, { method: 'DELETE' });
      keyRevoked = revoked.ok || revoked.status === 404;
    }
  }
  return { ...result, enrollmentKeyRevokedOrConsumed: keyRevoked };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(...process.argv.slice(2)).then(
    result => console.log(JSON.stringify(result)),
    error => {
      const safe = /^(collector_|source_device_|invalid_collector_|provider_http_|enrollment_key_)/.test(error?.message ?? '')
        ? error.message : 'collector_runtime_failed';
      console.error(JSON.stringify({ error: safe, providerDetail: error?.providerDetail }));
      process.exitCode = 1;
    },
  );
}
