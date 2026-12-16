'use strict';

const { createHash } = require('node:crypto');
const { spawn } = require('node:child_process');
const http = require('node:http');
const https = require('node:https');
const { isIP } = require('node:net');

function checkConfiguredHub(apiBase) {
  const signals = { dns: 'not-checked', connection: 'not-checked', tls: 'not-checked', health: 'not-checked' };
  const result = (status, reason, httpStatus) => ({
    status, reason, checkedAt: new Date().toISOString(), signals, httpStatus,
  });
  let target;
  try {
    if (!apiBase) return Promise.resolve(result('blocked', 'not-configured'));
    target = new URL(apiBase);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname);
    const path = target.pathname.replace(/\/+$/, '');
    if (target.username || target.password || target.search || target.hash
      || (target.protocol !== 'https:' && !(target.protocol === 'http:' && loopback))
      || !path.endsWith('/api') || /\/api\/api(?:\/|$)/.test(path)) {
      return Promise.resolve(result('blocked', 'invalid-config'));
    }
    target.pathname = `${path}/healthz`;
  } catch {
    return Promise.resolve(result('blocked', 'invalid-config'));
  }
  const secure = target.protocol === 'https:';
  if (isIP(target.hostname.replace(/^\[|\]$/g, ''))) signals.dns = 'not-applicable';
  if (!secure) signals.tls = 'not-applicable';

  return new Promise((resolve) => {
    let done = false;
    let stage = signals.dns === 'not-applicable' ? 'connection' : 'dns';
    let statusCode;
    const finish = (status, reason) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      request.destroy();
      resolve(result(status, reason, statusCode));
    };
    const request = (secure ? https : http).get(target, {
      agent: false,
      headers: { Accept: 'application/json' },
      ...(secure ? { rejectUnauthorized: true } : {}),
    }, (response) => {
      statusCode = response.statusCode;
      if (statusCode !== 200 || !/^application\/json(?:\s*;|$)/i.test(response.headers['content-type'] ?? '')) {
        signals.health = 'failed';
        finish('failed', 'unexpected-response');
        return;
      }
      const chunks = [];
      let bytes = 0;
      response.on('data', (chunk) => {
        bytes += chunk.length;
        if (bytes > 4096) {
          signals.health = 'failed';
          finish('failed', 'response-too-large');
        } else if (!done) chunks.push(chunk);
      });
      response.on('end', () => {
        if (done) return;
        let valid = false;
        try {
          valid = JSON.parse(Buffer.concat(chunks).toString('utf8'))?.status === 'ok';
        } catch {}
        signals.health = valid ? 'passed' : 'failed';
        finish(valid ? 'observed' : 'failed', valid ? 'health-response-confirmed' : 'unexpected-response');
      });
      response.on('error', () => {
        if (done) return;
        signals.health = 'unknown';
        finish('unknown', 'response-interrupted');
      });
    });
    const timer = setTimeout(() => {
      signals[stage] = 'unknown';
      finish('unknown', 'timeout');
    }, 4000);
    request.on('socket', (socket) => {
      socket.once('lookup', (error) => {
        if (done || error) return;
        signals.dns = 'passed';
        stage = 'connection';
      });
      socket.once('connect', () => {
        if (done) return;
        if (signals.dns === 'not-checked') signals.dns = 'passed';
        signals.connection = 'passed';
        stage = secure ? 'tls' : 'health';
      });
      if (secure) socket.once('secureConnect', () => {
        if (done) return;
        signals.tls = 'passed';
        stage = 'health';
      });
    });
    request.on('error', (error) => {
      if (done) return;
      const dnsFailure = ['ENOTFOUND', 'EAI_AGAIN'].includes(error.code);
      if (dnsFailure) stage = 'dns';
      const uncertain = stage === 'health' || error.code === 'EAI_AGAIN' || error.code === 'ETIMEDOUT';
      signals[stage] = uncertain ? 'unknown' : 'failed';
      finish(uncertain ? 'unknown' : 'failed', `${stage}-${uncertain ? 'interrupted' : 'failed'}`);
    });
  });
}

