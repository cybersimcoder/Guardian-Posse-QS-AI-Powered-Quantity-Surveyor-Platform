import fs from "node:fs";
import net from "node:net";
import { fail } from "./native.mjs";

/** Private local IPC only. The native entrypoint establishes ownership first. */
export async function listenControl(socketPath, controller, epoch) {
  const connections = new Set();
  const server = net.createServer(socket => {
    connections.add(socket);
    socket.on("close", () => connections.delete(socket));
    socket.on("error", () => {});
    socket.setTimeout(2000, () => socket.destroy());
    let bytes = 0, text = "", accepted = false;
    socket.on("data", async data => {
      if (accepted) { socket.destroy(); return; }
      bytes += data.length;
      if (bytes > 4096) { socket.destroy(); return; }
      text += data.toString("utf8");
      if (!text.includes("\n")) return;
      accepted = true;
      socket.setTimeout(75000);
      try {
        const request = JSON.parse(text);
        if (request.epoch !== epoch) fail("STALE_MANAGER_EPOCH");
        const allowed = request.action === "status" ? ["action", "epoch"]
          : ["action", "epoch", "planId", "confirm", "confirmJobs", "candidate"];
        if (Object.keys(request).some(key => !allowed.includes(key))) fail("UNKNOWN_API_CONTROL_FIELD");
        const result = request.action === "status" ? controller.status() : await controller.operate(request);
        socket.end(JSON.stringify({ ok: true, ...result }) + "\n");
      } catch (e) {
        const code = /^[A-Z][A-Z0-9_]{0,100}$/.test(e.code ?? "") ? e.code : "API_CONTROL_FAILED";
        socket.end(JSON.stringify({ ok: false, error: code, ...controller.status() }) + "\n");
      }
    });
  });
  server.maxConnections = 16;
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(socketPath, resolve);
  });
  fs.chmodSync(socketPath, 0o600);
  return { server, connections };
}
