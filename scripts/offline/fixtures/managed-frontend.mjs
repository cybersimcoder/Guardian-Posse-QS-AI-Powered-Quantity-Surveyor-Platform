// Maintained prebuilt runtime + checksum-bound synthetic assets and a local API.
import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import http from "node:http";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { startManagedFrontend } from "../lifecycle/managed-frontend.mjs";
import { makeFrontendTree } from "./prebuilt-frontend-tree.mjs";
const directory = process.argv[2], mode = process.argv[3];
const file = name => path.join(directory, name);
const mark = name => fs.writeFileSync(file(name), name);
makeFrontendTree(directory);
const require = createRequire(new URL("../../../artifacts/api-server/package.json", import.meta.url));
const { default: WebSocket } = await import(pathToFileURL(require.resolve("ws")).href);
const backend = http.createServer((req, res) => {
  if (req.url.startsWith("/api/protected") && req.headers.authorization !== "Bearer synthetic-test-only") {
    res.writeHead(401); res.end("synthetic backend denied"); return;
  }
  if (req.url.startsWith("/api/held")) {
    mark("work-started");
    const timer = setInterval(() => {
      if (!fs.existsSync(file("finish-work"))) return;
      clearInterval(timer); mark("work-retained"); res.end("synthetic work completed");
    }, 20);
  } else {
    let body = "";
    req.on("data", data => { body += data; });
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ path: req.url, method: req.method, body, authorization: req.headers.authorization }));
    });
  }
});
const ws = new WebSocket.Server({ noServer: true });
backend.on("upgrade", (req, socket, head) => ws.handleUpgrade(req, socket, head, peer => {
  peer.on("message", data => peer.send(data.toString()));
}));
await new Promise(resolve => backend.listen(0, "127.0.0.1", resolve));
const reservation = net.createServer();
await new Promise(resolve => reservation.listen(0, "127.0.0.1", resolve));
const listenPort = reservation.address().port;
await new Promise(resolve => reservation.close(resolve));
mark("frontend-created");
// A held import exercises the transport latch before runtime registration.
if (mode === "hold-startup")
  while (!fs.existsSync(file("finish-startup"))) await new Promise(resolve => setTimeout(resolve, 20));
try {
  const runtime = await startManagedFrontend({
    root: directory, listenPort, apiPort: backend.address().port, host: "127.0.0.1",
    onReady: ({ server }) => fs.writeFileSync(file("ready"), JSON.stringify({ port: server.address().port })),
  });
  const cleanup = async () => {
    await new Promise(resolve => ws.close(resolve));
    await new Promise(resolve => backend.close(resolve));
    mark("frontend-cleaned");
  };
  if (runtime.lifecycle.draining) { await runtime.lifecycle.shutdown(); await cleanup(); }
  else runtime.lifecycle.finalize(cleanup);
} catch (error) { process.stderr.write(`${error.stack}\n`); process.exitCode = 1; }
