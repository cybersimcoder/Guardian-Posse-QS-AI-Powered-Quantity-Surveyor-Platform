import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { checkHub, normalizeApiUrl, resolveApi, inspectAgentConfig, probeJson } from "./hub-agent-check.mjs";

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-agent-check-"));
  fs.writeFileSync(path.join(root, ".env.offline"), "PORT=18080\nPRIVATE_KEY=never-print-this\n");
  const config = path.join(root, "config.env");
  fs.writeFileSync(config, "GP_HUB_URL=http://127.0.0.1:18080/api\nGP_HUB_ENABLED=true\nPRIVATE_TOKEN=never-print-this\n");
  return { root, config, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}
test("explicit transport validation rejects UI ports, duplicated API, credentials and remote plaintext", () => {
  assert.equal(normalizeApiUrl("http://[::1]:18080/"), "http://[::1]:18080/api");
  for (const value of ["http://localhost:5176", "http://localhost:5173/api", "http://192.168.1.2:18080/api", "https://u:p@hub.example/api", "https://hub.example/api?key=private", "https://hub.example/api/api"]) {
    assert.throws(() => normalizeApiUrl(value));
  }
});
test("unconfigured ports stay unknown; a configuration mismatch never changes the agent file", () => {
  const f = fixture();
  try {
    assert.equal(resolveApi(f.root), "http://127.0.0.1:18080/api");
    assert.equal(inspectAgentConfig(f.config, "https://hub.example/api").ok, false);
    const before = fs.readFileSync(f.config, "utf8");
    inspectAgentConfig(f.config, "https://hub.example/api");
    assert.equal(fs.readFileSync(f.config, "utf8"), before);
    fs.writeFileSync(path.join(f.root, ".env.offline"), "PORT=${OTHER_PORT}\n");
    assert.equal(resolveApi(f.root), null);
  } finally { f.cleanup(); }
});
test("successful probes never establish full readiness, issue credentials or send session writes", async () => {
  const f = fixture(), requests = [];
  try {
    const fetcher = async (url, options) => {
      requests.push({ url, options });
      if (url.endsWith("/health")) return Response.json({ status: "ok" });
      if (url.endsWith("/setup-status")) return Response.json({ setupComplete: true });
      return Response.json({ service: "guardian-posse-lsoa", sessionStorageAvailable: true });
    };
    const report = await checkHub({ root: f.root, agentConfig: f.config }, fetcher);
    assert.equal(report.operationalChecksPassed, true);
    assert.equal(report.ready, false);
    assert.equal(report.governanceAcceptance, "NOT_VERIFIED");
    assert.equal(requests.length, 3);
    assert.ok(requests.every(r => r.options.method === "GET" && r.options.redirect === "error"));
    assert.ok(!JSON.stringify(report).includes("never-print-this"));
    assert.deepEqual(report.mutations, []);
  } finally { f.cleanup(); }
});
test("a legacy missing endpoint, server failure and fallback HTML fail explicitly", async () => {
  const api = "http://127.0.0.1:18080/api";
  assert.equal((await probeJson(api, "/lsoa/connection-check", () => true, async () => new Response("", { status: 404 }))).code, "ROUTE_UNAVAILABLE_IN_INSTALLED_HUB");
  assert.equal((await probeJson(api, "/lsoa/connection-check", () => true, async () => new Response("", { status: 500 }))).code, "HUB_SERVER_ERROR_NOT_A_PORT_GUESS");
  assert.equal((await probeJson(api, "/health", () => true, async () => new Response("<html>UI</html>"))).ok, false);
});

test("native log classification uses the launcher's real default and never emits log contents", async () => {
  const f = fixture();
  try {
    const directory = path.join(f.root, ".nucleus", "logs");
    fs.mkdirSync(directory, { recursive: true });
    const file = path.join(directory, "api-server.log");
    const fetcher = async () => new Response("", { status: 404 });
    fs.writeFileSync(file, "[API Error] @clerk/express: Missing publishableKey. never-print-this\n");
    const auth = await checkHub({ root: f.root, agentConfig: f.config }, fetcher);
    assert.equal(auth.recentServerDiagnostic.classification, "BROWSER_AUTH_CONFIGURATION_TEXT_PATTERN");
    assert.equal(auth.recentServerDiagnostic.historical, true);
    assert.equal(auth.configuredIdentityMode, "not_declared");
    assert.ok(!JSON.stringify(auth).includes("never-print-this"));
    fs.writeFileSync(file, "[API Error] @clerk/express: Missing publishableKey.\n[LSOA] session error: column \"os\" does not exist\n");
    const storage = await checkHub({ root: f.root, agentConfig: f.config }, fetcher);
    assert.equal(storage.recentServerDiagnostic.classification, "LEGACY_SESSION_COLUMN_MISSING");
    assert.equal(storage.recentServerDiagnostic.column, "os");
  } finally { f.cleanup(); }
});

test("explicit log directory is honored without evaluating shell configuration", async () => {
  const f = fixture();
  try {
    const directory = path.join(f.root, "selected-logs");
    fs.mkdirSync(directory);
    fs.writeFileSync(path.join(directory, "api-server.log"), "[API Error] unidentified never-print-this\n");
    fs.appendFileSync(path.join(f.root, ".env.offline"), `GP_LOG_DIR="${directory}"\nGP_AUTH_MODE=local\n`);
    const fetcher = async () => new Response("", { status: 404 });
    const result = await checkHub({ root: f.root, agentConfig: f.config }, fetcher);
    assert.equal(result.configuredIdentityMode, "local");
    assert.equal(result.recentServerDiagnostic.classification, "UNCLASSIFIED_SERVER_ERROR");
    assert.ok(!JSON.stringify(result).includes("never-print-this"));
    fs.writeFileSync(path.join(f.root, ".env.offline"), "PORT=18080\nGP_LOG_DIR=$(forbidden-command)\n");
    const invalid = await checkHub({ root: f.root, agentConfig: f.config }, fetcher);
    assert.equal(invalid.recentServerDiagnostic.observed, false);
    assert.match(invalid.recentServerDiagnostic.note, /no shell expression was evaluated/);
  } finally { f.cleanup(); }
});

test("downloadable checker is byte-identical to its maintained source", () => {
  assert.deepEqual(fs.readFileSync(new URL("./hub-agent-check.mjs", import.meta.url)),
    fs.readFileSync(new URL("../../artifacts/guardianposse-grid/public/field-toolkit/hub-agent-check.mjs", import.meta.url)));
});

test("CLI invoked through a symlinked temporary directory prints its report", () => {
  const f = fixture();
  try {
    fs.writeFileSync(path.join(f.root, ".env.offline"), "PORT=not-configured\n");
    const actual = path.join(f.root, "actual");
    const alias = path.join(f.root, "alias");
    fs.mkdirSync(actual);
    fs.copyFileSync(new URL("./hub-agent-check.mjs", import.meta.url), path.join(actual, "check.mjs"));
    fs.symlinkSync(actual, alias, "dir");
    for (const flags of [[], ["--preserve-symlinks-main"]]) {
      const result = spawnSync(process.execPath, [...flags, path.join(alias, "check.mjs"),
        "--root", f.root, "--agent-config", f.config, "--json"], { encoding: "utf8", timeout: 10000 });
      assert.equal(result.status, 2, "Unconfigured API must report exit 2, not silently exit 0");
      assert.equal(JSON.parse(result.stdout).code, "API_NOT_CONFIGURED");
      assert.equal(result.stderr, "");
    }
  } finally { f.cleanup(); }
});