const catalogContent = {
  schemaVersion: 'gp-overwatch-catalog/v1',
  version: 1,
  integrations: ['desktop', 'spiderclaw'],
  skills: [
    {
      id: 'host.processes',
      category: 'host',
      access: 'read_only',
      description: 'Observe the host process table.',
      platforms: ['darwin', 'linux'],
      executionStatus: 'available',
    },
    {
      id: 'host.listeners',
      category: 'host',
      access: 'read_only',
      description: 'Observe TCP listeners without changing host state.',
      platforms: ['darwin', 'linux'],
      executionStatus: 'available',
    },
    {
      id: 'host.security-posture',
      category: 'host',
      access: 'read_only',
      description: 'Read macOS firewall and FileVault status where supported.',
      platforms: ['darwin'],
      executionStatus: 'available',
    },
    {
      id: 'defense.stop-process',
      category: 'defense',
      access: 'execution',
      description: 'Stop a process. No executor is provided by this package.',
      platforms: [],
      executionStatus: 'unavailable',
    },
    {
      id: 'defense.isolate-host',
      category: 'defense',
      access: 'execution',
      description: 'Isolate a host. No executor is provided by this package.',
      platforms: [],
      executionStatus: 'unavailable',
    },
  ],
};

function canonicalize(value) {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalize(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

function checksumCatalog(catalog) {
  if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog)) {
    throw new TypeError('Catalog must be an object.');
  }
  const { checksum: _ignoredChecksum, ...content } = catalog;
  return createHash('sha256').update(canonicalize(content), 'utf8').digest('hex');
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

const CATALOG = deepFreeze({
  ...catalogContent,
  checksumAlgorithm: 'sha256',
  checksum: checksumCatalog({ ...catalogContent, checksumAlgorithm: 'sha256' }),
});

function verifyCatalogIntegrity(catalog = CATALOG) {
  if (
    !catalog ||
    typeof catalog !== 'object' ||
    catalog.checksumAlgorithm !== 'sha256' ||
    typeof catalog.checksum !== 'string' ||
    !/^[a-f0-9]{64}$/.test(catalog.checksum)
  ) {
    return false;
  }
  return checksumCatalog(catalog) === catalog.checksum;
}

const READ_ONLY_SKILLS = new Set(['host.processes', 'host.listeners', 'host.security-posture']);
const DEFENSE_SKILLS = new Set(['defense.stop-process', 'defense.isolate-host']);
const DEFAULT_TIMEOUT_MS = 3000;
const MAX_TIMEOUT_MS = 10000;
const DEFAULT_MAX_STDOUT_BYTES = 128 * 1024;
const MAX_STDOUT_BYTES = 256 * 1024;
const MAX_STDERR_BYTES = 32 * 1024;

function boundedInteger(value, fallback, maximum) {
  if (!Number.isSafeInteger(value) || value <= 0) return fallback;
  return Math.min(value, maximum);
}

function resolvePlatform(platform) {
  const selected = platform || process.platform;
  if (selected === 'macos') return 'darwin';
  return selected;
}

function commandsFor(platform, skillId) {
  if (platform === 'darwin') {
    if (skillId === 'host.processes') {
      return [{ file: '/bin/ps', args: ['-axo', 'pid,ppid,uid,comm'], purpose: 'processes' }];
    }
    if (skillId === 'host.listeners') {
      return [{
        file: '/usr/sbin/lsof',
        args: ['-nP', '-iTCP', '-sTCP:LISTEN'],
        purpose: 'listeners',
      }];
    }
    if (skillId === 'host.security-posture') {
      return [
        {
          file: '/usr/libexec/ApplicationFirewall/socketfilterfw',
          args: ['--getglobalstate'],
          purpose: 'firewall',
        },
        { file: '/usr/bin/fdesetup', args: ['status'], purpose: 'diskEncryption' },
      ];
    }
  }
  if (platform === 'linux') {
    if (skillId === 'host.processes') {
      return [{ file: '/bin/ps', args: ['-eo', 'pid,ppid,uid,comm'], purpose: 'processes' }];
    }
    if (skillId === 'host.listeners') {
      return [{ file: '/usr/bin/ss', args: ['-ltnp'], purpose: 'listeners' }];
    }
  }
  return null;
}

function appendBounded(chunks, chunk, currentBytes, maxBytes) {
  const available = Math.max(0, maxBytes - currentBytes);
  const accepted = chunk.subarray(0, available);
  if (accepted.length) chunks.push(accepted);
  return {
    bytes: currentBytes + accepted.length,
    truncated: accepted.length < chunk.length,
  };
}

function spawnReadOnly(command, limits) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(command.file, command.args, {
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      reject(error);
      return;
    }

    const stdoutChunks = [];
    const stderrChunks = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let stdoutTruncated = false;
    let stderrTruncated = false;
    let timedOut = false;
    let stoppedForOutput = false;
    let settled = false;
    let timer;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        ...result,
        stdout: Buffer.concat(stdoutChunks).toString('utf8'),
        stderr: Buffer.concat(stderrChunks).toString('utf8'),
        stdoutTruncated,
        stderrTruncated,
        timedOut,
      });
    };

    timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, limits.timeoutMs);

    child.stdout.on('data', (chunk) => {
      const result = appendBounded(stdoutChunks, chunk, stdoutBytes, limits.maxStdoutBytes);
      stdoutBytes = result.bytes;
      stdoutTruncated ||= result.truncated;
      if (result.truncated && !stoppedForOutput) {
        stoppedForOutput = true;
        child.kill('SIGKILL');
      }
    });
    child.stderr.on('data', (chunk) => {
      const result = appendBounded(stderrChunks, chunk, stderrBytes, limits.maxStderrBytes);
      stderrBytes = result.bytes;
      stderrTruncated ||= result.truncated;
    });
    child.once('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    child.once('close', (exitCode, signal) => {
      finish({ exitCode, signal });
    });
  });
}

