import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const stateDir = process.env.SOVEREIGN_RUNTIME_STATE_DIR;
if (!stateDir) throw new Error("SOVEREIGN_RUNTIME_STATE_DIR is required");
const activeFile = path.join(stateDir, "active.json");
const listeners = [
  ["api", Number(process.env.SOVEREIGN_STABLE_API_PORT || 18100)],
  ["nucleusEncoder", Number(process.env.SOVEREIGN_STABLE_ENCODER_PORT || 17400)],
  ["nucleusDecoder", Number(process.env.SOVEREIGN_STABLE_DECODER_PORT || 17401)],
  ["web", Number(process.env.SOVEREIGN_STABLE_WEB_PORT || 15200)],
];
const servers = listeners.map(([key, port]) => http.createServer((request, response) => {
  let active;
  try { active = JSON.parse(fs.readFileSync(activeFile, "utf8")); }
  catch { response.writeHead(503).end("No active sovereign runtime\n"); return; }
  const targetPort = active?.ports?.[key];
  if (!Number.isInteger(targetPort)) { response.writeHead(503).end("Active runtime route unavailable\n"); return; }
  const upstream = http.request({
    hostname: "127.0.0.1", port: targetPort, method: request.method,
    path: request.url, headers: { ...request.headers, host: `127.0.0.1:${targetPort}` },
  }, upstreamResponse => {
    response.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
    upstreamResponse.pipe(response);
  });
  upstream.on("error", () => { if (!response.headersSent) response.writeHead(503); response.end("Active runtime unavailable\n"); });
  request.pipe(upstream);
}).listen(port, "127.0.0.1"));
fs.writeFileSync(path.join(stateDir, "proxy.pid"), `${process.pid}\n`, { mode: 0o600 });
const stop = () => Promise.all(servers.map(server => new Promise(resolve => server.close(resolve)))).finally(() => process.exit(0));
process.on("SIGTERM", stop);
process.on("SIGINT", stop);