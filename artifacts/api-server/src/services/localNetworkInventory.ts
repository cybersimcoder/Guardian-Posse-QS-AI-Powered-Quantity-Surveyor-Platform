import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { performance } from "node:perf_hooks";

const exec = promisify(execFile);
type Family = "IPv4" | "IPv6";
export type NetworkVlan = { name: string; vlanId: number; parent: string | null };
export type NetworkRoute = {
  family: Family; destination: string; gateway: string | null; interface: string | null;
  flags: string | null; table: string | null; type: string | null;
};
type Run = (program: string, args: string[]) => Promise<string>;
const runCommand: Run = async (program, args) => (await exec(program, args, {
  timeout: 4_000, maxBuffer: 512 * 1024, encoding: "utf8",
  env: { LC_ALL: "C", LANG: "C", PATH: "/usr/sbin:/usr/bin:/sbin:/bin" },
})).stdout;
const name = (value: unknown): value is string => typeof value === "string" && /^[a-zA-Z0-9_.:-]{1,64}$/.test(value);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): string | null => typeof value === "string" && value.length < 256 ? value : null;

export function parseMacVlans(raw: string): NetworkVlan[] {
  if (!/^[a-zA-Z0-9_.:-]+:\s+flags=/m.test(raw)) throw Error("Unexpected interface inventory");
  let current = "";
  const result: NetworkVlan[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const header = /^([a-zA-Z0-9_.:-]+):\s+flags=/.exec(line);
    if (header) current = header[1]!;
    const vlan = /\bvlan:\s*(\d+).*?\bparent interface:\s*(\S+)/.exec(line);
    if (current && vlan && Number(vlan[1]) <= 4094 && name(vlan[2]))
      result.push({ name: current, vlanId: Number(vlan[1]), parent: vlan[2] });
  }
  return result;
}

export function parseLinuxVlans(raw: string): NetworkVlan[] {
  const rows: unknown = JSON.parse(raw);
  if (!Array.isArray(rows)) throw Error("Unexpected link inventory");
  const parents = new Map(rows.filter(record).map(row => [row.ifindex, row.ifname]));
  return rows.filter(record).flatMap(row => {
    const info = row.linkinfo;
    if (!name(row.ifname) || !record(info) || info.info_kind !== "vlan" || !record(info.info_data)) return [];
    const id = info.info_data.id;
    if (!Number.isInteger(id) || Number(id) < 0 || Number(id) > 4094) return [];
    const parent = name(row.link) ? row.link : parents.get(row.link_index);
    return [{ name: row.ifname, vlanId: Number(id), parent: name(parent) ? parent : null }];
  });
}

export function parseMacRoutes(raw: string): NetworkRoute[] {
  let family: Family | null = null;
  let interfaceColumn = -1;
  let sawHeader = false;
  const result: NetworkRoute[] = [];
  for (const line of raw.split(/\r?\n/)) {
    if (/^Internet6:/.test(line)) { family = "IPv6"; interfaceColumn = -1; }
    else if (/^Internet:/.test(line)) { family = "IPv4"; interfaceColumn = -1; }
    const fields = line.trim().split(/\s+/);
    if (fields[0] === "Destination") {
      interfaceColumn = fields.findIndex(value => value === "Netif" || value === "Iface");
      sawHeader ||= family !== null && interfaceColumn >= 0;
      continue;
    }
    if (!family || interfaceColumn < 0 || fields.length <= interfaceColumn || !name(fields[interfaceColumn])) continue;
    if (!/^(default|[0-9a-fA-F:.]+(?:%[a-zA-Z0-9_.:-]+)?(?:\/\d{1,3})?)$/.test(fields[0]!)) continue;
    result.push({
      family, destination: fields[0] === "default" ? family === "IPv4" ? "0.0.0.0/0" : "::/0" : fields[0]!,
      gateway: fields[1]!.startsWith("link#") ? null : fields[1]!, interface: fields[interfaceColumn]!,
      flags: fields[2]!, table: null, type: fields[1]!.startsWith("link#") ? "connected" : null,
    });
  }
  if (!sawHeader) throw Error("Unexpected route inventory");
  return result;
}

export function parseLinuxRoutes(raw: string, family: Family): NetworkRoute[] {
  const rows: unknown = JSON.parse(raw);
  if (!Array.isArray(rows)) throw Error("Unexpected route inventory");
  return rows.filter(record).map(row => ({
    family, destination: row.dst === "default" || row.dst == null ? family === "IPv4" ? "0.0.0.0/0" : "::/0" : String(row.dst),
    gateway: text(row.gateway), interface: name(row.dev) ? row.dev : null,
    flags: Array.isArray(row.flags) ? row.flags.filter(value => typeof value === "string").join(", ") : null,
    table: typeof row.table === "number" ? String(row.table) : text(row.table), type: text(row.type),
  }));
}

