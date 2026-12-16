import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { listenControl } from "./protocol.mjs";
import { ApiController } from "./controller.mjs";

test("real private IPC rejects stale epochs, malformed/oversized input and unknown fields without effects", async () => {
  const directory = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "api-ipc-")));
  const socketPath = path.join(directory, "api.sock");
  let starts = 0, stops = 0;
  const descriptor = { kind: "compiled", entry: "/fixture/artifacts/api-server/dist/index.mjs", sha256: "a".repeat(64) };
  const controller = new ApiController({
    verify: async () => {}, record: async () => {}, healthy: async () => true,
    launch: async () => ({ identity: { pid: ++starts, uid: 1000, birth: String(starts) } }),
    stop: async () => { stops++; },
  }, descriptor, "private-manager");
  await controller.initialize();
  const { server, connections } = await listenControl(socketPath, controller, "private-manager");
  const send = payload => new Promise((resolve, reject) => {
    const socket = net.createConnection(socketPath);
    const timeout = setTimeout(() => socket.destroy(Error("synthetic request timeout")), 3000);
    let text = "";
    socket.on("connect", () => socket.write(payload));
    socket.on("data", data => { text += data.toString(); });
    socket.on("error", e => { if (e.code !== "ECONNRESET") reject(e); });
    socket.on("close", () => { clearTimeout(timeout); resolve(text ? JSON.parse(text) : null); });
  });
  const json = value => JSON.stringify(value) + "\n";
  try {
    assert.equal(fs.lstatSync(socketPath).mode & 0o777, 0o600);
    const status = await send(json({ action: "status", epoch: "private-manager" }));
    assert.equal(status.state, "READY"); assert.equal(stops, 0);
    assert.equal((await send(json({ action: "restart", epoch: "old-manager" }))).error, "STALE_MANAGER_EPOCH");
    assert.equal((await send(json({ action: "status", epoch: "private-manager", env: {} }))).error,
      "UNKNOWN_API_CONTROL_FIELD");
    assert.equal((await send("{broken}\n")).ok, false);
    assert.equal(await send("x".repeat(4097) + "\n"), null);
    assert.equal(stops, 0); assert.equal(starts, 1);
    const request = { action: "restart", epoch: "private-manager", planId: status.planId,
      confirm: "API_ONLY_INTERRUPTION", confirmJobs: "NO_ACTIVE_WORK_ATTESTED" };
    const restarted = await send(json(request));
    assert.equal(restarted.outcome, "COMPLETED");
    assert.equal(stops, 1); assert.equal(starts, 2);
    assert.equal((await send(json(request))).error, "STALE_API_PLAN");
    assert.equal(stops, 1);
  } finally {
    for (const socket of connections) socket.destroy();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
