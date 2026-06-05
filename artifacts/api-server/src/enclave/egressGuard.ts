/**
 * Verification Enclave — egress guard.
 *
 * Enforces (does not merely assert) a zero-egress posture. When installed, all
 * outbound network paths are intercepted and DENIED unless the destination host
 * is loopback or on the configured allowlist:
 *
 *   • net.Socket.prototype.connect  → covers raw TCP, pg, ws, http/https
 *   • tls.connect                   → covers TLS sockets
 *   • dns.lookup / dns.promises     → blocks resolving non-allowlisted names
 *   • globalThis.fetch (undici)     → clear, early rejection for HTTP clients
 *
 * Denied attempts throw EgressDeniedError and are recorded so the enclave can
 * PROVE its posture at runtime (see /api/enclave/status). This is the technical
 * control behind SC.L2-3.13.* (boundary protection) for the air-gapped node.
 *
 * Scope/honesty: this is a defense-in-depth APPLICATION-layer control. It is
 * paired with a network-layer deny (Docker `internal: true` network) in the
 * air-gap bundle. Neither is a substitute for a physically air-gapped network;
 * together they make accidental or injected egress fail loudly.
 */
import net from "node:net";
import tls from "node:tls";
import dns from "node:dns";

export class EgressDeniedError extends Error {
  readonly code = "EGRESS_DENIED";
  constructor(
    public readonly host: string,
    public readonly port?: number,
  ) {
    super(
      `Enclave egress denied: outbound connection to ${host}${port ? ":" + port : ""} is not on the allowlist.`,
    );
    this.name = "EgressDeniedError";
  }
}

interface GuardState {
  installed: boolean;
  allow: Set<string>;
  blocked: number;
  allowed: number;
  attempts: Array<{ host: string; port?: number; ts: string }>;
}

const state: GuardState = {
  installed: false,
  allow: new Set<string>(),
  blocked: 0,
  allowed: 0,
  attempts: [],
};

const LOOPBACK = new Set([
  "127.0.0.1",
  "::1",
  "0.0.0.0",
  "localhost",
  "::ffff:127.0.0.1",
]);

/** Decision function: is this host reachable under the current allowlist? */
export function hostAllowed(host: string | null | undefined): boolean {
  if (!host) return true; // IPC / unix socket / no host → local
  const h = host.toLowerCase();
  if (LOOPBACK.has(h)) return true;
  return state.allow.has(h);
}

/**
 * Optional sink notified on every DENIED egress attempt. Used by the enclave to
 * route denials into the hash-chained security audit stream. Kept as an injected
 * callback so this low-level module stays free of any DB/import dependency and
 * cannot recurse into the network paths it intercepts. Fire-and-forget.
 */
type EgressDenialSink = (e: { host: string; port?: number }) => void;
let denialSink: EgressDenialSink | null = null;

export function setEgressDenialSink(sink: EgressDenialSink | null): void {
  denialSink = sink;
}

function record(host: string, port: number | undefined, ok: boolean): void {
  if (ok) {
    state.allowed++;
    return;
  }
  state.blocked++;
  state.attempts.push({ host, port, ts: new Date().toISOString() });
  if (state.attempts.length > 100) state.attempts.shift();
  if (denialSink) {
    try {
      denialSink({ host, port });
    } catch {
      /* a sink failure must never break the deny path */
    }
  }
}

const orig = {
  socketConnect: net.Socket.prototype.connect,
  tlsConnect: tls.connect,
  dnsLookup: dns.lookup,
  dnsPromLookup: dns.promises.lookup,
  fetch: globalThis.fetch,
};

