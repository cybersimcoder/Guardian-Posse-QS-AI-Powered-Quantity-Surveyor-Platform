#!/usr/bin/env node
/** Local observations only. No installation, restart, scanning, or credential changes. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const STATES = new Set(["active", "inactive", "failed", "activating", "deactivating",
  "running", "waiting", "exited", "dead", "start", "auto-restart", "loaded", "not-found",
  "enabled", "disabled", "static", "indirect", "masked", "always", "on-failure", "no"]);
const number = value => /^\d{1,12}$/.test(String(value ?? "")) ? Number(value) : null;
const state = value => STATES.has(value) ? value : "UNKNOWN";
const short = value => typeof value === "string" && /^[a-zA-Z0-9_.:-]{1,100}$/.test(value) ? value : null;
const timestamp = value => typeof value === "string" && Number.isFinite(Date.parse(value))
  ? new Date(value).toISOString() : null;

async function healthSnapshot(port, now, send) {
  const controller = new AbortController();
  let timer;
  const work = (async () => {
    const response = await send(`http://127.0.0.1:${port}/api/hub/health`,
      { method: "GET", redirect: "error", signal: controller.signal });
    if (response.status !== 200 || !response.headers.get("content-type")?.startsWith("application/json"))
      throw new Error("UNAVAILABLE");
    const reader = response.body?.getReader();
    if (!reader) throw new Error("UNAVAILABLE");
    const chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 65536) throw new Error("OVERSIZED");
        chunks.push(Buffer.from(value));
      }
    } finally { void reader.cancel().catch(() => {}); }
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const capturedAt = timestamp(body.timestamp);
    const age = now - Date.parse(capturedAt);
    if (!capturedAt || age < -5000 || age > 30000 ||
      body.runtime?.platform !== "darwin" || body.runtime?.arch !== "arm64" ||
      body.runtime?.scope !== "api-host" || !["ok", "degraded"].includes(body.status))
      throw new Error("UNVERIFIED");
    return {
      observation: "OBSERVED", reportedStatus: body.status, capturedAt,
      services: Object.fromEntries(["postgres", "ollama", "nucleus_encoder", "nucleus_decoder"].map(key =>
        [key, ["ok", "degraded", "error"].includes(body.services?.[key]?.status)
          ? body.services[key].status : "UNKNOWN"])),
      scope: "fresh-loopback-health-not-authenticated-hardware-or-workflow-acceptance",
    };
  })();
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error("TIMEOUT")); }, 5000);
  });
  try { return await Promise.race([work, deadline]); }
  catch { return { observation: "UNKNOWN", reason: "Hub health unavailable, unauthorized, stale, or unexpected; verify the selected local port." }; }
  finally { clearTimeout(timer); controller.abort(); }
}

export async function collectOperations({
  role, hubPort = 8080, platform = process.platform, arch = process.arch,
  uid = process.getuid?.(), home = os.homedir(), now = Date.now(),
  run = (tool, args) => execFileSync(tool, args, {
    encoding: "utf8", timeout: 5000, maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"],
  }),
  read = file => fs.readFileSync(file, "utf8"), send = fetch,
  resources = () => ({ uptimeSeconds: Math.floor(os.uptime()),
    totalMemoryMiB: Math.round(os.totalmem() / 1048576),
    freeMemoryMiB: Math.round(os.freemem() / 1048576), loadAverage: os.loadavg() }),
} = {}) {
  if (!["hub", "pi1"].includes(role) || !Number.isInteger(hubPort) || hubPort < 1 || hubPort > 65535)
    throw new Error("Choose --role hub|pi1 and a valid --hub-port.");
  const report = {
    schema: "gp.hub-pi1.operations-observation.v1", capturedAt: new Date(now).toISOString(), role,
    status: "OBSERVATION_ONLY", authority: "NONE", signature: "NOT_PROVIDED",
    hardwareAcceptance: "NOT_VERIFIED", actionReceiptVerification: "NOT_PERFORMED",
    limitations: ["No services, networking, enrollment, or security settings were changed.",
      "Local observations and cached acknowledgements are not signed Hub acceptance.",
      "No packet capture, LAN scan, model inference, or corrective action was performed."],
  };
  const command = (tool, args) => {
    try { return String(run(tool, args)).trim(); } catch { return null; }
  };
  const observation = (tool, args, parse) => {
    const value = command(tool, args);
    if (value === null) return { observation: "UNKNOWN", reason: "Command unavailable or failed; inspect locally." };
    try { return { observation: "OBSERVED", ...parse(value) }; }
    catch { return { observation: "UNKNOWN", reason: "Unexpected local command output." }; }
  };
  if (role === "hub" && (platform !== "darwin" || arch !== "arm64" || !Number.isInteger(uid) || uid <= 0))
    return { ...report, status: "UNSUPPORTED_HOST", reason: "Run as the signed-in user on the Apple Silicon Mac Hub, without sudo." };
  if (role === "pi1") {
    let model = "";
    if (platform === "linux" && arch === "arm64") {
      try { model = read("/proc/device-tree/model"); } catch { /* Unknown hardware is not a Pi. */ }
    }
    if (!/^Raspberry Pi\b/.test(model))
      return { ...report, status: "UNSUPPORTED_HOST", reason: "This Pi1 collector requires a native ARM64 Raspberry Pi OS/Linux host; it is not a native GP_RTOS appliance collector." };
  }
  report.resources = resources();
  report.disk = observation("df", ["-Pk", "/"], value => {
    const columns = value.split("\n").at(-1).trim().split(/\s+/);
    if (columns.length < 6 || !/^\d+%$/.test(columns[4])) throw new Error();
    const availableKiB = number(columns[3]);
    if (availableKiB === null) throw new Error();
    return { availableMiB: Math.round(availableKiB / 1024), usedPercent: Number(columns[4].slice(0, -1)) };
  });
  if (role === "hub") {
    report.startup = { requiredPolicy: "after-unlock-and-sign-in", desktopInterface: "manual" };
    const listing = command("/bin/launchctl", ["print", `gui/${uid}/com.guardianposse.hub`]);
    report.supervisor = listing === null ? { observation: "UNKNOWN" } : {
      observation: "OBSERVED",
      state: state(listing.match(/^\s*state = (\S+)\s*$/m)?.[1]),
      pid: number(listing.match(/^\s*pid = (\d+)\s*$/m)?.[1]),
      lastExitCode: number(listing.match(/^\s*last exit code = (\d+)\s*$/m)?.[1]),
    };
    const plist = path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist");
    report.startup.runAtLoad = command("/usr/bin/plutil", ["-extract", "RunAtLoad", "raw", "-o", "-", plist]);
    report.startup.keepAlive = command("/usr/bin/plutil", ["-extract", "KeepAlive", "raw", "-o", "-", plist]);
    for (const key of ["runAtLoad", "keepAlive"])
      report.startup[key] = ["true", "false"].includes(report.startup[key]) ? report.startup[key] === "true" : "UNKNOWN";
    report.startup.loginDisabled = "UNKNOWN";
    const disabled = command("/bin/launchctl", ["print-disabled", `gui/${uid}`]);
    const map = disabled?.match(/^disabled services\s*=\s*\{([\s\S]*?)\}\s*$/);
    if (map) {
      const rows = map[1].split("\n").map(row => row.trim()).filter(Boolean);
      const parsed = rows.map(row => row.match(/^"([^"]+)"\s*=>\s*(true|false|enabled|disabled)\s*,?$/));
      if (parsed.every(Boolean) && new Set(parsed.map(row => row[1])).size === parsed.length) {
        const hub = parsed.find(row => row[1] === "com.guardianposse.hub");
        report.startup.loginDisabled = hub ? ["true", "disabled"].includes(hub[2]) : false;
      }
    }
    report.network = observation("/sbin/route", ["-n", "get", "default"], value => {
      const device = short(value.match(/^\s*interface:\s*(\S+)\s*$/m)?.[1]);
      if (!device) throw new Error();
      const ipv4 = command("/usr/sbin/ipconfig", ["getifaddr", device]);
      return { defaultInterface: device, ipv4: /^\d{1,3}(?:\.\d{1,3}){3}$/.test(ipv4 ?? "") ? ipv4 : null,
        scope: "default-route-address-not-proof-of-ethernet-peer-link-or-DHCP-reservation" };
    });
    report.wiredInterfaces = observation("/usr/sbin/networksetup", ["-listallhardwareports"], value => {
      const devices = value.split(/\n\s*\n/).filter(block =>
        /^Hardware Port:.*(?:Ethernet|LAN|GbE)/mi.test(block))
        .map(block => block.match(/^Device:\s*(en\d{1,3})\s*$/m)?.[1]).filter(Boolean);
      if (!devices.length || devices.length > 8) throw new Error();
      return { interfaces: [...new Set(devices)].map(device => {
        const info = command("/sbin/ifconfig", [device]);
        const link = info?.match(/^\s*status:\s*(active|inactive)\s*$/m)?.[1];
        return { device, link: link ?? "UNKNOWN",
          ipv4: info?.match(/^\s*inet\s+(\d{1,3}(?:\.\d{1,3}){3})\b/m)?.[1] ?? null };
      }), scope: "local-interface-observation-not-peer-reachability-or-reservation" };
    });
    report.hub = await healthSnapshot(hubPort, now, send);
  } else {
    report.supervisor = observation("systemctl", ["show", "pi-fleet-agent.service",
      "--property=LoadState,ActiveState,SubState,UnitFileState,Restart,RestartUSec,NRestarts,ExecMainStatus,MainPID"], value => {
      const properties = Object.fromEntries(value.split("\n").filter(line => line.includes("="))
        .map(line => { const at = line.indexOf("="); return [line.slice(0, at), line.slice(at + 1)]; }));
      if (!properties.LoadState) throw new Error();
      return { loadState: state(properties.LoadState), activeState: state(properties.ActiveState),
        subState: state(properties.SubState), bootEnabled: state(properties.UnitFileState),
        restartPolicy: state(properties.Restart), restartCount: number(properties.NRestarts),
        restartDelay: /^\d+(?:\.\d+)?(?:us|ms|s|min|h)$/.test(properties.RestartUSec ?? "")
          ? properties.RestartUSec : "UNKNOWN",
        mainPid: number(properties.MainPID), lastExitCode: number(properties.ExecMainStatus) };
    });
    report.network = observation("ip", ["-j", "route", "show", "default"], value => {
      const routes = JSON.parse(value);
      if (!Array.isArray(routes)) throw new Error();
      const device = short(routes.filter(r => r.dst === "default" && short(r.dev))
        .sort((a, b) => (a.metric ?? 0) - (b.metric ?? 0))[0]?.dev);
      if (!device) throw new Error();
      let ipv4 = null;
      try {
        const addresses = JSON.parse(command("ip", ["-j", "address", "show", "dev", device]));
        const local = addresses.flatMap(entry => entry.addr_info ?? [])
          .find(entry => entry.family === "inet" && entry.scope === "global")?.local;
        if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(local ?? "")) ipv4 = local;
      } catch { /* Preserve a route observation while leaving an unavailable address unknown. */ }
      return { defaultInterface: device, ipv4, scope: "route-observation-not-peer-reachability" };
    });
    report.identity = observation("/usr/local/sbin/pi-fleet-agent", ["identity-status"], value => {
      const identity = JSON.parse(value);
      if (typeof identity.localEnrollmentConfigured !== "boolean") throw new Error();
      const verifiedAt = timestamp(identity.lastAcceptedHeartbeat?.verifiedAt);
      const ageMs = verifiedAt ? now - Date.parse(verifiedAt) : null;
      return { localEnrollmentConfigured: identity.localEnrollmentConfigured,
        reportedRole: short(identity.role),
        publicKeyFingerprintSha256: /^[a-f0-9]{64}$/i.test(identity.publicKeyFingerprintSha256 ?? "")
          ? identity.publicKeyFingerprintSha256.toLowerCase() : null,
        cachedHeartbeat: { verifiedAt, ageSeconds: ageMs !== null ? Math.floor(ageMs / 1000) : null,
          locallyReportedFresh: identity.freshSignedHeartbeatAccepted === true && ageMs !== null &&
            ageMs >= 0 && ageMs <= 150000 },
        hubAuthoritativeAcceptance: "NOT_VERIFIED", pi1Assignment: "NOT_VERIFIED" };
    });
  }
  return report;
}

