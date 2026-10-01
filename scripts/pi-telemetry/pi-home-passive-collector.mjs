#!/usr/bin/env node
/**
 * Read-only local diagnostics for an explicitly installed Sovereign Pi add-on.
 * No probes are sent; neighbour data comes only from the kernel cache.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { spawnSync } from "node:child_process";

const OUTPUT = process.env.PI_HOME_PASSIVE_OUTPUT ||
  "/var/lib/pi-fleet/home-network-passive/measurements.json";
const SYS_CLASS_NET = process.env.PI_HOME_PASSIVE_SYS_CLASS_NET || "/sys/class/net";
const THERMAL_FILE = process.env.PI_HOME_PASSIVE_THERMAL_FILE ||
  "/sys/class/thermal/thermal_zone0/temp";
const IP_COMMAND = process.env.PI_HOME_PASSIVE_IP_COMMAND || "ip";
const MAX_NEIGHBOURS = 32;
const MAX_IP_OUTPUT = 32 * 1024;

function rootFilesystem() {
  const stats = fs.statfsSync("/");
  const blockSize = Number(stats.bsize);
  const totalBytes = Number(stats.blocks) * blockSize;
  const availableBytes = Number(stats.bavail) * blockSize;
  if (![blockSize, totalBytes, availableBytes].every(Number.isSafeInteger) ||
      blockSize <= 0 || totalBytes <= 0 || availableBytes < 0 ||
      availableBytes > totalBytes) {
    throw new Error("root filesystem returned invalid byte counts");
  }
  const usedBytes = totalBytes - availableBytes;
  return {
    totalBytes,
    availableBytes,
    usedBytes,
    usedPercent: Math.round(usedBytes / totalBytes * 1000) / 10,
  };
}

function thermalZone0() {
  try {
    const stat = fs.lstatSync(THERMAL_FILE);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      return { valueC: null, unavailableReason: "thermal_sensor_not_regular_file" };
    }
    const raw = fs.readFileSync(THERMAL_FILE, "utf8").trim();
    if (!/^-?\d{1,7}$/.test(raw)) {
      return { valueC: null, unavailableReason: "thermal_sensor_invalid_value" };
    }
    const milliC = Number(raw);
    if (milliC < -40_000 || milliC > 150_000) {
      return { valueC: null, unavailableReason: "thermal_sensor_value_out_of_range" };
    }
    return { valueC: Math.round(milliC / 100) / 10 };
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EACCES") {
      return { valueC: null, unavailableReason: "thermal_sensor_unavailable" };
    }
    throw error;
  }
}

function interfaces() {
  let allNames;
  try {
    allNames = fs.readdirSync(SYS_CLASS_NET, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
      .map((entry) => entry.name)
      .filter((name) => /^[A-Za-z0-9_.:-]{1,32}$/.test(name))
      .sort();
  } catch {
    return { available: false, unavailableReason: "interface_inventory_unavailable" };
  }
  const names = allNames.slice(0, 32);
  function byteCounter(name, kind) {
    const file = path.join(SYS_CLASS_NET, name, "statistics", kind);
    try {
      const value = fs.readFileSync(file, "utf8").trim();
      if (!/^\d{1,16}$/.test(value)) return null;
      const parsed = Number(value);
      return Number.isSafeInteger(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return {
    available: true,
    trafficSource: "local_kernel_interface_counters_since_boot",
    names: names.map((name) => {
      let operstate = null;
      try {
        const value = fs.readFileSync(path.join(SYS_CLASS_NET, name, "operstate"), "utf8").trim();
        if (["up", "down", "unknown", "dormant", "notpresent", "lowerlayerdown"].includes(value)) {
          operstate = value;
        }
      } catch { /* interface state is unavailable; do not infer it */ }
      const rxBytes = byteCounter(name, "rx_bytes");
      const txBytes = byteCounter(name, "tx_bytes");
      return {
        name,
        operstate,
        rxBytes,
        txBytes,
        ...(rxBytes === null || txBytes === null
          ? { trafficUnavailableReason: "interface_counter_unavailable" } : {}),
        ...(operstate === null ? { unavailableReason: "interface_operstate_unavailable" } : {}),
      };
    }),
    truncated: allNames.length > 32,
  };
}

