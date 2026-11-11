import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runAgent } from "./pi-fleet-agent.mjs";

if (process.argv[2] === "--child") {
  const port = Number(process.argv[3]);
  let sends = 0, stopped = false;
  process.on("message", message => { if (message === "stop") stopped = true; });
  await runAgent({
    port, browserRetryMs: 20,
    observe: () => () => {},
    log: message => process.send({ log: message }),
    runTelemetry: async () => {
      while (!stopped) {
        process.send({ sends: ++sends });
        await new Promise(resolve => setTimeout(resolve, 20));
      }
    },
  });
  process.disconnect();
} else {
  test("occupied GUI port preserves telemetry in a real child process and recovers on the same port", async t => {
    const occupied = http.createServer((_request, response) => response.end("foreign listener"));
    await new Promise(resolve => occupied.listen(0, "127.0.0.1", resolve));
    const port = occupied.address().port;
    const child = fork(fileURLToPath(import.meta.url), ["--child", String(port)],
      { stdio: ["ignore", "ignore", "pipe", "ipc"] });
    const messages = [];
    child.on("message", message => messages.push(message));
    let stderr = "";
    child.stderr.on("data", bytes => { stderr += bytes; });
    t.after(async () => {
      child.kill("SIGKILL");
      if (occupied.listening) await new Promise(resolve => occupied.close(resolve));
    });
    const waitFor = async condition => {
      const deadline = Date.now() + 5000;
      while (!condition()) {
        assert.equal(child.exitCode, null, stderr);
        assert.ok(Date.now() < deadline, JSON.stringify(messages));
        await new Promise(resolve => setTimeout(resolve, 20));
      }
    };
    await waitFor(() => messages.some(message => message.sends >= 3));
    assert.ok(messages.some(message => message.log?.includes("unavailable_port_occupied")));
    assert.equal(await (await fetch(`http://127.0.0.1:${port}/`)).text(), "foreign listener");
    await new Promise(resolve => occupied.close(resolve));
    await waitFor(() => messages.some(message => message.log?.includes("read-only local evidence browser at")));
    const page = await fetch(`http://127.0.0.1:${port}/`);
    assert.match(await page.text(), /Pi fleet — local evidence/);
    const before = messages.filter(message => message.sends).length;
    await waitFor(() => messages.filter(message => message.sends).length > before);
    child.send("stop");
    const code = await new Promise(resolve => child.once("exit", resolve));
    assert.equal(code, 0, stderr);
    assert.ok(messages.filter(message => message.log?.includes("unavailable_port_occupied")).length <= 1);
  });
  test("invalid GUI binding still fails explicitly before starting telemetry", async () => {
    let entered = false;
    await assert.rejects(runAgent({
      host: "0.0.0.0", runTelemetry: async () => { entered = true; },
    }), /invalid loopback/);
    assert.equal(entered, false);
  });
}
