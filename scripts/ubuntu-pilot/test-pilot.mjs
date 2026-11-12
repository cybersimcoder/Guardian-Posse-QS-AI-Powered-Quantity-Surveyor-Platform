import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import https from "node:https";
import crypto from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { buildPilot } from "./build.mjs";
import { validateConfig, verifyRelease } from "./runtime.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const runtime = { platform: "linux", node: "22.23.4" };

function fixtureConfig(dir) {
  fs.mkdirSync(path.join(dir, "state"), { mode: 0o700 });
  for (const name of ["cert", "key", "ca"]) fs.writeFileSync(path.join(dir, name), "synthetic unit fixture", { mode: 0o600 });
  return {
    NODE_ENV: "production", ENCLAVE_OFFLINE: "1", ENCLAVE_BIND_HOST: "127.0.0.1",
    PORT: "18099", DATABASE_URL: "postgresql://synthetic:synthetic@127.0.0.1/synthetic_only",
    SESSION_SECRET: "s".repeat(40), AUDIT_SIGNING_KEY: "a".repeat(40),
    CUI_TLS_CERT_PATH: path.join(dir, "cert"), CUI_TLS_KEY_PATH: path.join(dir, "key"),
    CUI_TLS_CLIENT_CA_PATH: path.join(dir, "ca"), CUI_ENCLAVE_STATE_DIR: path.join(dir, "state"),
  };
}

test("launcher refuses weak, externally reachable, test-bypassed or unsupported configurations", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-pilot-config-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = fixtureConfig(dir);
  assert.equal(validateConfig(env, runtime).cuiApproved, false);
  for (const patch of [
    { ENCLAVE_OFFLINE: "0" }, { NODE_ENV: "test" }, { ENCLAVE_BIND_HOST: "0.0.0.0" },
    { PORT: "0" }, { PORT: "443" }, { PORT: "1234x" },
    { DATABASE_URL: "postgres://synthetic:secret@db.example.invalid/pilot" },
    { DATABASE_URL: "https://127.0.0.1/pilot" }, { SESSION_SECRET: "" },
    { AUDIT_SIGNING_KEY: env.SESSION_SECRET }, { PGHOST: "external.invalid" },
    { ENCLAVE_ALLOW: "external.invalid" }, { CUI_TLS_KEY_PATH: "" },
    { CUI_TEST_ENCLAVE: "true" }, { CUI_TEST_ALLOW_MTLS_HEADER: "true" },
    { NODE_OPTIONS: "--import=unexpected.mjs" }, { NODE_PATH: "/tmp/unexpected" },
    { CUI_TLS_CERT_PEM: "synthetic" }, { CUI_ENCLAVE_STATE_DIR: "relative" },
  ]) assert.throws(() => validateConfig({ ...env, ...patch }, runtime));
  assert.throws(() => validateConfig(env, { ...runtime, node: "20.20.0" }));
  assert.throws(() => validateConfig(env, { ...runtime, platform: "darwin" }));
  fs.chmodSync(env.CUI_TLS_KEY_PATH, 0o644);
  assert.throws(() => validateConfig(env, runtime));
});

