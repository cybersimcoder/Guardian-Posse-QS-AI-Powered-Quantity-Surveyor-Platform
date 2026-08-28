#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const installer = readFileSync(join(root, "scripts/offline/install-sovereign-package.ps1"), "utf8");
const match = installer.match(/\$componentProbeScript=@'\r?\n([\s\S]*?)\r?\n'@/);
assert(match, "Windows installer component probe implementation was not found");
const probeScript = match[1];
const selected = ["calculator-runtime", "verigate", "nucleus-codebooks", "ai-governance-govrnd", "evidence-tracking"];
const manifest = {
  components: [
    { id: "calculator-runtime", readinessProbes: [{ type: "http", path: "/health", expectedStatus: 200 }] },
    { id: "verigate", readinessProbes: [{ type: "http", path: "/api/verigate/relay-status", expectedStatus: 200 }] },
    { id: "nucleus-codebooks", readinessProbes: [
      { type: "http", url: "http://localhost:7340/health", expectedStatus: 200 },
      { type: "http", url: "http://localhost:7341/health", expectedStatus: 200 },
    ] },
    { id: "ai-governance-govrnd", readinessProbes: [{ type: "http", path: "/api/ai-governer/governance-feed", expectedStatus: 200 }] },
    { id: "evidence-tracking", readinessProbes: [{ type: "http", path: "/api/log-agg/install-readiness", expectedStatus: 200 }] },
  ],
};

function listen(port, statusForPath = () => 200) {
  const server = http.createServer((request, response) => {
    response.writeHead(statusForPath(request.url));
    response.end();
  });
  return new Promise((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolveListen(server));
  });
}

async function listenIfAvailable(port) {
  try {
    return await listen(port);
  } catch (error) {
    if (error?.code === "EADDRINUSE") return null;
    throw error;
  }
}

async function runProbeFixture(directory, activation, suffix) {
  const manifestFile = join(directory, `manifest-${suffix}.json`);
  const activationFile = join(directory, `activation-${suffix}.json`);
  const outputFile = join(directory, `probes-${suffix}.json`);
  writeFileSync(manifestFile, JSON.stringify(manifest));
  writeFileSync(activationFile, JSON.stringify(activation));
  const result = await new Promise(resolveResult => {
    const child = spawn(process.execPath, ["-e", probeScript, manifestFile, activationFile, selected.join(","), outputFile], {
      cwd: root,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.on("close", status => resolveResult({ status, stderr }));
  });
  assert.equal(result.status, 0, result.stderr || "component probe process failed");
  const readinessProbes = JSON.parse(readFileSync(outputFile, "utf8"));
  return {
    includedComponentIds: selected,
    activation,
    readinessProbes,
    state: selected.every(componentId =>
      readinessProbes.some(probe => probe.componentId === componentId && probe.ready === true && probe.live === true),
    ) ? "READY" : "NOT_READY",
  };
}

const directory = mkdtempSync(join(tmpdir(), "sovereign-windows-probes-"));
const servers = [];
try {
  const activeApi = await listen(0);
  const activeEncoder = await listen(17400);
  const activeDecoder = await listen(17401);
  servers.push(activeApi, activeEncoder, activeDecoder);
  const activePort = activeApi.address().port;
  const activation = { state: "ready", activePort, ports: {} };

  const healthy = await runProbeFixture(directory, activation, "healthy");
  assert.equal(healthy.state, "READY", "healthy supervisor-activated API and default Nucleus ports must establish READY");
  assert(healthy.readinessProbes.every(probe => probe.ready && probe.live));

  await Promise.all(servers.splice(0).map(server => new Promise(resolveClose => server.close(resolveClose))));
  const bootstrap = await listenIfAvailable(8080);
  const declaredEncoder = await listen(7340);
  const declaredDecoder = await listen(7341);
  servers.push(...[bootstrap, declaredEncoder, declaredDecoder].filter(Boolean));
  const preCutoverOnly = await runProbeFixture(directory, { state: "ready", activePort, ports: {} }, "pre-cutover");
  assert.equal(preCutoverOnly.state, "NOT_READY", "bootstrap and declared pre-cutover ports must not establish READY");
  assert(preCutoverOnly.readinessProbes.every(probe => probe.ready === false));

  await Promise.all(servers.splice(0).map(server => new Promise(resolveClose => server.close(resolveClose))));
  const failedApi = await listen(activePort, path => path === "/api/log-agg/install-readiness" ? 503 : 200);
  const healthyEncoder = await listen(17400);
  const healthyDecoder = await listen(17401);
  servers.push(failedApi, healthyEncoder, healthyDecoder);
  const selectedFailure = await runProbeFixture(directory, activation, "selected-failure");
  assert.equal(selectedFailure.state, "NOT_READY", "one selected component failure must keep the receipt NOT_READY");
  assert.equal(selectedFailure.readinessProbes.find(probe => probe.componentId === "evidence-tracking").ready, false);

  console.log("PASS Windows supervisor-activated behavioral readiness probes");
} finally {
  await Promise.all(servers.map(server => new Promise(resolveClose => server.close(resolveClose))));
  rmSync(directory, { recursive: true, force: true });
}