function parseProcesses(stdout, platform) {
  const lines = stdout.split(/\r?\n/).filter(Boolean);
  if (lines.length === 0) return [];
  const rows = lines[0].trim().toLowerCase().startsWith('pid') ? lines.slice(1) : lines;
  const processes = [];
  for (const line of rows) {
    const match = line.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(.+)$/);
    if (!match) continue;
    const uid = /^\d+$/.test(match[3]) ? Number(match[3]) : match[3];
    processes.push({
      pid: Number(match[1]),
      parentPid: Number(match[2]),
      uid,
      command: match[4].trim(),
      platform,
    });
  }
  return processes;
}

function parseEndpoint(endpoint) {
  const candidate = endpoint.trim();
  const bracketed = candidate.match(/^\[([^\]]+)\]:(\d+)$/);
  if (bracketed) return { host: bracketed[1], port: Number(bracketed[2]) };
  const colon = candidate.lastIndexOf(':');
  if (colon < 0) return null;
  const host = candidate.slice(0, colon);
  const portText = candidate.slice(colon + 1);
  if (!/^\d+$/.test(portText)) return null;
  return { host: host || '*', port: Number(portText) };
}

function parseLsofListeners(stdout) {
  const listeners = [];
  for (const line of stdout.split(/\r?\n/)) {
    if (!line || /^COMMAND\s+PID\b/.test(line)) continue;
    const match = line.match(/^(\S+)\s+(\d+)\s+(\S+)\s+\S+\s+\S+\s+\S+\s+\S+\s+\S+\s+(.+?)\s+\(LISTEN\)$/);
    if (!match) continue;
    const endpoint = parseEndpoint(match[4]);
    if (!endpoint || endpoint.port < 1 || endpoint.port > 65535) continue;
    listeners.push({
      protocol: 'tcp',
      state: 'LISTEN',
      host: endpoint.host,
      port: endpoint.port,
      pid: Number(match[2]),
      process: match[1],
      user: match[3],
    });
  }
  return listeners;
}

