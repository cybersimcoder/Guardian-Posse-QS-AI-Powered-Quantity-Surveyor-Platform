#!/usr/bin/env node
// Standalone, credential-free discovery. Never execute the installed agent.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const units = {
  pi1: ["gp-api-server.service", "gp-hub-pi.service", "gp-pi1-agent.service",
    "gp-nucleus-encoder.service", "pi-fleet-agent.service", "spiderclaw.service"],
  pi2: ["gp-api-server.service", "gp-pi2-agent.service", "sovereignpi-pi2.service",
    "gp-pcap-watcher.service", "pi-fleet-agent.service", "spiderclaw.service"],
};
const properties = ["LoadState", "ActiveState", "SubState", "MainPID", "FragmentPath", "WorkingDirectory"];
const markers = [".git", "package.json", "dist/index.mjs", "dist/index.js"];
const run = (file, args) => {
  const result = spawnSync(file, args, {
    encoding: "utf8", timeout: 6000, maxBuffer: 64 * 1024,
    stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, SYSTEMD_PAGER: "cat" },
  });
  return { ok: !result.error && result.status === 0, text: result.stdout || "" };
};
const present = file => {
  try { fs.statSync(file); return "present"; }
  catch (e) { return e.code === "ENOENT" ? "not_observed" : "unavailable"; }
};
const safePath = value => value.replace(/^\/home\/[^/]+/, "$USER_HOME").replace(/[\x00-\x1f\x7f]/g, "?");

export function collectPiRuntime(role, io = { run, present }) {
  if (!Object.hasOwn(units, role)) throw new Error("Choose an explicit --role pi1 or --role pi2.");
  const services = units[role].map(unit => {
    const result = io.run("systemctl", ["--system", "--no-pager", "show", unit,
      `--property=${properties.join(",")}`]);
    if (!result.ok) return { unit, query: "unavailable" };
    const selected = {};
    for (const line of result.text.split("\n")) {
      const index = line.indexOf("=");
      const name = line.slice(0, index);
      if (properties.includes(name)) selected[name] = line.slice(index + 1);
    }
    const observed = Object.fromEntries(Object.entries(selected).map(([key, value]) =>
      [key, safePath(value)]));
    const pid = selected.MainPID;
    if (/^[1-9][0-9]{0,9}$/.test(pid || "")) {
      observed.processLinks = {};
      for (const field of ["cwd", "exe"]) {
        const link = io.run("readlink", [`/proc/${pid}/${field}`]);
        observed.processLinks[field] = link.ok ? safePath(link.text.trim()) : "unavailable";
      }
    }
    return { unit, query: "observed", ...observed };
  });
  // Fixed product paths only; no filesystem crawl, .env or key-store access.
  const paths = ["/opt/guardian-posse", "/opt/guardian-posse/api-server", "/opt/spiderclaw"];
  return {
    schema: "gp.pi-runtime-observation.v1", observedAt: new Date().toISOString(),
    roleDeclaredByOperator: role, status: "NOT_READY", signature: "NOT_PROVIDED",
    runtime: { platform: process.platform, arch: process.arch, node: process.versions.node },
    services,
    fileMarkers: paths.map(root => ({
      root, directory: io.present(root),
      markers: Object.fromEntries(markers.map(marker => [marker, io.present(`${root}/${marker}`)])),
    })),
    limitations: [
      "Operator-declared role is not signed node identity.",
      "Service metadata and process links are non-atomic point-in-time observations.",
      "File presence is not release provenance or running-entrypoint binding.",
      "Custom and user-level services may remain undiscovered.",
      "No installation, restart, enrollment, network probe, scan or credential access.",
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 4 || process.argv[2] !== "--role") throw new Error("Use --role pi1 or --role pi2.");
    if (process.platform !== "linux" || process.arch !== "arm64") throw new Error("Run on the intended Linux ARM64 Pi.");
    console.log(JSON.stringify(collectPiRuntime(process.argv[3]), null, 2));
    process.exitCode = 2; // NOT_READY is deliberate, not an installation failure.
  } catch {
    console.error("Observation unavailable: run on the intended Linux ARM64 Pi with --role pi1 or --role pi2. No changes made.");
    process.exitCode = 1;
  }
}
