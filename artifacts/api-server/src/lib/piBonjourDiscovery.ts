import { spawn as nodeSpawn, type ChildProcess } from "node:child_process";

export type PiBonjourCandidate = {
  instance: string;
  hostname: string | null;
  port: number | null;
  roleHint: "sovereign" | "pentest" | null;
};

type SpawnProcess = (command: string, args: readonly string[]) => ChildProcess;
type DiscoveryOptions = {
  platform?: NodeJS.Platform;
  spawnProcess?: SpawnProcess;
  browseMs?: number;
  resolveMs?: number;
  maxCandidates?: number;
};

const SERVICE_TYPE = "_gp-pi._tcp";
const DOMAIN = "local";
const MAX_BROWSE_OUTPUT = 32 * 1024;
const MAX_RESOLVE_OUTPUT = 16 * 1024;
const INSTANCE_BYTE_LIMIT = 63;

function appendBounded(current: string, chunk: Buffer | string, limit: number): string {
  const remaining = limit - Buffer.byteLength(current, "utf8");
  if (remaining <= 0) return current;
  const next = typeof chunk === "string" ? chunk : chunk.toString("utf8");
  return current + Buffer.from(next, "utf8").subarray(0, remaining).toString("utf8");
}

function safeInstance(value: string): string | null {
  const instance = value.trim();
  if (
    !instance ||
    Buffer.byteLength(instance, "utf8") > INSTANCE_BYTE_LIMIT ||
    /[\u0000-\u001f\u007f]/.test(instance) ||
    !/^[\p{L}\p{N} ._()'-]+$/u.test(instance)
  ) return null;
  return instance;
}

/** Parse only dns-sd browse rows for our fixed local service type. */
export function parsePiBonjourBrowse(output: string): string[] {
  const seen = new Set<string>();
  const instances: string[] = [];
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/\bAdd\s+\d+\s+\d+\s+local\.\s+_gp-pi\._tcp\.?\s+(.+?)\s*$/i);
    if (!match) continue;
    const instance = safeInstance(match[1]);
    if (!instance || seen.has(instance.toLowerCase())) continue;
    seen.add(instance.toLowerCase());
    instances.push(instance);
  }
  return instances;
}

/** Parse a dns-sd resolve response without treating TXT metadata as identity proof. */
export function parsePiBonjourResolve(instance: string, output: string): PiBonjourCandidate {
  const reachable = output.match(/\bcan be reached at\s+([A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?\.?):(\d{1,5})\b/i);
  const resolvedHost = reachable?.[1]?.replace(/\.$/, "") ?? null;
  const hostname = resolvedHost && resolvedHost.length <= 253 &&
    resolvedHost.split(".").every((label) => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label))
    ? resolvedHost
    : null;
  const parsedPort = reachable ? Number(reachable[2]) : NaN;
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : null;
  const roleMatch = output.match(/(?:^|[\s"';,])role\s*=\s*["']?(sovereign|pentest)(?=$|[\s"';,])/im);
  const roleHint = roleMatch?.[1]?.toLowerCase() as PiBonjourCandidate["roleHint"] ?? null;
  return {
    instance,
    hostname: hostname && port ? hostname : null,
    port: hostname && port ? port : null,
    roleHint,
  };
}

function unavailable(message: string): Error {
  return new Error(message);
}

function browseServices(
  spawnProcess: SpawnProcess,
  browseMs: number,
): Promise<string> {
  return new Promise((resolve, reject) => {
    let output = "";
    let settled = false;
    let plannedStop = false;
    let timer: NodeJS.Timeout;
    let child: ChildProcess;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(output);
    };
    try {
      child = spawnProcess("/usr/bin/dns-sd", ["-B", SERVICE_TYPE, DOMAIN]);
    } catch {
      reject(unavailable("bonjour_unavailable"));
      return;
    }
    child.stdout?.on("data", (chunk: Buffer | string) => {
      output = appendBounded(output, chunk, MAX_BROWSE_OUTPUT);
    });
    child.on("error", () => finish(unavailable("bonjour_unavailable")));
    child.on("close", (code) => {
      if (plannedStop || code === 0) finish();
      else finish(unavailable("bonjour_unavailable"));
    });
    timer = setTimeout(() => {
      plannedStop = true;
      child.kill("SIGTERM");
      finish();
    }, browseMs);
  });
}

function resolveService(
  spawnProcess: SpawnProcess,
  instance: string,
  resolveMs: number,
): Promise<PiBonjourCandidate> {
  return new Promise((resolve, reject) => {
    let output = "";
    let settled = false;
    let timer: NodeJS.Timeout;
    let child: ChildProcess;
    const unresolvedCandidate = (): PiBonjourCandidate => {
      const partial = parsePiBonjourResolve(instance, output);
      return { ...partial, hostname: null, port: null };
    };
    const finish = (error?: Error, candidate = unresolvedCandidate()) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(candidate);
    };
    try {
      child = spawnProcess("/usr/bin/dns-sd", ["-L", instance, SERVICE_TYPE, DOMAIN]);
    } catch {
      reject(unavailable("bonjour_unavailable"));
      return;
    }
    child.stdout?.on("data", (chunk: Buffer | string) => {
      output = appendBounded(output, chunk, MAX_RESOLVE_OUTPUT);
      const candidate = parsePiBonjourResolve(instance, output);
      if (candidate.hostname && candidate.port) {
        finish(undefined, candidate);
        child.kill("SIGTERM");
      }
    });
    child.on("error", () => finish(unavailable("bonjour_unavailable")));
    child.on("close", (code) => {
      if (code !== 0) {
        finish(unavailable("bonjour_unavailable"));
        return;
      }
      finish();
    });
    timer = setTimeout(() => {
      child.kill("SIGTERM");
      finish(undefined, unresolvedCandidate());
    }, resolveMs);
  });
}

/**
 * Performs bounded local Bonjour discovery using Apple's fixed dns-sd utility.
 * No caller-controlled service, host, URL, or command is accepted.
 */
export async function discoverNearbyPiServices(options: DiscoveryOptions = {}): Promise<PiBonjourCandidate[]> {
  const platform = options.platform ?? process.platform;
  if (platform !== "darwin") throw unavailable("mac_hub_required");
  const spawnProcess = options.spawnProcess ?? ((command, args) =>
    nodeSpawn(command, [...args], { stdio: ["ignore", "pipe", "ignore"] }));
  const browseMs = options.browseMs ?? 1_500;
  const resolveMs = options.resolveMs ?? 1_200;
  const maxCandidates = Math.min(Math.max(options.maxCandidates ?? 8, 0), 8);
  const discovered = parsePiBonjourBrowse(await browseServices(spawnProcess, browseMs))
    .slice(0, maxCandidates);
  return Promise.all(discovered.map((instance) =>
    resolveService(spawnProcess, instance, resolveMs)));
}