function parseSsListeners(stdout) {
  const listeners = [];
  for (const line of stdout.split(/\r?\n/)) {
    if (!line || /^\s*State\s/.test(line)) continue;
    const fields = line.trim().split(/\s+/);
    if (fields.length < 5 || fields[0] !== 'LISTEN') continue;
    const endpoint = parseEndpoint(fields[3]);
    if (!endpoint || endpoint.port < 1 || endpoint.port > 65535) continue;
    const process = line.match(/\busers:\(\("([^"]+)".*?pid=(\d+)/);
    listeners.push({
      protocol: 'tcp',
      state: 'LISTEN',
      host: endpoint.host,
      port: endpoint.port,
      pid: process ? Number(process[2]) : null,
      process: process ? process[1] : null,
    });
  }
  return listeners;
}

function failureStatus(result) {
  const message = `${result.stderr || ''}\n${result.error || ''}`;
  if (/permission denied|operation not permitted|not permitted|access denied/i.test(message)) {
    return 'denied';
  }
  if (result.timedOut) return 'unknown';
  if (result.stdoutTruncated) return 'partial';
  if (result.exitCode !== 0) return result.stdout ? 'partial' : 'unknown';
  return result.stderrTruncated ? 'partial' : 'observed';
}

function runObservationStatus(result) {
  if (result && result.error) {
    return /permission denied|operation not permitted|not permitted|access denied/i.test(result.error)
      ? 'denied'
      : 'unknown';
  }
  return failureStatus(result || {});
}

function messageForResult(result) {
  if (result.error) return result.error;
  if (result.timedOut) return 'Command timed out before completing.';
  if (result.stdoutTruncated) return 'Command output exceeded the configured byte limit.';
  if (result.stderr) return result.stderr.trim().slice(0, 1000);
  if (result.exitCode !== 0) return `Command exited with status ${result.exitCode}.`;
  return null;
}

function postureValue(purpose, stdout, exitCode) {
  if (exitCode !== 0) return 'unknown';
  if (purpose === 'firewall') {
    if (/firewall is enabled|state\s*=\s*1/i.test(stdout)) return 'enabled';
    if (/firewall is disabled|state\s*=\s*0/i.test(stdout)) return 'disabled';
    return 'unknown';
  }
  if (/filevault is on\b/i.test(stdout)) return 'enabled';
  if (/filevault is off\b/i.test(stdout)) return 'disabled';
  return 'unknown';
}

async function executeReadOnlySkill(id, options = {}) {
  if (!READ_ONLY_SKILLS.has(id) && !DEFENSE_SKILLS.has(id)) {
    throw new RangeError(`Unknown Cyber Overwatch skill ID: ${String(id)}`);
  }
  if (DEFENSE_SKILLS.has(id)) {
    return {
      skillId: id,
      status: 'unavailable',
      executionStatus: 'unavailable',
      reason: 'No executor is provided; defense actions are not performed.',
    };
  }

  const platform = resolvePlatform(options.platform);
  const commandSpecs = commandsFor(platform, id);
  if (!commandSpecs) {
    return {
      skillId: id,
      platform,
      status: 'unsupported',
      reason: `The ${id} observation is not supported on platform ${platform}.`,
    };
  }
  if (options.runner !== undefined && typeof options.runner !== 'function') {
    throw new TypeError('runner must be a function accepting a fixed command and output limits.');
  }
  const runner = options.runner || spawnReadOnly;
  const limits = Object.freeze({
    timeoutMs: boundedInteger(options.timeoutMs, DEFAULT_TIMEOUT_MS, MAX_TIMEOUT_MS),
    maxStdoutBytes: boundedInteger(
      options.maxStdoutBytes,
      DEFAULT_MAX_STDOUT_BYTES,
      MAX_STDOUT_BYTES,
    ),
    maxStderrBytes: MAX_STDERR_BYTES,
  });

  const results = [];
  for (const spec of commandSpecs) {
    const command = Object.freeze({
      file: spec.file,
      args: Object.freeze([...spec.args]),
    });
    try {
      const result = await runner(command, limits);
      results.push({ purpose: spec.purpose, result: result || {} });
    } catch (error) {
      results.push({
        purpose: spec.purpose,
        result: { error: error instanceof Error ? error.message : String(error) },
      });
    }
  }

  if (id === 'host.processes') {
    const { result } = results[0];
    const processes = parseProcesses(result.stdout || '', platform);
    let status = runObservationStatus(result);
    const processHeader = /^\s*pid\b/i.test(result.stdout || '');
    const reason = messageForResult(result) ||
      (status === 'observed' && !processHeader && processes.length === 0
        ? 'Command output was empty or did not contain recognizable process records.'
        : null);
    if (reason && status === 'observed') status = 'partial';
    return {
      skillId: id,
      platform,
      status,
      processes,
      ...(reason ? { reason } : {}),
    };
  }

  if (id === 'host.listeners') {
    const { result } = results[0];
    const listeners = platform === 'darwin'
      ? parseLsofListeners(result.stdout || '')
      : parseSsListeners(result.stdout || '');
    let status = runObservationStatus(result);
    const output = result.stdout || '';
    const listenerHeader = platform === 'darwin'
      ? /^\s*COMMAND\s+PID\b/i.test(output)
      : /^\s*State\s+Recv-Q\b/i.test(output);
    const reason = messageForResult(result) ||
      (status === 'observed' && !listenerHeader && listeners.length === 0
        ? 'Command output was empty or did not contain recognizable listener records.'
        : null);
    if (reason && status === 'observed') status = 'partial';
    return {
      skillId: id,
      platform,
      status,
      listeners,
      ...(reason ? { reason } : {}),
    };
  }

  const components = {};
  let status = 'observed';
  for (const { purpose, result } of results) {
    const commandStatus = runObservationStatus(result);
    const value = commandStatus === 'observed'
      ? postureValue(purpose, result.stdout || '', result.exitCode)
      : 'unknown';
    components[purpose] = {
      status: value === 'unknown' ? 'unknown' : 'observed',
      value,
      ...(messageForResult(result) ? { reason: messageForResult(result) } : {}),
    };
    if (commandStatus === 'denied') status = 'denied';
    else if (commandStatus !== 'observed' || value === 'unknown') {
      if (status !== 'denied') status = 'partial';
    }
  }
  return {
    skillId: id,
    platform,
    status,
    posture: 'unknown',
    components,
    reason: 'A complete protected/unprotected conclusion is not inferred from partial host signals.',
  };
}

const EVIDENCE_DIMENSIONS = Object.freeze([
  'parityChecksum',
  'signedNodeIdentity',
  'freshness',
  'policy',
  'coordination',
  'hostAcceptance',
]);
const EVIDENCE_STATES = new Set(['verified', 'missing', 'failed', 'stale', 'unsupported', 'unknown']);

function normalizeEvidence(context, dimension) {
  const entry = context && context.evidence && context.evidence[dimension];
  if (typeof entry === 'boolean') return { status: 'untrusted_assertion', evidenceId: null };
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return { status: 'missing', evidenceId: null };
  }
  if (!EVIDENCE_STATES.has(entry.status)) {
    return { status: typeof entry.status === 'boolean' ? 'untrusted_assertion' : 'unknown', evidenceId: null };
  }
  if (
    entry.status === 'verified' &&
    (typeof entry.evidenceId !== 'string' || entry.evidenceId.trim() === '')
  ) {
    return { status: 'unknown', evidenceId: null };
  }
  return {
    status: entry.status,
    evidenceId: typeof entry.evidenceId === 'string' ? entry.evidenceId : null,
  };
}