async function linuxIp(args: string[], run: Run): Promise<string> {
  // Fixed programs and literal arguments only: no shell, PATH lookup, sudo or remote targets.
  for (const program of ["/usr/sbin/ip", "/sbin/ip", "/usr/bin/ip", "/bin/ip"]) {
    try { return await run(program, args); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  }
  throw Error("ip utility not installed");
}

export async function collectLocalNetworkInventory(options: {
  platform?: string; interfaces?: typeof os.networkInterfaces; run?: Run;
} = {}) {
  const started = performance.now(), platform = options.platform ?? os.platform();
  const run = options.run ?? runCommand;
  const sources: { id: "interfaces" | "vlans" | "routes-v4" | "routes-v6"; state: "available" | "unavailable"; source: string; detail: string }[] = [];
  let interfaces: { name: string; mac: string | null; addresses: { address: string; netmask: string; cidr: string | null; family: Family; internal: boolean }[] }[] = [];
  try {
    interfaces = Object.entries((options.interfaces ?? os.networkInterfaces)()).map(([key, rows]) => ({
      name: key, mac: rows?.find(row => row.mac !== "00:00:00:00:00:00")?.mac ?? null,
      addresses: (rows ?? []).map(row => ({ address: row.address, netmask: row.netmask, cidr: row.cidr,
        family: row.family as Family, internal: row.internal })),
    }));
    sources.push({ id: "interfaces", state: "available", source: "os.networkInterfaces", detail: "Current interface addresses and netmasks" });
  } catch {
    sources.push({ id: "interfaces", state: "unavailable", source: "os.networkInterfaces", detail: "Refresh to retry the interface read" });
  }
  let vlans: NetworkVlan[] = [], routes: NetworkRoute[] = [];
  if (platform === "darwin") {
    const [links, routeTable] = await Promise.allSettled([run("/sbin/ifconfig", ["-a"]), run("/usr/sbin/netstat", ["-rn"])]);
    try {
      if (links.status !== "fulfilled") throw Error("Link read failed");
      vlans = parseMacVlans(links.value);
      sources.push({ id: "vlans", state: "available", source: "ifconfig -a", detail: "OS-configured VLAN interfaces" });
    } catch { sources.push({ id: "vlans", state: "unavailable", source: "ifconfig -a", detail: "Refresh to retry the VLAN read" }); }
    try {
      if (routeTable.status !== "fulfilled") throw Error("Route read failed");
      routes = parseMacRoutes(routeTable.value);
      for (const id of ["routes-v4", "routes-v6"] as const)
        sources.push({ id, state: (id === "routes-v4" ? /^Internet:/m : /^Internet6:/m).test(routeTable.value)
          ? "available" : "unavailable", source: "netstat -rn", detail: "Current kernel route table" });
    } catch {
      for (const id of ["routes-v4", "routes-v6"] as const)
        sources.push({ id, state: "unavailable", source: "netstat -rn", detail: "Refresh to retry the route read" });
    }
  } else if (platform === "linux") {
    const results = await Promise.allSettled([
      linuxIp(["-d", "-j", "link", "show"], run),
      linuxIp(["-j", "-4", "route", "show", "table", "all"], run),
      linuxIp(["-j", "-6", "route", "show", "table", "all"], run),
    ]);
    for (const [index, id] of (["vlans", "routes-v4", "routes-v6"] as const).entries()) {
      try {
        const value = results[index]!;
        if (value.status !== "fulfilled") throw Error("Source read failed");
        if (id === "vlans") vlans = parseLinuxVlans(value.value);
        else routes.push(...parseLinuxRoutes(value.value, id === "routes-v4" ? "IPv4" : "IPv6"));
        sources.push({ id, state: "available", source: id === "vlans" ? "ip -d -j link" : `ip -j -${index === 1 ? 4 : 6} route`, detail: "Current operating-system configuration" });
      } catch { sources.push({ id, state: "unavailable", source: "ip", detail: "Refresh to retry this local source" }); }
    }
  } else {
    for (const id of ["vlans", "routes-v4", "routes-v6"] as const)
      sources.push({ id, state: "unavailable", source: platform, detail: "Use a supported macOS or Linux Hub for this source" });
  }
  const truncated = interfaces.length > 128 || vlans.length > 128 || routes.length > 2048;
  return { capturedAt: new Date().toISOString(), platform, scope: "local-hub" as const,
    collectionDurationMs: Math.round(performance.now() - started), interfaces: interfaces.slice(0, 128),
    vlans: vlans.slice(0, 128), routes: routes.slice(0, 2048), sources, truncated };
}

let cached: Promise<Awaited<ReturnType<typeof collectLocalNetworkInventory>>> | undefined;
let expiresAt = 0;
/** Coalesce local readers and bound repeated OS invocations; retain the real capture timestamp. */
export function readLocalNetworkInventory() {
  if (!cached || Date.now() >= expiresAt) {
    expiresAt = Date.now() + 5_000;
    const request = collectLocalNetworkInventory();
    cached = request;
    void request.catch(() => { if (cached === request) cached = undefined; });
  }
  return cached;
}
