import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import http from "node:http";
import { randomBytes } from "node:crypto";
import { createCredentialMaterial, writeInitialCredentialFiles } from "../../lib/nucleus-sdk/dist/credentials.js";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const root = fileURLToPath(new URL("../../", import.meta.url));
const hook = pathToFileURL(path.join(root, "scripts/offline/lifecycle/windows-shutdown-hook.mjs")).href;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, ms = 20000) {
  const deadline = Date.now() + ms;
  while (!check()) {
    if (Date.now() > deadline) throw Error("FIXTURE_DEADLINE");
    await delay(20);
  }
}

// A shared local harness for late registration and the prebuilt server runtime.
// The production entry gate is not called or weakened by these Unix fixtures.
async function runtimeFixture(script, mode, run, topology = "direct-node") {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "gp frontend drain "));
  const pipe = path.join(directory, "broker.sock"), token = "c".repeat(64);
  const sockets = [];
  const broker = net.createServer(socket => {
    sockets.push(socket); socket.on("error", () => {});
    socket.on("data", () => {});
  });
  await new Promise(resolve => broker.listen(pipe, resolve));
  const executable = path.join(root, "scripts/offline/fixtures", script);
  const child = spawn(topology === "direct-node" ? process.execPath : "pnpm",
    topology === "direct-node" ? [executable, directory, mode]
      : ["--filter", "@workspace/guardian-qs", "exec", "node", executable, directory, mode], {
      cwd: root, detached: true, stdio: ["ignore", "pipe", "pipe"],
      env: {
        PATH: process.env.PATH, HOME: directory, TMPDIR: directory,
        NODE_ENV: "development", BASE_PATH: "/", HUB_API_PORT: "8080",
        NODE_OPTIONS: `--import=${JSON.stringify(hook)}`,
        GP_WINDOWS_CONTROL_PIPE: pipe, GP_WINDOWS_CONTROL_TOKEN: token,
        GP_WINDOWS_STOP_FILE: path.join(directory, "stop-request"),
      },
    });
  let ended = false, errors = "", output = "";
  child.stdout.on("data", data => { output += data; });
  child.stderr.on("data", data => { errors += data; });
  const exit = new Promise(resolve => child.once("exit", (code, signal) => {
    ended = true; resolve({ code, signal });
  }));
  const exists = name => fs.existsSync(path.join(directory, name));
  const wait = async name => {
    await until(() => exists(name) || ended, 45000);
    assert.equal(ended, false, errors);
  };
  try {
    await run({
      directory, exists, wait,
      mark: name => fs.writeFileSync(path.join(directory, name), name),
      stop: async () => {
        await until(() => sockets.length > 0);
        for (const socket of sockets) socket.write(JSON.stringify({ action: "drain", token }) + "\n");
        await until(() => exists("stop-request") || ended);
        assert.equal(exists("stop-request"), true, errors);
      },
      assertAlive: () => assert.equal(ended, false, errors),
      assertExited: async () => {
        try { await until(() => ended, 20000); }
        catch {
          assert.fail(`runtime did not exit: ${errors}\n${output}`);
        }
        assert.deepEqual(await exit, { code: 0, signal: null }, errors);
      },
    });
  } finally {
    if (!ended) { process.kill(-child.pid, "SIGKILL"); await exit; }
    for (const socket of sockets) socket.destroy();
    await new Promise(resolve => broker.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

test("an authenticated stop received during imports reaches late application registration",
  { skip: process.platform === "win32", timeout: 60000 }, async () => {
    await runtimeFixture("late-shutdown-registration.mjs", "late", async f => {
      await f.wait("imports-started");
      await f.stop();
      f.assertAlive();
      assert.equal(f.exists("late-registration-cleaned"), false);
      f.mark("finish-imports");
      await f.assertExited();
      assert.equal(f.exists("late-registration-cleaned"), true);
    });
  });

for (const topology of ["direct-node", "pnpm-node"]) {
  test(`${topology}: prebuilt frontend joins a held API response before cleanup`,
    { skip: process.platform === "win32", timeout: 90000 }, async () => {
      await runtimeFixture("managed-frontend.mjs", "http", async f => {
        await f.wait("ready");
        const { port } = JSON.parse(fs.readFileSync(path.join(f.directory, "ready"), "utf8"));
        const page = await fetch(`http://127.0.0.1:${port}/`);
        assert.equal(page.status, 200);
        assert.match(await page.text(), /<html/);
        const response = fetch(`http://127.0.0.1:${port}/api/held`);
        void response.catch(() => {});
        try {
          await f.wait("work-started");
          await f.stop();
          await delay(5500);
          f.assertAlive();
          assert.equal(f.exists("frontend-cleaned"), false);
          f.mark("finish-work");
          assert.equal(await (await response).text(), "synthetic work completed");
          await f.assertExited();
          assert.equal(f.exists("work-retained"), true);
          assert.equal(f.exists("frontend-cleaned"), true);
        } finally { f.mark("finish-work"); await response.catch(() => {}); }
      }, topology);
    });
}

test("prebuilt frontend waits for an upgraded API connection to disconnect",
  { skip: process.platform === "win32", timeout: 90000 }, async () => {
    await runtimeFixture("managed-frontend.mjs", "websocket", async f => {
      await f.wait("ready");
      const { port } = JSON.parse(fs.readFileSync(path.join(f.directory, "ready"), "utf8"));
      const require = createRequire(path.join(root, "artifacts/api-server/package.json"));
      const { default: WebSocket } = await import(pathToFileURL(require.resolve("ws")).href);
      const client = new WebSocket(`ws://127.0.0.1:${port}/api/signal`);
      client.on("error", () => {});
      try {
        await new Promise((resolve, reject) => { client.once("open", resolve); client.once("error", reject); });
        const echoed = new Promise(resolve => client.once("message", data => resolve(data.toString())));
        client.send("retained synthetic upgrade");
        assert.equal(await echoed, "retained synthetic upgrade");
        await f.stop();
        await delay(500);
        f.assertAlive();
        assert.equal(client.readyState, WebSocket.OPEN);
        assert.equal(f.exists("frontend-cleaned"), false);
        const closed = new Promise(resolve => client.once("close", resolve));
        client.close(1000, "synthetic operator finished");
        await closed;
        await f.assertExited();
        assert.equal(f.exists("frontend-cleaned"), true);
      } finally { client.terminate(); }
    });
  });

test("stop before prebuilt frontend registration prevents a listener from opening",
  { skip: process.platform === "win32", timeout: 90000 }, async () => {
    await runtimeFixture("managed-frontend.mjs", "hold-startup", async f => {
      await f.wait("frontend-created");
      await f.stop();
      f.assertAlive();
      assert.equal(f.exists("ready"), false);
      f.mark("finish-startup");
      await f.assertExited();
      assert.equal(f.exists("ready"), false);
      assert.equal(f.exists("frontend-cleaned"), true);
    });
  });

test("prebuilt runtime serves SPA and white-label entries, preserves API credentials, and rejects drift",
  { skip: process.platform === "win32", timeout: 60000 }, async () => {
    await runtimeFixture("managed-frontend.mjs", "routing", async f => {
      await f.wait("ready");
      const { port } = JSON.parse(fs.readFileSync(path.join(f.directory, "ready"), "utf8"));
      const origin = `http://127.0.0.1:${port}`;
      assert.match(await (await fetch(origin + "/projects/123")).text(), /static build fixture/);
      assert.match(await (await fetch(origin + "/brown-federal-demo")).text(), /synthetic demo/);
      assert.match(await (await fetch(origin + "/brown-federal-workspace/")).text(), /synthetic workspace/);
      assert.equal((await fetch(origin + "/assets/missing.js")).status, 404);
      assert.equal((await fetch(origin + "/pi-web-build.json")).status, 404);
      assert.equal((await fetch(origin + "/owner-access-build.json")).status, 404);
      assert.equal((await fetch(origin + "/api/protected")).status, 401);
      assert.equal((await fetch(origin + "/api/protected", {
        headers: { authorization: "Bearer synthetic-test-only" },
      })).status, 200);
      assert.equal((await fetch(origin + "/index.html", { method: "HEAD" })).headers.get("content-type"), "text/html; charset=utf-8");
      const result = await (await fetch(origin + "/api-server/api/echo?q=one", {
        method: "POST", headers: { authorization: "Bearer synthetic-test-only" }, body: "retained body",
      })).json();
      assert.deepEqual(result, {
        path: "/api/echo?q=one", method: "POST", body: "retained body", authorization: "Bearer synthetic-test-only",
      });
      const invalid = await new Promise(resolve => {
        const request = http.get({ host: "127.0.0.1", port, path: "/%2e%2e/private" }, response => {
          response.resume(); response.once("end", () => resolve(response.statusCode));
        });
        request.on("error", error => assert.fail(error));
      });
      assert.equal(invalid, 400);
      fs.appendFileSync(path.join(f.directory, "artifacts/guardian-qs/dist/public/assets/app.js"), "changed");
      assert.equal((await fetch(origin + "/assets/app.js")).status, 503);
      await f.stop();
      await f.assertExited();
      assert.equal(f.exists("frontend-cleaned"), true);
    });
  });

// Native Windows SID/pipe ACL qualification remains separate. These use the
// real pnpm/tsx process chain with a disposable Unix socket and no OS signals.
for (const topology of ["direct-node", "pnpm-tsx"]) {
  test(`${topology}: API-owned timers drain active work beyond wrapper kill timeout`, { skip: process.platform === "win32", timeout: 30000 }, async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "gp shutdown spaces "));
    const pipe = path.join(directory, "broker.sock"), token = "f".repeat(64);
    const sockets = [];
    const broker = net.createServer(socket => {
      sockets.push(socket);
      let text = "";
      socket.on("error", () => {});
      socket.on("data", data => {
        text += data;
        if (text.includes("\n")) {
          const message = JSON.parse(text.split("\n")[0]);
          assert.equal(message.token, token);
        }
      });
    });
    await new Promise(resolve => broker.listen(pipe, resolve));
    const fixture = path.join(root, "scripts/offline/fixtures/cooperative-api-lifecycle.ts");
    const args = topology === "direct-node" ? ["--import", "tsx", fixture, directory]
      : ["--filter", "@workspace/api-server", "exec", "tsx", fixture, directory];
    const child = spawn(topology === "direct-node" ? process.execPath : "pnpm", args, {
      cwd: path.join(root, "artifacts/api-server"),
      env: {
        PATH: process.env.PATH, HOME: directory, TMPDIR: directory,
        NODE_OPTIONS: `--import=${JSON.stringify(hook)}`,
        GP_WINDOWS_CONTROL_PIPE: pipe, GP_WINDOWS_CONTROL_TOKEN: token,
        GP_WINDOWS_STOP_FILE: path.join(directory, "stop-request"),
      },
      detached: true, stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "", errors = "";
    child.stdout.on("data", chunk => { output += chunk; });
    child.stderr.on("data", chunk => { errors += chunk; });
    let ended = false;
    const exit = new Promise(resolve => child.once("exit", (code, signal) => { ended = true; resolve({ code, signal }); }));
    try {
      await until(() => output.includes("FIXTURE_READY") || ended);
      assert.equal(ended, false, errors);
      await until(() => fs.existsSync(path.join(directory, "work-started")));
      for (const socket of sockets) socket.write(JSON.stringify({ action: "drain", token }) + "\n");
      await until(() => fs.existsSync(path.join(directory, "stop-request")));
      await delay(5500); // Longer than the reviewed tsx forced-exit fallback.
      assert.equal(ended, false, `active work was terminated: ${errors}`);
      assert.equal(fs.existsSync(path.join(directory, "persistence-closed")), false);
      fs.writeFileSync(path.join(directory, "finish-work"), "operator fixture released");
      await until(() => ended);
      assert.deepEqual(await exit, { code: 0, signal: null }, errors);
      for (const file of ["work-retained", "persistence-closed"]) assert.ok(fs.existsSync(path.join(directory, file)));
      for (const file of ["unexpected-signal", "unexpected-tick"]) assert.equal(fs.existsSync(path.join(directory, file)), false);
    } finally {
      // Disposable fixture cleanup only, never used by the production broker.
      if (!ended) { process.kill(-child.pid, "SIGKILL"); await exit; }
      for (const socket of sockets) socket.destroy();
      await new Promise(resolve => broker.close(resolve));
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
}

for (const topology of ["direct-node", "pnpm-tsx"]) {
  test(`${topology}: real Nucleus executable retains signed state until active delivery completes`, { skip: process.platform === "win32", timeout: 30000 }, async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "gp nucleus shutdown "));
    const pipe = path.join(directory, "broker.sock"), token = "e".repeat(64);
    const sockets = [];
    const material = createCredentialMaterial();
    const keyPath = path.join(directory, "fixture.pem"), statePath = path.join(directory, "state.json");
    const queueKeyPath = path.join(directory, "queue.key"), queuePath = path.join(directory, "queue.enc");
    fs.writeFileSync(keyPath, material.privateKeyPem, { mode: 0o600 });
    const queueKey = randomBytes(32).toString("hex");
    fs.writeFileSync(queueKeyPath, queueKey, { mode: 0o600 });
    writeInitialCredentialFiles({
      nodeId: "shutdown-fixture", nodeLabel: "Disposable shutdown fixture", mode: "encoder",
      statePath, enrollmentPath: path.join(directory, "enrollment.json"),
    }, material);
    let held, heartbeat = false, receipt = false;
    const receiver = http.createServer((req, res) => {
      req.resume();
      req.on("end", () => {
        if (req.url.endsWith("/receipt")) { receipt = true; held = res; return; }
        heartbeat = true;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ ok: true, receiptId: "fixture", nodeSignatureVerification: "verified_ed25519" }));
      });
    });
    await new Promise(resolve => receiver.listen(0, "127.0.0.1", resolve));
    const receiverPort = receiver.address().port;
    const reservation = net.createServer();
    await new Promise(resolve => reservation.listen(0, "127.0.0.1", resolve));
    const port = reservation.address().port;
    await new Promise(resolve => reservation.close(resolve));
    const broker = net.createServer(socket => {
      sockets.push(socket); socket.on("error", () => {});
      socket.on("data", () => {});
    });
    await new Promise(resolve => broker.listen(pipe, resolve));
    const child = spawn(topology === "direct-node" ? process.execPath : "pnpm",
      topology === "direct-node" ? [path.join(root, "lib/nucleus-sdk/dist/bin/nucleus-field.js")]
        : ["--filter", "@guardian-posse/nucleus-sdk", "run", "dev"], {
      cwd: topology === "direct-node" ? directory : root, detached: true,
      env: {
        PATH: process.env.PATH, HOME: directory, TMPDIR: directory, NODE_ENV: "development",
        NODE_OPTIONS: `--import=${JSON.stringify(hook)}`, PORT: String(port),
        GP_WINDOWS_CONTROL_PIPE: pipe, GP_WINDOWS_CONTROL_TOKEN: token,
        GP_WINDOWS_STOP_FILE: path.join(directory, "stop-request"),
        NUCLEUS_MODE: "encoder", NUCLEUS_NODE_ID: "shutdown-fixture",
        NUCLEUS_API_URL: `http://127.0.0.1:${receiverPort}`,
        NUCLEUS_CREDENTIAL_ID: material.credentialId, NUCLEUS_CREDENTIAL_BACKEND: "file",
        NUCLEUS_ED25519_PRIVATE_KEY_FILE: keyPath, NUCLEUS_CREDENTIAL_STATE_FILE: statePath,
        NUCLEUS_OFFLINE_QUEUE_FILE: queuePath, NUCLEUS_OFFLINE_QUEUE_KEY_FILE: queueKeyPath,
        NUCLEUS_HEARTBEAT_INTERVAL_MS: "60000",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "", errors = "", ended = false, response;
    child.stdout.on("data", chunk => { output += chunk; });
    child.stderr.on("data", chunk => { errors += chunk; });
    const exit = new Promise(resolve => child.once("exit", (code, signal) => { ended = true; resolve({ code, signal }); }));
    try {
      await until(() => (output.includes("listening on") && heartbeat) || ended);
      assert.equal(ended, false, errors);
      response = fetch(`http://127.0.0.1:${port}/encode`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ data: "preserve an active Nucleus receipt while stopping" }),
      });
      // Attach an immediate rejection handler so test cleanup never leaks one.
      void response.catch(() => {});
      await until(() => receipt || ended);
      assert.equal(ended, false, errors);
      for (const socket of sockets) socket.write(JSON.stringify({ action: "drain", token }) + "\n");
      await until(() => fs.existsSync(path.join(directory, "stop-request")));
      await delay(400);
      assert.equal(ended, false);
      assert.equal(JSON.parse(fs.readFileSync(statePath)).receiptSequence, 0);
      held.setHeader("content-type", "application/json");
      held.end(JSON.stringify({ ok: true, receiptId: "fixture", nodeSignatureVerification: "verified_ed25519" }));
      assert.equal((await (await response).json()).ok, true);
      await until(() => ended);
      assert.deepEqual(await exit, { code: 0, signal: null }, errors);
      assert.equal(JSON.parse(fs.readFileSync(statePath)).receiptSequence, 1);
      assert.equal(fs.readFileSync(keyPath, "utf8"), material.privateKeyPem);
      assert.equal(fs.readFileSync(queueKeyPath, "utf8"), queueKey);
      assert.ok(fs.existsSync(queuePath));
    } finally {
      held?.end();
      if (!ended) { process.kill(-child.pid, "SIGKILL"); await exit; }
      await response?.catch(() => {});
      for (const socket of sockets) socket.destroy();
      receiver.closeIdleConnections();
      await Promise.all([new Promise(resolve => broker.close(resolve)), new Promise(resolve => receiver.close(resolve))]);
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
}