export function parseArguments(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i], value = argv[i + 1];
    if (!["--role", "--hub-port", "--output", "--watch-seconds"].includes(key) ||
      !value || Object.hasOwn(args, key)) throw new Error("Invalid or duplicate argument.");
    args[key] = value;
  }
  const hubPort = args["--hub-port"] === undefined ? 8080 :
    /^\d{1,5}$/.test(args["--hub-port"]) ? Number(args["--hub-port"]) : NaN;
  const watch = args["--watch-seconds"] === undefined ? null :
    /^\d{1,3}$/.test(args["--watch-seconds"]) ? Number(args["--watch-seconds"]) : NaN;
  if (!["hub", "pi1"].includes(args["--role"]) || !Number.isInteger(hubPort) ||
    hubPort < 1 || hubPort > 65535 || (watch !== null && (!Number.isInteger(watch) || watch < 5 || watch > 300)) ||
    (watch !== null && args["--output"]) || (args["--role"] === "pi1" && args["--hub-port"]))
    throw new Error("Use --role hub|pi1; optional --hub-port 1..65535 (Hub only); --output NEW_FILE or --watch-seconds 5..300.");
  return { role: args["--role"], hubPort, output: args["--output"], watch };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length === 3 && process.argv[2] === "--help") {
    console.log("Local read-only status: --role hub|pi1 [--hub-port PORT] [--output NEW_FILE | --watch-seconds 5..300]. No installation or restart. Exit 20 means observation only, not acceptance.");
  } else {
    try {
      const options = parseArguments(process.argv.slice(2));
      do {
        const report = await collectOperations(options);
        const text = `${JSON.stringify(report, null, 2)}\n`;
        if (options.output) fs.writeFileSync(options.output, text, { flag: "wx", mode: 0o600 });
        process.stdout.write(text);
        if (report.status === "UNSUPPORTED_HOST") { process.exitCode = 1; break; }
        process.exitCode = 20;
        if (options.watch === null) break;
        await new Promise(resolve => setTimeout(resolve, options.watch * 1000));
      } while (true);
    } catch {
      console.error("Status collection failed. Check --help, local permissions, and a new output filename. No service or network changes were performed.");
      process.exitCode = 1;
    }
  }
}
