#!/usr/bin/env node
// Read-only transport checks. No login, enrollment, scanning or device commands.
import { pathToFileURL } from "node:url";
import packaging from "../jacob/packaging-inputs.cjs";
import path from "node:path";

export const hubApps = [
  ["guardian-qs", 5173, "/"],
  ["forward-plan-engine", 5174, "/forward-plan-engine/"],
  ["guardianposse-grid", 5176, "/guardianposse-grid/"],
  ["guardian-crm", 5177, "/guardian-crm/"],
  ["verified-legal-ai", 5178, "/verified-legal-ai/"],
  ["ai-governance-evidence", 5179, "/ai-governance-evidence/"],
  ["kojie-tools", 5180, "/kojie-tools/"],
  ["kojie-talent-scout", 5181, "/talent-scout/"],
  ["sovereign-wl-composer", 5182, "/sovereign-wl-composer/"],
  ["lsoa-desktop-agent", 5183, "/lsoa-desktop-agent/"],
  ["autospec", 5184, "/autospec/"],
];

function port(value) {
  if (!/^[1-9][0-9]{0,4}$/.test(String(value)) || Number(value) > 65535) {
    throw Error("Invalid local port");
  }
  return Number(value);
}

export async function checkFullHubLinks({ apiPort = 8080, guardianPort = 5173, request = fetch,
  unified = !!packaging.delivery(path.resolve(import.meta.dirname, "../..")) } = {}) {
  apiPort = port(apiPort);
  guardianPort = port(guardianPort);
  const targets = [
    ["api", apiPort, "/api/healthz", "json"],
    ...hubApps.map(([id, p, route]) => [id, unified || id === "guardian-qs" ? guardianPort : p,
      unified ? (id === "guardian-qs" ? "/jacob" : `/${id}/`) : route, "html"]),
  ];
  const links = await Promise.all(targets.map(async ([id, p, path, kind]) => {
    try {
      const response = await request(`http://127.0.0.1:${p}${path}`, {
        method: "GET", redirect: "manual", signal: AbortSignal.timeout(5000),
        headers: { accept: kind === "html" ? "text/html" : "application/json" },
      });
      // Do not retain bodies, identifiers, tokens, host paths or log messages.
      const type = response.headers.get("content-type") || "";
      const expected = kind === "html" ? type.includes("text/html") : type.includes("application/json");
      const state = response.status === 401 || response.status === 403 ? "AUTH_REQUIRED"
        : response.status >= 300 && response.status < 400 ? "REDIRECT_NOT_VERIFIED"
        : response.ok && expected ? "HTTP_AVAILABLE" : "HTTP_FAILED";
      await response.body?.cancel();
      return { id, port: p, path, httpStatus: response.status, state };
    } catch {
      return { id, port: p, path, httpStatus: null, state: "UNREACHABLE" };
    }
  }));
  return {
    schema: "gp.full-hub.links.v1",
    checkedAt: new Date().toISOString(),
    transportStatus: links.every(link => link.state === "HTTP_AVAILABLE") ? "PASS" : "FAIL",
    installationStatus: "NOT_READY",
    workflowAcceptance: "NOT_VERIFIED",
    piAcceptance: "NOT_VERIFIED",
    releaseSignatureAcceptance: "NOT_VERIFIED",
    links,
    limitations: [
      "HTTP availability is not local login, ownership, workflow or database acceptance.",
      "Pi enrollment, signed heartbeat, restart/reboot, Nucleus and SpiderClaw require target evidence.",
      "A checksum is not an independently anchored release signature.",
    ],
  };
}

export async function main(args) {
  const options = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--api-port") options.apiPort = port(args[++i]);
    else if (args[i] === "--guardian-port") options.guardianPort = port(args[++i]);
    else if (args[i] === "--help") {
      console.log("node scripts/offline/check-full-hub-links.mjs [--api-port 8080] [--guardian-port 5173]");
      return;
    } else throw Error("Unknown argument");
  }
  const report = await checkFullHubLinks(options);
  console.log(JSON.stringify(report, null, 2));
  if (report.transportStatus !== "PASS") process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(() => {
    console.error("Full Hub link check failed; use --help for supported options.");
    process.exitCode = 2;
  });
}