function extractHostPort(args: unknown[]): {
  host: string | null;
  port?: number;
  ipc: boolean;
} {
  // net.connect()/createConnection() normalize their args into a single array
  // ([options, cb]) before invoking Socket.prototype.connect, so the real
  // options object is one level deep. Unwrap it before inspecting.
  const a = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (a !== null && typeof a === "object") {
    const o = a as { path?: string; host?: string; hostname?: string; port?: number };
    if (o.path) return { host: null, ipc: true };
    return { host: o.host ?? o.hostname ?? "localhost", port: o.port, ipc: false };
  }
  if (typeof a === "number") {
    // (port, host, ...) and (port, options, ...) overloads — tls.connect and
    // net.connect both accept an options object as the second arg, so the host
    // can live there. Defaulting to localhost without inspecting it would let
    // tls.connect(443, { host: "evil" }) bypass the guard.
    const second = args[1];
    if (typeof second === "string") {
      return { host: second, port: a, ipc: false };
    }
    if (second !== null && typeof second === "object") {
      const o = second as { path?: string; host?: string; hostname?: string };
      if (o.path) return { host: null, ipc: true };
      return { host: o.host ?? o.hostname ?? "localhost", port: a, ipc: false };
    }
    return { host: "localhost", port: a, ipc: false };
  }
  if (typeof a === "string") {
    return { host: null, ipc: true }; // IPC path
  }
  return { host: "localhost", ipc: false };
}

function guardConnect(args: unknown[]): void {
  const { host, port, ipc } = extractHostPort(args);
  if (!ipc && !hostAllowed(host)) {
    record(host ?? "unknown", port, false);
    throw new EgressDeniedError(host ?? "unknown", port);
  }
  record(host ?? "ipc", port, true);
}

/** Install the guard. Idempotent; extra allowlist entries are merged. */
export function installEgressGuard(opts: { allowlist?: string[] } = {}): void {
  for (const h of opts.allowlist ?? []) state.allow.add(h.toLowerCase());
  if (state.installed) return;
  state.installed = true;

  net.Socket.prototype.connect = function (
    this: net.Socket,
    ...args: unknown[]
  ) {
    guardConnect(args);
    return (orig.socketConnect as (...a: unknown[]) => net.Socket).apply(
      this,
      args,
    );
  } as typeof net.Socket.prototype.connect;

  (tls as { connect: unknown }).connect = function (...args: unknown[]) {
    guardConnect(args);
    return (orig.tlsConnect as (...a: unknown[]) => unknown).apply(tls, args);
  };

  (dns as { lookup: unknown }).lookup = function (
    hostname: string,
    ...rest: unknown[]
  ) {
    if (!hostAllowed(hostname)) {
      record(hostname, undefined, false);
      const cb = rest[rest.length - 1];
      const err = new EgressDeniedError(hostname);
      if (typeof cb === "function") return (cb as (e: Error) => void)(err);
      throw err;
    }
    return (orig.dnsLookup as (...a: unknown[]) => unknown)(hostname, ...rest);
  };

  (dns.promises as { lookup: unknown }).lookup = async function (
    hostname: string,
    ...rest: unknown[]
  ) {
    if (!hostAllowed(hostname)) {
      record(hostname, undefined, false);
      throw new EgressDeniedError(hostname);
    }
    return (orig.dnsPromLookup as (...a: unknown[]) => unknown)(
      hostname,
      ...rest,
    );
  };

  if (orig.fetch) {
    globalThis.fetch = (async (input: unknown, init?: unknown) => {
      let host: string | null = null;
      try {
        const raw =
          typeof input === "string"
            ? input
            : ((input as { url?: string })?.url ?? String(input));
        host = new URL(raw).hostname;
      } catch {
        host = null;
      }
      if (host && !hostAllowed(host)) {
        record(host, undefined, false);
        throw new EgressDeniedError(host);
      }
      record(host ?? "local", undefined, true);
      return (orig.fetch as (...a: unknown[]) => Promise<unknown>)(input, init);
    }) as typeof fetch;
  }
}

/** Restore original network functions. Mainly for tests. */
export function uninstallEgressGuard(): void {
  if (!state.installed) return;
  net.Socket.prototype.connect = orig.socketConnect;
  (tls as { connect: unknown }).connect = orig.tlsConnect;
  (dns as { lookup: unknown }).lookup = orig.dnsLookup;
  (dns.promises as { lookup: unknown }).lookup = orig.dnsPromLookup;
  if (orig.fetch) globalThis.fetch = orig.fetch;
  state.installed = false;
  state.allow.clear();
}

export function getEgressStats() {
  return {
    installed: state.installed,
    allowlist: [...state.allow],
    blocked: state.blocked,
    allowed: state.allowed,
    attempts: [...state.attempts],
  };
}

export function resetEgressStats(): void {
  state.blocked = 0;
  state.allowed = 0;
  state.attempts = [];
}