function getResponseReadiness(context = {}) {
  const dimensions = {};
  const reasons = [];
  for (const dimension of EVIDENCE_DIMENSIONS) {
    const evidence = normalizeEvidence(context, dimension);
    dimensions[dimension] = evidence;
    if (evidence.status !== 'verified') {
      reasons.push(`${dimension}:${evidence.status}`);
    }
  }
  dimensions.containment = {
    status: 'unsupported',
    evidenceId: null,
    reason: 'Containment execution is unsupported; this package has no defense executor.',
  };
  reasons.push('containment:unsupported');
  return {
    status: 'NOT_READY',
    ready: false,
    dimensions,
    reasons,
    note: 'Catalog checksum parity is not signed node identity, freshness, policy, coordination, or host acceptance.',
  };
}

function normalizeHost(host) {
  if (typeof host !== 'string' || host.trim() === '') return { kind: 'uncertain', host: null };
  const normalized = host.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (normalized === '*' || normalized === '0.0.0.0') {
    return { kind: 'wildcard4', host: normalized };
  }
  if (normalized === '::' || normalized === '::0') {
    return { kind: 'wildcard6', host: normalized };
  }
  if (normalized === 'localhost') return { kind: 'uncertain', host: normalized };
  if (normalized.includes('%') || /[a-z]/i.test(normalized) && !normalized.includes(':')) {
    return { kind: 'uncertain', host: normalized };
  }
  if (normalized.includes(':')) return { kind: normalized === '::1' ? 'loopback6' : 'address6', host: normalized };
  if (/^127(?:\.\d{1,3}){3}$/.test(normalized)) return { kind: 'loopback4', host: normalized };
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(normalized)) return { kind: 'address4', host: normalized };
  return { kind: 'uncertain', host: normalized };
}