test("actual enclave bundle is repeatable, self-contained, mTLS-only and honestly degraded without a database", { timeout: 120000 }, async t => {
  const base = path.join(repo, "generated-artifacts/ubuntu-pilot");
  fs.mkdirSync(base, { recursive: true });
  const work = fs.mkdtempSync(path.join(base, "test-"));
  const tls = fs.mkdtempSync(path.join(os.tmpdir(), "gp-pilot-synthetic-tls-"));
  t.after(() => { fs.rmSync(work, { recursive: true, force: true }); fs.rmSync(tls, { recursive: true, force: true }); });
  const first = await buildPilot(path.join(work, "one"));
  const second = await buildPilot(path.join(work, "two"));
  assert.deepEqual(first.manifest, second.manifest);
  for (const file of first.manifest.files) assert.deepEqual(
    fs.readFileSync(path.join(first.output, file.path)), fs.readFileSync(path.join(second.output, file.path)));
  assert.match(first.manifest.status, /NOT_CUI_QUALIFIED/);
  assert.ok(first.manifest.source.inputs.length > 0);
  const dependencyInventory = JSON.parse(fs.readFileSync(path.join(first.output, "dependencies.json")));
  assert.ok(dependencyInventory.packages.length > 0);
  assert.ok(!first.manifest.source.inputs.some(input => /\/routes\/stripe\.ts$/.test(input.path)));

  // These are ephemeral synthetic keys, never packaged or reused as identities.
  function openssl(...args) { execFileSync("openssl", args, { cwd: tls, stdio: "ignore" }); }
  openssl("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "ca.key",
    "-out", "ca.crt", "-days", "1", "-subj", "/CN=GP-SYNTHETIC-ONLY");
  for (const name of ["server", "client"]) {
    openssl("req", "-newkey", "rsa:2048", "-nodes", "-keyout", `${name}.key`,
      "-out", `${name}.csr`, "-subj", `/CN=SYNTHETIC-${name}`);
    fs.writeFileSync(path.join(tls, `${name}.ext`), name === "server"
      ? "subjectAltName=IP:127.0.0.1\nextendedKeyUsage=serverAuth\n"
      : "extendedKeyUsage=clientAuth\n");
    openssl("x509", "-req", "-in", `${name}.csr`, "-CA", "ca.crt", "-CAkey", "ca.key",
      "-CAcreateserial", "-out", `${name}.crt`, "-days", "1", "-extfile", `${name}.ext`);
  }
  openssl("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "stranger.key",
    "-out", "stranger.crt", "-days", "1", "-subj", "/CN=UNTRUSTED-SYNTHETIC");
  const cert = name => fs.readFileSync(path.join(tls, name));
  const dbStub = net.createServer(socket => socket.destroy());
  dbStub.listen(0, "127.0.0.1");
  await once(dbStub, "listening");
  t.after(() => dbStub.close());
  const probe = net.createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const entry = pathToFileURL(path.join(first.output, "server.mjs")).href;
  const child = spawn(process.execPath, ["--input-type=module", "-e", `
    await import(${JSON.stringify(entry)});
    try { await fetch("https://pilot-egress-denial.invalid"); process.exit(91); }
    catch (error) { if (error.code !== "EGRESS_DENIED") process.exit(92); }
  `], {
    cwd: first.output,
    // Explicit allowlist: never inherit workspace database/keys/integrations.
    env: {
      PATH: process.env.PATH, NODE_ENV: "production", ENCLAVE_OFFLINE: "1",
      ENCLAVE_BIND_HOST: "127.0.0.1", PORT: String(port),
      DATABASE_URL: `postgresql://synthetic:synthetic@127.0.0.1:${dbStub.address().port}/gp_synthetic_only`,
      SESSION_SECRET: crypto.randomBytes(32).toString("hex"),
      AUDIT_SIGNING_KEY: crypto.randomBytes(32).toString("hex"),
      CUI_ENCLAVE_STATE_DIR: path.join(tls, "unused-synthetic-state"),
      CUI_TLS_CERT_PATH: path.join(tls, "server.crt"), CUI_TLS_KEY_PATH: path.join(tls, "server.key"),
      CUI_TLS_CLIENT_CA_PATH: path.join(tls, "ca.crt"),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let diagnostic = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", data => {
    diagnostic = (diagnostic + data.toString()).slice(-4000);
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill("SIGTERM");
      await exited;
    }
  });
  function request(route, identity = "client", host = "127.0.0.1", headers = {}) {
    return new Promise((resolve, reject) => {
      const req = https.get({
        host, port, path: route, headers, ca: cert("ca.crt"), agent: false,
        ...(identity ? { cert: cert(`${identity}.crt`), key: cert(`${identity}.key`) } : {}),
        timeout: 8000,
      }, response => {
        let body = "";
        response.on("data", data => { body += data.toString(); });
        response.on("end", () => resolve({ status: response.statusCode, body }));
      });
      req.on("timeout", () => req.destroy(new Error("synthetic request timeout")));
      req.on("error", reject);
    });
  }
  let health;
  for (let attempt = 0; attempt < 80; attempt++) {
    if (child.exitCode !== null) assert.fail(`Packaged enclave exited (${child.exitCode}): ${diagnostic}`);
    try { health = await request("/health"); break; } catch { await delay(100); }
  }
  assert.equal(health?.status, 200, diagnostic);
  await assert.rejects(request("/health", null));
  await assert.rejects(request("/health", "stranger"));
  await assert.rejects(request("/health", "client", "127.0.0.2"), error => error.code === "ECONNREFUSED");
  const status = JSON.parse((await request("/api/enclave/status")).body);
  assert.equal(status.enclave.offline, true);
  assert.equal(status.enclave.crypto.cmvpValidated, false);
  assert.equal(status.egress.installed, true);
  assert.ok(status.egress.blocked >= 1);
  assert.equal((await request("/health", "client", "127.0.0.1", { Origin: "https://unapproved.invalid" })).status, 403);
  // Existing protected subrouters can reject an unknown API path before the
  // final 404. Preserve that auth behavior rather than weakening it for a probe.
  assert.ok([401, 403, 404].includes((await request("/api/stripe")).status));
  const unauthorized = await request("/api/audit");
  assert.ok([401, 403].includes(unauthorized.status), `Protected audit returned ${unauthorized.status}`);
  const posture = await request("/api/enclave/posture");
  assert.equal(posture.status, 200);
  assert.match(posture.body, /fail/i);
  assert.match(posture.body, /production/i);

  // Mutations happen only to disposable copies, never a deployed candidate.
  fs.appendFileSync(path.join(first.output, "server.mjs"), "\n//tampered\n");
  assert.throws(() => verifyRelease(first.output), /checksum mismatch/);
  fs.writeFileSync(path.join(second.output, "unexpected.env"), "NOT_A_REAL_SECRET");
  assert.throws(() => verifyRelease(second.output), /Unexpected release entry/);
  fs.unlinkSync(path.join(second.output, "unexpected.env"));
  fs.unlinkSync(path.join(second.output, "server.mjs"));
  fs.symlinkSync(path.join(first.output, "server.mjs"), path.join(second.output, "server.mjs"));
  assert.throws(() => verifyRelease(second.output), /symlinks/);
});