export function neighbours(command = IP_COMMAND) {
  const result = spawnSync(command, ["-j", "neigh", "show"], {
    encoding: "utf8",
    timeout: 1500,
    maxBuffer: MAX_IP_OUTPUT,
  });
  if (result.error) {
    return {
      available: false,
      unavailableReason: result.error.code === "ENOENT" ? "ip_command_unavailable" : "ip_command_failed",
    };
  }
  if (result.status !== 0) {
    return { available: false, unavailableReason: "ip_neighbour_cache_read_failed" };
  }
  let rows;
  try {
    rows = JSON.parse(result.stdout);
    if (!Array.isArray(rows)) throw new Error("not an array");
  } catch {
    return { available: false, unavailableReason: "ip_neighbour_cache_invalid_json" };
  }
  const entries = [];
  for (const row of rows) {
    if (!row || typeof row !== "object" || Array.isArray(row) ||
        typeof row.dst !== "string" || !net.isIP(row.dst) ||
        typeof row.dev !== "string" || !/^[A-Za-z0-9_.:-]{1,32}$/.test(row.dev)) continue;
    const rawStates = Array.isArray(row.state) ? row.state : [row.state];
    const state = rawStates.find((value) =>
      typeof value === "string" && /^[A-Z_]{1,24}$/.test(value)) || null;
    entries.push({ address: row.dst, interface: row.dev, state });
    if (entries.length === MAX_NEIGHBOURS) break;
  }
  return {
    available: true,
    source: "kernel_neighbour_cache",
    entries,
    truncated: rows.length > MAX_NEIGHBOURS,
    note: "Bounded cache observation only; not a scan or authoritative client list.",
  };
}

export function collect() {
  const memoryTotalBytes = os.totalmem();
  const memoryFreeBytes = os.freemem();
  const loadAverage1m = os.loadavg()[0];
  if (!Number.isSafeInteger(memoryTotalBytes) || !Number.isSafeInteger(memoryFreeBytes) ||
      memoryTotalBytes <= 0 || memoryFreeBytes < 0 || memoryFreeBytes > memoryTotalBytes) {
    throw new Error("host memory counters returned invalid byte counts");
  }
  return {
    schemaVersion: 1,
    observedAt: new Date().toISOString(),
    source: "local_host_diagnostics",
    host: {
      uptimeSeconds: Math.floor(os.uptime()),
      loadAverage1m: Number.isFinite(loadAverage1m) ? loadAverage1m : null,
      memory: {
        totalBytes: memoryTotalBytes,
        freeBytes: memoryFreeBytes,
        usedPercent: Math.round((memoryTotalBytes - memoryFreeBytes) / memoryTotalBytes * 1000) / 10,
      },
      rootFilesystem: rootFilesystem(),
      thermalZone0: thermalZone0(),
      interfaces: interfaces(),
    },
    neighbourObservation: neighbours(),
    scope: {
      traffic: "not_measured",
      hostInterfaceTraffic: "cumulative_host_only_since_boot_not_router_or_lan_traffic",
      accessPointClients: "not_measured",
      radioSignal: "not_measured",
      routerMetrics: "not_measured",
    },
  };
}

function assertNoSymlinkComponents(target) {
  const absolute = path.resolve(target);
  let current = path.parse(absolute).root;
  for (const component of absolute.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, component);
    try {
      if (fs.lstatSync(current).isSymbolicLink()) {
        throw new Error(`unsafe diagnostics path component: ${current}`);
      }
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
}

export function writeAtomic(file, data) {
  const absolute = path.resolve(file);
  const directory = path.dirname(absolute);
  const owner = process.getuid?.();
  assertNoSymlinkComponents(directory);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  assertNoSymlinkComponents(directory);
  const directoryStat = fs.lstatSync(directory);
  if (!directoryStat.isDirectory() || directoryStat.isSymbolicLink() ||
      (owner !== undefined && directoryStat.uid !== owner) ||
      (directoryStat.mode & 0o777) !== 0o700) {
    throw new Error(`unsafe diagnostics output directory: ${directory}`);
  }
  try {
    const stat = fs.lstatSync(absolute);
    if (!stat.isFile() || stat.isSymbolicLink() ||
        (owner !== undefined && stat.uid !== owner) || (stat.mode & 0o777) !== 0o600) {
      throw new Error(`unsafe diagnostics output file: ${absolute}`);
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const temporary = `${absolute}.${process.pid}.${Date.now()}.tmp`;
  try {
    const fd = fs.openSync(temporary, "wx", 0o600);
    try {
      fs.writeFileSync(fd, `${JSON.stringify(data, null, 2)}\n`);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temporary, absolute);
    const directoryFd = fs.openSync(directory, fs.constants.O_RDONLY);
    try { fs.fsyncSync(directoryFd); } finally { fs.closeSync(directoryFd); }
  } catch (error) {
    try { fs.unlinkSync(temporary); } catch {}
    throw error;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const result = collect();
    if (process.argv[2] === "--once") {
      const output = process.argv[3] === "--stdout";
      if (output) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      else {
        writeAtomic(OUTPUT, result);
        process.stdout.write(`Local passive diagnostics written to ${OUTPUT}\n`);
      }
    } else {
      throw new Error("usage: pi-home-passive-collector.mjs --once [--stdout]");
    }
  } catch (error) {
    process.stderr.write(`pi-home-passive-collector: ${error.message}\n`);
    process.exitCode = 1;
  }
}