function addressOverlap(first, second) {
  if (first.kind === 'uncertain' || second.kind === 'uncertain') return 'uncertain';
  if (first.kind === 'wildcard4') {
    if (second.kind === 'address6' || second.kind === 'wildcard6' || second.kind === 'loopback6') {
      return 'uncertain';
    }
    return 'overlap';
  }
  if (second.kind === 'wildcard4') return addressOverlap(second, first);
  if (first.kind === 'wildcard6') {
    if (second.kind === 'address4' || second.kind === 'loopback4' || second.kind === 'wildcard4') {
      return 'uncertain';
    }
    return 'overlap';
  }
  if (second.kind === 'wildcard6') return addressOverlap(second, first);
  if (first.kind !== second.kind) return 'disjoint';
  return first.host === second.host ? 'overlap' : 'disjoint';
}

function validateService(service, index) {
  if (!service || typeof service !== 'object' || Array.isArray(service)) {
    throw new TypeError(`selectedServices[${index}] must be an object.`);
  }
  if (typeof service.id !== 'string' || service.id.trim() === '') {
    throw new TypeError(`selectedServices[${index}].id is required.`);
  }
  if (typeof service.role !== 'string' || service.role.trim() === '') {
    throw new TypeError(`selectedServices[${index}].role is required for role-aware planning.`);
  }
  if (!Number.isInteger(service.port) || service.port < 1 || service.port > 65535) {
    throw new TypeError(`selectedServices[${index}].port must be an explicitly configured TCP port.`);
  }
  if (typeof service.host !== 'string' || service.host.trim() === '') {
    throw new TypeError(`selectedServices[${index}].host must be explicitly configured; no host is assumed safe.`);
  }
  return {
    id: service.id,
    role: service.role,
    host: service.host,
    port: service.port,
    tls: service.tls === true,
    source: 'selected',
  };
}

function observedListenerEntries(observed) {
  if (Array.isArray(observed)) return observed;
  if (observed && Array.isArray(observed.listeners)) return observed.listeners;
  return [];
}

function evaluateListenerConflicts(observed, selectedServices = []) {
  if (!Array.isArray(selectedServices)) {
    throw new TypeError('selectedServices must be an array of explicitly configured services.');
  }
  const selected = selectedServices.map(validateService);
  const listenerRecords = observedListenerEntries(observed)
    .filter((listener) => listener && listener.state === 'LISTEN' && listener.protocol === 'tcp')
    .map((listener, index) => {
      if (!Number.isInteger(listener.port) || listener.port < 1 || listener.port > 65535) return null;
      return {
        id: typeof listener.serviceId === 'string' ? listener.serviceId : `observed-listener-${index + 1}`,
        role: typeof listener.role === 'string' ? listener.role : 'observed-host-service',
        host: typeof listener.host === 'string' ? listener.host : '',
        port: listener.port,
        source: 'observed',
        pid: Number.isInteger(listener.pid) ? listener.pid : null,
      };
    })
    .filter(Boolean);
  const entries = [...selected, ...listenerRecords];
  const conflicts = [];
  for (let leftIndex = 0; leftIndex < entries.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < entries.length; rightIndex += 1) {
      const left = entries[leftIndex];
      const right = entries[rightIndex];
      if (left.source === right.source && left.source === 'observed') continue;
      if (left.id === right.id || left.port !== right.port) continue;
      const overlap = addressOverlap(normalizeHost(left.host), normalizeHost(right.host));
      if (overlap === 'disjoint') continue;
      conflicts.push({
        status: overlap === 'overlap' ? 'conflict' : 'uncertain',
        port: left.port,
        protocol: 'tcp',
        addressRelation: overlap,
        tlsDoesNotAvoidBindCollision: Boolean(left.tls || right.tls),
        services: [
          { id: left.id, role: left.role, host: left.host, source: left.source },
          { id: right.id, role: right.role, host: right.host, source: right.source },
        ],
      });
    }
  }
  const observationStatus = observed && !Array.isArray(observed) ? observed.status : 'observed';
  const completeObservation = observationStatus === 'observed';
  return {
    status: conflicts.some((conflict) => conflict.status === 'conflict')
      ? 'conflicts'
      : conflicts.length || !completeObservation
        ? 'uncertain'
        : 'clear',
    conflicts,
    observationStatus: observationStatus || 'unknown',
    hostSafety: 'not_assumed',
    note: 'Only actual observed binds and explicitly configured role/host/port tuples are compared; TLS does not remove TCP bind collisions.',
  };
}

module.exports = Object.freeze({
  checkConfiguredHub,
  CATALOG,
  checksumCatalog,
  verifyCatalogIntegrity,
  executeReadOnlySkill,
  evaluateListenerConflicts,
  getResponseReadiness,
});