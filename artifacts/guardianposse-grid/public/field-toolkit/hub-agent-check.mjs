#!/usr/bin/env node
// Read-only operator/agent preflight. Never installs, registers, enrolls or changes configuration.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function normalizeApiUrl(value) {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash) throw Error("API URL must not contain credentials, query parameters or fragments.");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) throw Error("Use HTTPS remotely or HTTP on loopback only.");
  if (local && ["5173", "5176"].includes(url.port)) throw Error("Selected port serves a UI, not the Hub API.");
  const prefix = url.pathname.replace(/\/+$/, "");
  if (!prefix) url.pathname = "/api";
  else if (!prefix.endsWith("/api") || /\/api\/api(?:\/|$)/.test(prefix)) throw Error("Use the API base ending in /api, not a workspace page.");
  else url.pathname = prefix;
  return url.toString().replace(/\/+$/, "");
}

function literal(file, key) {
  if (!fs.existsSync(file)) return null;
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size > 262144) throw Error("Configuration is not a bounded regular file.");
  const match = fs.readFileSync(file, "utf8").split(/\r?\n/)
    .map(line => line.match(new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=\\s*(.*?)\\s*$`)))
    .find(Boolean);
  if (!match) return null;
  const raw = match[1];
  return /^(['"]).*\1$/.test(raw) ? raw.slice(1, -1) : raw;
}

export function resolveApi(root, explicit) {
  if (explicit) return normalizeApiUrl(explicit);
  const port = literal(path.join(root, ".env.offline"), "PORT");
  if (!port || !/^[1-9]\d{0,4}$/.test(port) || +port > 65535) return null;
  return normalizeApiUrl(`http://127.0.0.1:${port}/api`);
}

export function inspectAgentConfig(file, selectedApi) {
  const value = literal(file, "GP_HUB_URL") || literal(file, "GUARDIAN_HUB_URL");
  const enabled = literal(file, "GP_HUB_ENABLED") === "true";
  if (!value) return { ok: false, enabled, code: "AGENT_HUB_UNCONFIGURED", note: "Confirm the running Desktop Agent's config file; set its Hub URL explicitly in the GUI." };
  try {
    const configuredApi = normalizeApiUrl(value);
    return {
      ok: enabled && configuredApi === selectedApi, enabled, configuredApi,
      code: !enabled ? "AGENT_HUB_DISABLED" : configuredApi === selectedApi ? "CONFIGURATION_MATCHES" : "AGENT_TARGET_DIFFERS",
      note: "Configuration equality is not session, device identity or governance verification.",
    };
  } catch {
    return { ok: false, enabled, code: "AGENT_HUB_URL_INVALID", note: "Use the API base, not UI/model ports or a URL containing credentials." };
  }
}

export async function probeJson(api, suffix, predicate, fetcher = fetch) {
  try {
    const response = await fetcher(`${api}${suffix}`, {
      method: "GET", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return {
      ok: false, path: suffix, httpStatus: response.status,
      code: response.status === 404 ? "ROUTE_UNAVAILABLE_IN_INSTALLED_HUB"
        : response.status >= 500 ? "HUB_SERVER_ERROR_NOT_A_PORT_GUESS" : "REQUEST_DENIED",
    };
    if (!response.headers.get("content-type")?.includes("application/json") || !response.body) {
      return { ok: false, path: suffix, httpStatus: response.status, code: "EXPECTED_JSON_NOT_A_UI_PAGE" };
    }
    const reader = response.body.getReader(), chunks = [];
    let bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 65536) { await reader.cancel(); throw Error("Response too large"); }
      chunks.push(value);
    }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return { ok: predicate(data) === true, path: suffix, httpStatus: response.status, code: predicate(data) === true ? "CHECK_PASSED" : "EXPECTED_STATE_NOT_OBSERVED" };
  } catch {
    return { ok: false, path: suffix, code: "NETWORK_TLS_TIMEOUT_OR_INVALID_RESPONSE", note: "Check the explicit target and server; do not disable TLS verification or scan for another port." };
  }
}

function recentServerDiagnostic(root) {
  const configured = literal(path.join(root, ".env.offline"), "GP_LOG_DIR");
  // The native launcher defaults to .nucleus/logs, not root/logs. Never evaluate
  // shell expressions in an override or expand an arbitrary configuration value.
  if (configured && (!path.isAbsolute(configured) || /[$`\r\n]/.test(configured))) {
    return { observed: false, note: "Configured log directory needs explicit operator review; no shell expression was evaluated." };
  }
  const file = path.join(configured || path.join(root, ".nucleus", "logs"), "api-server.log");
  if (!fs.existsSync(file)) return { observed: false, note: "Selected native API log not found; absence is not a diagnosis." };
  const stat = fs.statSync(file);
  if (!stat.isFile()) return { observed: false };
  const size = Math.min(stat.size, 65536), buffer = Buffer.alloc(size);
  const fd = fs.openSync(file, "r");
  try { fs.readSync(fd, buffer, 0, size, stat.size - size); } finally { fs.closeSync(fd); }
  // Only a classification leaves the machine; never emit raw logs or session data.
  const errorLine = buffer.toString("utf8").split(/\r?\n/).reverse()
    .find(line => /\[API Error\]|\[LSOA\] session error/.test(line));
  const match = errorLine?.match(/column\s+"?(os|agent_ip|qualification_hash)"?[^\r\n]*does not exist/i);
  const authPattern = errorLine && /clerk/i.test(errorLine) &&
    /missing\s+(?:publishable|secret)\s*key|(?:publishable|secret)\s*key.{0,80}(?:missing|required|not found)/i.test(errorLine);
  if (authPattern) return {
    observed: true, classification: "BROWSER_AUTH_CONFIGURATION_TEXT_PATTERN",
    historical: true, note: "Latest recognized error line in the bounded log tail only. Pattern is not proof of the current request's cause; no key values or raw logs were emitted.",
  };
  return match
    ? { observed: true, classification: "LEGACY_SESSION_COLUMN_MISSING", column: match[1].toLowerCase(), historical: true, note: "Recent log tail only; this is not proof the error is still current." }
    : { observed: Boolean(errorLine), classification: errorLine ? "UNCLASSIFIED_SERVER_ERROR" : "NO_MATCHING_ERROR_LINE", historical: true, note: "Cause remains unknown. No raw logs were emitted." };
}

export async function checkHub({ root, apiUrl, agentConfig }, fetcher = fetch) {
  const api = resolveApi(root, apiUrl);
  const report = {
    schema: "gp-hub-agent-preflight/v1", mode: "READ_ONLY", api,
    ready: false, readiness: "NOT_READY", governanceAcceptance: "NOT_VERIFIED",
    operationalChecksPassed: false, mutations: [], checks: [],
    installationGuidePath: "/kojie-hub",
    missingAcceptanceEvidence: ["approved release/signature and profile", "actor/node authority", "required tool activation", "retained receipt and chain verification", "workflow and recovery/reboot acceptance"],
  };
  if (!api) {
    report.code = "API_NOT_CONFIGURED";
    report.nextAction = "Select the existing Hub root or supply --api-url explicitly. No default port was guessed.";
    return report;
  }
  report.agentConfiguration = inspectAgentConfig(agentConfig, api);
  const mode = literal(path.join(root, ".env.offline"), "GP_AUTH_MODE");
  report.configuredIdentityMode = mode === "local" ? "local" : mode ? "other" : "not_declared";
  report.identityModeScope = "Selected configuration file only; not proof of the running process environment.";
  report.recentServerDiagnostic = recentServerDiagnostic(root);
  // Keep the earlier v1 storage-only field without promoting other patterns to
  // a database diagnosis.
  report.recentStorageDiagnostic = report.recentServerDiagnostic.classification === "LEGACY_SESSION_COLUMN_MISSING"
    ? report.recentServerDiagnostic : { observed: false, note: "No classified missing-column signal; storage cause remains unverified." };
  report.checks = await Promise.all([
    probeJson(api, "/health", data => data?.status === "ok", fetcher),
    probeJson(api, "/platform/setup-status", data => data?.setupComplete === true, fetcher),
    probeJson(api, "/lsoa/connection-check", data => data?.service === "guardian-posse-lsoa" && data?.sessionStorageAvailable === true, fetcher),
  ]);
  report.operationalChecksPassed = report.checks.every(check => check.ok) && report.agentConfiguration.ok;
  report.nextAction = report.operationalChecksPassed
    ? "Transport, local-account setup, LSOA storage and selected configuration checks passed. Verify the actual Desktop session and governed workflows separately; full acceptance is NOT_READY."
    : "Preserve the working Hub. Correct explicit configuration or use the approved source/schema update path; do not rerun setup blindly, copy shared keys or move occupied ports.";
  return report;
}

export async function main(args) {
  const options = { root: process.cwd(), agentConfig: path.join(process.env.LSOA_HOME || path.join(os.homedir(), ".lsoa"), "config.env") };
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--help") {
      console.log("Read-only: node hub-agent-check.mjs [--root /absolute/checkout] [--api-url http://127.0.0.1:<configured-port>/api] [--agent-config /path/to/config.env] [--json]\nExit 0: operational checks passed, not full acceptance. Exit 2: unavailable/unconfigured checks. Exit 1: invalid invocation. No install, registration or configuration changes.");
      return 0;
    }
    if (arg === "--json") continue;
    if (!["--root", "--api-url", "--agent-config"].includes(arg) || !args[index + 1] || args[index + 1].startsWith("--")) throw Error("Invalid invocation. Use --help; no changes made.");
    const key = { "--root": "root", "--api-url": "apiUrl", "--agent-config": "agentConfig" }[arg];
    options[key] = args[++index];
  }
  options.root = path.resolve(options.root);
  options.agentConfig = path.resolve(options.agentConfig);
  const report = await checkHub(options);
  console.log(JSON.stringify(report, null, 2));
  return report.operationalChecksPassed ? 0 : 2;
}

// Node resolves ESM filenames through symlinks, but argv retains the invoked
// spelling. macOS /tmp -> /private/tmp must not suppress this CLI's main().
if (process.argv[1] && fs.existsSync(process.argv[1]) &&
    fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; })
    .catch(() => { console.error("Invalid configuration or invocation. No changes made. Use --help; do not include secrets in URLs."); process.exitCode = 1; });
}
