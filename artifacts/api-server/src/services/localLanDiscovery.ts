import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import net from "node:net";

const execFileAsync = promisify(execFile);
const PI_OUIS = ["b8:27:eb", "dc:a6:32", "e4:5f:01", "d8:3a:dd", "2c:cf:67"];
export const LOCAL_DIAGNOSTIC_PORTS = [22, 443, 8080, 8090] as const;
let probeInFlight = false;
export type LanInterface = { name: string; address: string; netmask: string };
export type LanNeighbor = {
  ip: string; mac: string; hostname: string | null; interface: string;
  hardwareHint: "possible_raspberry_pi" | "unknown";
  identity: "unverified"; reachability: "unknown";
};

function ipv4(value: string): number | null {
  if (net.isIP(value) !== 4) return null;
  const parts = value.split(".").map(Number);
  return (parts[0] * 2 ** 24 + parts[1] * 2 ** 16 + parts[2] * 256 + parts[3]) >>> 0;
}
function unicast(value: string): boolean {
  const number = ipv4(value);
  return number !== null && number !== 0 && !value.startsWith("127.") && number < 0xe0000000;
}

export function localLanInterfaces(values = os.networkInterfaces()): LanInterface[] {
  return Object.entries(values).flatMap(([name, addresses]) => (addresses ?? [])
    .filter(address => !address.internal && address.family === "IPv4" && unicast(address.address))
    .map(address => ({ name, address: address.address, netmask: address.netmask })));
}

export function parseLanNeighbors(raw: string): LanNeighbor[] {
  const found = new Map<string, LanNeighbor>();
  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(/^(.+?)\s+\(([^)]+)\)\s+at\s+([0-9a-f:]+)\s+on\s+([a-z0-9_.:-]+)\b/i);
    if (!match || !unicast(match[2])) continue;
    // macOS ARP sometimes prints an octet without a leading zero.
    const octets = match[3].split(":");
    if (octets.length !== 6 || octets.some(octet => !/^[0-9a-f]{1,2}$/i.test(octet))) continue;
    const mac = octets.map(octet => octet.padStart(2, "0").toLowerCase()).join(":");
    if ((parseInt(octets[0], 16) & 1) || mac === "00:00:00:00:00:00") continue;
    const hostname = match[1] === "?" ? null : match[1].slice(0, 253);
    const possiblePi = PI_OUIS.some(oui => mac.startsWith(oui)) ||
      /(^|[.-])(raspberrypi|pi|gp-pi)([.-]|$)/i.test(hostname ?? "");
    const neighbor: LanNeighbor = {
      ip: match[2], mac, hostname, interface: match[4],
      hardwareHint: possiblePi ? "possible_raspberry_pi" : "unknown",
      identity: "unverified", reachability: "unknown",
    };
    found.set(`${neighbor.interface}:${neighbor.ip}:${mac}`, neighbor);
    if (found.size >= 512) break;
  }
  return [...found.values()];
}

export function requireMacLan(platform: NodeJS.Platform = process.platform): void {
  if (platform !== "darwin") throw new Error("MAC_HUB_REQUIRED");
}

export async function discoverLocalLan(options: {
  platform?: NodeJS.Platform; interfaces?: LanInterface[];
  readArp?: () => Promise<string>;
} = {}) {
  requireMacLan(options.platform);
  const interfaces = options.interfaces ?? localLanInterfaces();
  const raw = await (options.readArp ?? (async () => {
    const { stdout } = await execFileAsync("/usr/sbin/arp", ["-an"], {
      timeout: 6000, maxBuffer: 256 * 1024, encoding: "utf8",
    });
    return stdout;
  }))();
  const names = new Set(interfaces.map(value => value.name));
  return {
    source: "macos_neighbor_cache" as const, capturedAt: new Date().toISOString(),
    interfaces, diagnosticPorts: LOCAL_DIAGNOSTIC_PORTS,
    neighbors: parseLanNeighbors(raw).filter(neighbor => names.has(neighbor.interface)),
    registration: "not_performed" as const,
  };
}

/** One explicitly requested service connection, never a subnet or port sweep. */
export function validateLocalProbe(ip: unknown, interfaceName: unknown, port: unknown, interfaces: LanInterface[]) {
  if (typeof ip !== "string" || !unicast(ip) || typeof interfaceName !== "string" ||
      !Number.isInteger(port) || !LOCAL_DIAGNOSTIC_PORTS.includes(port as 22)) {
    throw new Error("INVALID_LOCAL_PROBE");
  }
  const number = ipv4(ip)!;
  const selected = interfaces.filter(value => value.name === interfaceName);
  const match = selected.find(value => {
    const own = ipv4(value.address), mask = ipv4(value.netmask);
    if (own === null || mask === null || mask === 0 || !unicast(value.address)) return false;
    // Require a contiguous subnet mask and exclude its network/broadcast addresses.
    const inverse = (~mask) >>> 0;
    if ((inverse & (inverse + 1)) !== 0) return false;
    const network = (own & mask) >>> 0;
    const broadcast = (network | inverse) >>> 0;
    return ((number & mask) >>> 0) === network && number !== network && number !== broadcast;
  });
  if (!match) throw new Error("TARGET_NOT_ON_SELECTED_LOCAL_SUBNET");
  return { ip, port: port as number, localAddress: match.address, interface: interfaceName };
}

export async function probeLocalService(ip: unknown, interfaceName: unknown, port: unknown, options: {
  platform?: NodeJS.Platform; interfaces?: LanInterface[];
  connect?: (target: ReturnType<typeof validateLocalProbe>) => Promise<string>;
} = {}) {
  requireMacLan(options.platform);
  const target = validateLocalProbe(ip, interfaceName, port, options.interfaces ?? localLanInterfaces());
  if (probeInFlight) throw new Error("LOCAL_PROBE_BUSY");
  probeInFlight = true;
  const connect = options.connect ?? (async selected => new Promise<string>(resolve => {
    const socket = new net.Socket();
    let settled = false;
    const done = (result: string) => {
      if (settled) return;
      settled = true; socket.destroy(); resolve(result);
    };
    socket.setTimeout(2000);
    socket.once("connect", () => done("tcp_connected"));
    socket.once("timeout", () => done("timeout"));
    socket.once("error", error => done(
      ({ ECONNREFUSED: "connection_refused", ENETUNREACH: "network_unreachable",
        EHOSTUNREACH: "host_unreachable" } as Record<string, string>)[(error as NodeJS.ErrnoException).code ?? ""] ?? "connection_error",
    ));
    socket.connect({ host: selected.ip, port: selected.port, localAddress: selected.localAddress });
  }));
  try {
    return {
      ip: target.ip, port: target.port, interface: target.interface,
      result: await connect(target), checkedAt: new Date().toISOString(),
      identity: "unverified" as const, registration: "not_performed" as const,
    };
  } finally { probeInFlight = false; }
}