import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import http from "node:http";
import fs from "node:fs";

const exec = promisify(execFile);
const fixture = fileURLToPath(new URL("./windows-attachment-collector.fixture.ps1", import.meta.url));
const collector = fileURLToPath(new URL("../scripts/collect-windows-attachment-evidence.ps1", import.meta.url));
const powershell = (process.platform === "win32" ? ["powershell.exe", "pwsh"] : ["pwsh"])
  .find(command => spawnSync(command, ["-NoProfile", "-NonInteractive", "-Command", "$PSVersionTable.PSVersion.ToString()"]).status === 0);
const skip = powershell ? false : "PowerShell unavailable; collector source fixtures NOT_RUN";
const run = args => exec(powershell, ["-NoProfile", "-NonInteractive", "-File", fixture, ...args], { timeout: 20000, maxBuffer: 1024 * 1024 });

test("collector refuses byte drift and unsafe paths without promoting operator claims", { skip }, async () => {
  const result = await run([]);
  assert.match(result.stdout, /SOURCE_FIXTURES_PASSED; WINDOWS_NATIVE_ACCEPTANCE: NOT_RUN/);
  assert.match(result.stdout, /operator PASS never becomes verified acceptance/);
});

async function server(t, respond) {
  const requests = [];
  const instance = http.createServer((req, res) => {
    requests.push({ method: req.method, path: req.url });
    respond(req, res);
  });
  await new Promise(resolve => instance.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => instance.close(resolve)));
  return { origin: `http://127.0.0.1:${instance.address().port}`, requests };
}

test("metadata reads use only version/tags and never invoke inference", { skip }, async t => {
  const { origin, requests } = await server(t, (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(req.url === "/api/version" ? { version: "synthetic-test" } : {
      models: [{ name: "qa-model:1", digest: "sha256:" + "b".repeat(64) }],
    }));
  });
  const { stdout } = await run(["-Mode", "Metadata", "-MetadataOrigin", origin]);
  const record = JSON.parse(stdout);
  assert.equal(record.digest, "b".repeat(64));
  assert.equal(record.inference, "NOT_REQUESTED");
  assert.equal(record.approval, "NOT_ESTABLISHED_BY_METADATA");
  assert.deepEqual(requests, [{ method: "GET", path: "/api/version" }, { method: "GET", path: "/api/tags" }]);
});

test("metadata redirects cannot redirect collection toward another endpoint", { skip }, async t => {
  const { origin, requests } = await server(t, (_req, res) => {
    res.writeHead(302, { Location: "/api/chat" }); res.end();
  });
  await assert.rejects(run(["-Mode", "Metadata", "-MetadataOrigin", origin]), error => /MODEL_METADATA_HTTP_ERROR/.test(error.stderr));
  assert.deepEqual(requests, [{ method: "GET", path: "/api/version" }]);
});

test("oversized local metadata is bounded and cannot be recorded as a model identity", { skip }, async t => {
  const { origin } = await server(t, (_req, res) => {
    res.end(" ".repeat(1024 * 1024 + 1));
  });
  await assert.rejects(run(["-Mode", "Metadata", "-MetadataOrigin", origin]), error => /MODEL_METADATA_SIZE_LIMIT/.test(error.stderr));
});

test("missing selected tag fails instead of adopting another local model", { skip }, async t => {
  const { origin } = await server(t, (req, res) => {
    res.end(JSON.stringify(req.url === "/api/version" ? { version: "synthetic" } : {
      models: [{ name: "another-model", digest: "c".repeat(64) }],
    }));
  });
  await assert.rejects(run(["-Mode", "Metadata", "-MetadataOrigin", origin]), error => /MODEL_IDENTITY_UNVERIFIED/.test(error.stderr));
});

test("collector has no app launch, installation, inference or policy-bypass commands", () => {
  const source = fs.readFileSync(collector, "utf8");
  assert.doesNotMatch(source, /Start-Process|Set-ExecutionPolicy|Invoke-Expression|\/api\/(?:chat|generate)\b/);
  assert.match(source, /acceptance = 'NOT_ACCEPTED'/);
  assert.match(source, /APPROVED_MANIFEST_HASH_MISMATCH/);
});
