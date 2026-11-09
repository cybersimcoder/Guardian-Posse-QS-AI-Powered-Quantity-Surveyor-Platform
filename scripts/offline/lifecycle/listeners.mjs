import path from "node:path";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { settings } from "../workflow/config.mjs";
import { regular } from "./control.mjs";

export function parseListeningPorts(text, platform) {
  const ports = new Set();
  for (const line of text.trim().split("\n")) {
    const cells = line.trim().split(/\s+/);
    if (platform === "linux") {
      if (cells[0] === "sl" || !line.trim()) continue;
      if (cells.length < 4 || !/^\d+:$/.test(cells[0])) throw Error("SOCKET_TABLE_UNRECOGNIZED");
      if (cells[3] === "0A") {
        const port = cells[1].match(/:([a-fA-F0-9]{4})$/);
        if (!port) throw Error("SOCKET_TABLE_UNRECOGNIZED");
        ports.add(parseInt(port[1], 16));
      }
    } else if (/^tcp/.test(cells[0]) && cells.at(-1) === "LISTEN") {
      const port = cells[3]?.match(/\.(\d+)$/);
      if (!port) throw Error("SOCKET_TABLE_UNRECOGNIZED");
      ports.add(Number(port[1]));
    }
  }
  return ports;
}

function allListeningPorts() {
  try {
    if (process.platform === "linux") {
      let text = fs.readFileSync("/proc/net/tcp", "utf8");
      try { text += "\n" + fs.readFileSync("/proc/net/tcp6", "utf8"); }
      catch (error) { if (error.code !== "ENOENT") throw error; }
      return parseListeningPorts(text, "linux");
    }
    return parseListeningPorts(execFileSync("/usr/sbin/netstat", ["-an", "-p", "tcp"], {
      encoding: "utf8", timeout: 7000, maxBuffer: 4 * 1024 * 1024,
    }), "darwin");
  } catch { throw Error("GLOBAL_SOCKET_INSPECTION_UNAVAILABLE"); }
}

/** lsof -Fpn can also emit mandatory f (file descriptor) records on macOS.
 * A descriptor is framing, not ownership evidence: only a valid endpoint
 * associated with the current process may attribute a selected listener. */
export function parseListenerOwnership(output, globallyListening, selectedPorts) {
  const invalid = () => { throw Error("LISTENER_OWNERSHIP_PROBE_UNRECOGNIZED"); };
  const text = output.trim();
  if (!text) invalid(); // Successful empty output is not a validated record set.
  const pids = new Set(), attributedPorts = new Set(), selected = new Set(selectedPorts);
  let pid = null, processEndpoints = 0, descriptor = false, descriptorEndpoints = 0;
  const finishRecord = () => {
    if (pid !== null && (!processEndpoints || (descriptor && !descriptorEndpoints))) invalid();
  };
  for (const line of text.split("\n")) {
    if (/^p[1-9]\d*$/.test(line)) {
      finishRecord();
      pid = Number(line.slice(1));
      if (!Number.isSafeInteger(pid)) invalid();
      processEndpoints = 0; descriptor = false; descriptorEndpoints = 0;
    } else if (/^f\d+(?:[rwu])?$/.test(line)) {
      if (pid === null || (descriptor && !descriptorEndpoints) ||
          !Number.isSafeInteger(Number(line.slice(1).replace(/[rwu]$/, "")))) invalid();
      descriptor = true; descriptorEndpoints = 0;
    } else if (/^n.+:\d+$/.test(line)) {
      const port = Number(line.slice(line.lastIndexOf(":") + 1));
      if (pid === null || !Number.isSafeInteger(port) || port < 1 || port > 65535 ||
          !selected.has(port)) invalid();
      pids.add(pid); attributedPorts.add(port); processEndpoints++; descriptorEndpoints++;
    } else invalid();
  }
  finishRecord();
  // A privileged/global socket view may see a listener omitted by per-user
  // lsof. Preserve the unknown-owner sentinel rather than treating it as free.
  if (globallyListening.some(port => !attributedPorts.has(port))) pids.add(0);
  return [...pids];
}

/** Passive local OS inspection only; no connects, bind probes or port-based signals. */
export function selectedListeners(root) {
  const file = path.join(root, ".env.offline");
  regular(file);
  const config = settings(file);
  if (!config.PORT) throw Error("SAVED_API_PORT_REQUIRED_FOR_STOP_VERIFICATION");
  const ports = [Number(config.PORT), +(config.NUCLEUS_ENCODER_PORT || 7340),
    +(config.NUCLEUS_DECODER_PORT || 7341), +(config.GUARDIAN_PORT || 5173)];
  if (config.CORE_ONLY !== "1") ports.push(5174, 5176, 5177, 5178, 5179, 5180, 5181, 5182, 5183, 5184);
  if (new Set(ports).size !== ports.length) throw Error("AMBIGUOUS_SELECTED_LISTENER_PORTS");
  // A per-user lsof view can omit other users. Never interpret that as a free port.
  const globallyListening = [...allListeningPorts()].filter(port => ports.includes(port));
  let output;
  try {
    output = execFileSync(process.platform === "darwin" ? "/usr/sbin/lsof" : "lsof",
      ["-nP", `-iTCP:${ports.join(",")}`, "-sTCP:LISTEN", "-Fpn"], {
        encoding: "utf8", timeout: 7000, maxBuffer: 1024 * 1024, stdio: ["ignore", "pipe", "pipe"],
      });
  } catch (error) {
    if (error.status === 1 && !String(error.stdout || "").trim() && !String(error.stderr || "").trim())
      return globallyListening.length ? [0] : [];
    throw Error("LISTENER_OWNERSHIP_PROBE_UNAVAILABLE");
  }
  return parseListenerOwnership(output, globallyListening, ports);
}
