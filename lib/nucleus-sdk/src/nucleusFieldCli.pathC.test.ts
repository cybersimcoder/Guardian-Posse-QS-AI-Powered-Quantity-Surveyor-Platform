/**
 * Subprocess coverage for the real nucleus-field CLI entrypoint with Path C.
 * Physical acceptance found a CLI argument-count regression that in-process
 * mountPathC tests could not see; these tests launch the entrypoint itself.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { generateKeyPairSync } from "node:crypto";
import type { PathCConfig } from "./pathCRuntime.js";

const packageRoot = fileURLToPath(new URL("../", import.meta.url));
const entrypoint = fileURLToPath(new URL("./bin/nucleus-field.ts", import.meta.url));
const apiToken = "fixture-field-token-0123456789abcdef";

const key = () => {
  const pair = generateKeyPairSync("ed25519");
  return {
    privatePem: pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    publicPem: pair.publicKey.export({ type: "spki", format: "pem" }).toString(),
  };
};

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-path-c-cli-"));
  fs.chmodSync(dir, 0o700);
  const operator = key(), source = key(), receiver = key();
  const config: PathCConfig = {
    operatorPublicKey: operator.publicPem, sourcePublicKey: source.publicPem, receiverPublicKey: receiver.publicPem,
    sourceNode: "pi-one", receiverNode: "mac-hub", owner: "fixture-owner", workspace: "fixture-workspace",
    activeAdmissionHashes: [], stateDirectory: path.join(dir, "state"),
    receiverUrl: "https://fixture.invalid/path-c/receive",
  };
  const configPath = path.join(dir, "path-c.json");
  fs.writeFileSync(configPath, JSON.stringify(config), { mode: 0o600 });
  return { dir, configPath, config, source, receiver, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

function env(home: string, privateKey: string, port: number): NodeJS.ProcessEnv {
  // Minimal explicit environment: no inherited NUCLEUS_* or NODE_ENV values.
  return {
    PATH: process.env.PATH, HOME: home, TMPDIR: os.tmpdir(),
    NUCLEUS_MODE: "encoder", NUCLEUS_NODE_ID: "pi-one", PORT: String(port),
    NUCLEUS_BIND_HOST: "127.0.0.1", NUCLEUS_FIELD_API_TOKEN: apiToken,
    NUCLEUS_ED25519_PRIVATE_KEY: privateKey,
  };
}

async function freePort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as net.AddressInfo;
  await new Promise<void>(r => server.close(() => r()));
  return port;
}

function runFailing(args: string[], childEnv: NodeJS.ProcessEnv) {
  const child = spawnSync(process.execPath, ["--import", "tsx", entrypoint, ...args], {
    cwd: packageRoot, env: childEnv, encoding: "utf8", timeout: 30000, maxBuffer: 256 * 1024,
  });
  assert.equal(child.error, undefined);
  assert.notEqual(child.status, 0, `expected failure for ${JSON.stringify(args)}\n${child.stdout}`);
  assert.doesNotMatch(child.stdout, /listening on/, "a rejected invocation must never start the listener");
  return child;
}

test("CLI starts the field server with --path-c-config and serves Path C routes", async () => {
  const f = fixture();
  const port = await freePort();
  const child = spawn(process.execPath, ["--import", "tsx", entrypoint, "--path-c-config", f.configPath], {
    cwd: packageRoot, env: env(f.dir, f.source.privatePem, port), stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "", stderr = "";
  child.stdout.on("data", d => { stdout += d; });
  child.stderr.on("data", d => { stderr += d; });
  const exited = new Promise<number | null>(r => child.once("exit", code => r(code)));
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error(`startup timed out\n${stdout}\n${stderr}`)), 30000);
      child.stdout.on("data", () => {
        if (stdout.includes(`listening on 127.0.0.1:${port}`)) { clearTimeout(timer); resolve(); }
      });
      void exited.then(code => { clearTimeout(timer); reject(Error(`exited early (${code})\n${stdout}\n${stderr}`)); });
    });
    assert.doesNotMatch(stderr, /Unknown nucleus-field operation|PATH_C_CONFIG_ARGUMENT/);
    // The private state directory is created only when the policy was loaded at startup.
    assert.equal(fs.statSync(f.config.stateDirectory).isDirectory(), true);

    const base = `http://127.0.0.1:${port}`;
    assert.equal((await fetch(`${base}/path-c/evidence/capture_missing_01`)).status, 401);
    const evidence = await fetch(`${base}/path-c/evidence/capture_missing_01`,
      { headers: { authorization: `Bearer ${apiToken}` } });
    // Source role with no retained capture: Path C answers (not Express's default 404) and
    // reports no verified terminal evidence.
    assert.equal(evidence.status, 409);
    const body = await evidence.json() as { id: string; status: string; terminalVerified: boolean };
    assert.equal(body.id, "capture_missing_01");
    assert.equal(body.status, "INCOMPLETE");
    assert.equal(body.terminalVerified, false);
  } finally {
    if (child.exitCode === null) child.kill("SIGTERM");
    await Promise.race([exited, new Promise(r => setTimeout(r, 10000))]);
    if (child.exitCode === null) child.kill("SIGKILL");
    f.cleanup();
  }
});

test("CLI fails closed on unknown flags and malformed --path-c-config arguments", async () => {
  const f = fixture();
  const port = await freePort();
  const childEnv = env(f.dir, f.source.privatePem, port);
  try {
    for (const args of [
      ["--unknown-flag"],
      ["serve"],
      ["--path-c-config"],
      ["--path-c-config", f.configPath, "--extra"],
      ["--unknown-flag", f.configPath],
    ]) {
      assert.match(runFailing(args, childEnv).stderr, /Unknown nucleus-field operation/, JSON.stringify(args));
    }
    assert.match(runFailing(["--path-c-config", "--unknown-flag"], childEnv).stderr, /PATH_C_CONFIG_ARGUMENT/);
    assert.match(runFailing(["--path-c-config", path.join(f.dir, "missing.json")], childEnv).stderr, /ENOENT/);

    fs.chmodSync(f.configPath, 0o666);
    assert.match(runFailing(["--path-c-config", f.configPath], childEnv).stderr, /CONFIG_OWNERSHIP/);
    fs.chmodSync(f.configPath, 0o600);

    // A valid policy file still refuses a node key that does not match its source identity.
    assert.match(runFailing(["--path-c-config", f.configPath], env(f.dir, f.receiver.privatePem, port)).stderr,
      /NODE_IDENTITY/);
  } finally {
    f.cleanup();
  }
});
