// Prebuilt Guardian QS server for the gated Windows managed candidate.
// Vite is a build/development dependency only; never imported by this runtime.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { ApplicationLifecycle, exposeApplicationShutdown } from "../../../lib/nucleus-sdk/dist/applicationLifecycle.js";
import { verifiedFrontendIdentity } from "../../lib/pi-web-build-provenance.mjs";

const workspace = fileURLToPath(new URL("../../../", import.meta.url));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".ico": "image/x-icon",
  ".webp": "image/webp", ".woff": "font/woff", ".woff2": "font/woff2",
  ".pdf": "application/pdf", ".wasm": "application/wasm",
};
function port(value) {
  if (!/^[1-9]\d{0,4}$/.test(String(value)) || Number(value) > 65535) throw Error("INVALID_FRONTEND_PORT");
  return Number(value);
}
function ordinary(file, directory = false) {
  const stat = fs.lstatSync(file);
  if (stat.isSymbolicLink() || (directory ? !stat.isDirectory() : !stat.isFile()))
    throw Error("UNSAFE_FRONTEND_PATH");
}
function safeAncestors(directory) {
  for (let at = directory; ; at = path.dirname(at)) {
    ordinary(at, true);
    if (at === path.dirname(at)) break;
  }
}

/** Check exact build inputs and output, then pin the bytes allowed for serving.
 * These are checksums, not a signature, release approval or installed acceptance.
 */
export function frontendSnapshot(root) {
  const output = path.join(root, "artifacts/guardian-qs/dist/public");
  safeAncestors(output);
  const identity = verifiedFrontendIdentity(root, "guardian-qs");
  const metadata = JSON.parse(fs.readFileSync(path.join(output, "owner-access-build.json"), "utf8"));
  if (metadata.schema !== "gp.owner-access.frontend-build.v1" || metadata.nodeEnv !== "production"
    || metadata.flags?.authMode !== "local" || metadata.flags?.localOperatorAccess !== "disabled")
    throw Error("MANAGED_FRONTEND_REQUIRES_LOCAL_AUTH_BUILD");
  const files = new Map();
  function visit(relative) {
    const file = path.join(output, relative), stat = fs.lstatSync(file);
    if (stat.isSymbolicLink()) throw Error("UNSAFE_FRONTEND_PATH");
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(file).sort()) visit(path.join(relative, entry));
    } else {
      ordinary(file);
      if (relative !== "pi-web-build.json" && relative !== "owner-access-build.json")
        files.set(relative.split(path.sep).join("/"), hash(fs.readFileSync(file)));
    }
  }
  visit("");
  if (verifiedFrontendIdentity(root, "guardian-qs") !== identity) throw Error("FRONTEND_CHANGED_DURING_ADMISSION");
  return { output, files, identity };
}

function requestPath(url) {
  const pathname = decodeURIComponent((url || "/").split("?")[0]);
  if (!pathname.startsWith("/") || pathname.startsWith("//") || /[\\\x00-\x1f\x7f]/.test(pathname)
    || pathname.split("/").some(part => part.startsWith("."))) throw Error("INVALID_FRONTEND_REQUEST");
  return pathname;
}
const apiPath = pathname => pathname === "/api" || pathname.startsWith("/api/")
  ? pathname : pathname === "/api-server/api" || pathname.startsWith("/api-server/api/")
    ? pathname.slice("/api-server".length) : undefined;
const hopHeaders = ["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade"];
function headersWithoutHop(headers) {
  const result = { ...headers };
  for (const key of [...hopHeaders, ...String(headers.connection || "").toLowerCase().split(",").map(s => s.trim())])
    delete result[key];
  return result;
}
function reply(res, status, body) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", Connection: "close" });
  res.end(body);
}
function rejectUpgrade(socket, status) {
  socket.end(`HTTP/1.1 ${status} ${status === 503 ? "Service Unavailable" : "Bad Request"}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

export async function startManagedFrontend({
  root = workspace, listenPort = process.env.PORT || 5173,
  apiPort = process.env.HUB_API_PORT || 8080, host = "0.0.0.0", onReady = () => {},
} = {}) {
  listenPort = port(listenPort); apiPort = port(apiPort);
  if (listenPort === apiPort) throw Error("FRONTEND_API_PORT_COLLISION");
  const lifecycle = new ApplicationLifecycle(), sockets = new Set(), responses = new Set();
  let snapshot, startupError;
  const track = socket => {
    if (sockets.has(socket)) return;
    sockets.add(socket); socket.once("close", () => sockets.delete(socket));
  };
  const server = http.createServer((req, res) => {
    if (lifecycle.draining) return reply(res, 503, "Application draining");
    responses.add(res);
    const completed = () => responses.delete(res);
    res.once("finish", completed); res.once("close", completed);
    let pathname;
    try { pathname = requestPath(req.url); } catch { return reply(res, 400, "Invalid request"); }
    const target = apiPath(pathname);
    if (target !== undefined) {
      const query = (req.url || "").includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
      const upstream = http.request({
        host: "127.0.0.1", port: apiPort, path: target + query, method: req.method, agent: false,
        headers: { ...headersWithoutHop(req.headers), host: `127.0.0.1:${apiPort}`, connection: "close" },
      });
      upstream.on("socket", track);
      upstream.on("response", response => {
        res.writeHead(response.statusCode || 502, headersWithoutHop(response.headers));
        // A disconnected browser does not authorize cancelling backend work.
        res.once("close", () => response.resume());
        response.on("error", () => { if (!res.destroyed) res.end(); });
        response.pipe(res);
      });
      upstream.on("error", () => {
        if (!res.headersSent) reply(res, 502, "Local API unavailable");
        else res.end();
      });
      req.on("aborted", () => upstream.end());
      req.pipe(upstream);
      return;
    }
    if (!["GET", "HEAD"].includes(req.method || "")) return reply(res, 405, "Method not allowed");
    let relative = pathname.slice(1);
    if (!relative || relative.endsWith("/")) relative += "index.html";
    if (!snapshot.files.has(relative)) {
      if (snapshot.files.has(`${relative}/index.html`)) relative += "/index.html";
      else if (!path.posix.extname(relative)) relative = "index.html";
      else return reply(res, 404, "Not found");
    }
    try {
      const file = path.join(snapshot.output, ...relative.split("/"));
      safeAncestors(path.dirname(file)); ordinary(file);
      const bytes = fs.readFileSync(file);
      if (hash(bytes) !== snapshot.files.get(relative)) throw Error("FRONTEND_OUTPUT_CHANGED");
      res.writeHead(200, {
        "Content-Type": types[path.extname(relative).toLowerCase()] || "application/octet-stream",
        "Content-Length": bytes.length, "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(req.method === "HEAD" ? undefined : bytes);
    } catch { reply(res, 503, "Approved frontend bytes unavailable; rebuild and requalify"); }
  });
  server.on("connection", track);
  server.on("upgrade", (req, socket, head) => {
    socket.on("error", () => {}); // A disconnected handshake is not a process crash.
    if (lifecycle.draining) return rejectUpgrade(socket, 503);
    let target;
    try { target = apiPath(requestPath(req.url)); } catch { return rejectUpgrade(socket, 400); }
    if (!target || String(req.headers.upgrade || "").toLowerCase() !== "websocket") return rejectUpgrade(socket, 400);
    const query = (req.url || "").includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    const upstream = http.request({
      host: "127.0.0.1", port: apiPort, path: target + query, method: "GET", agent: false,
      headers: { ...headersWithoutHop(req.headers), host: `127.0.0.1:${apiPort}`, connection: "Upgrade", upgrade: "websocket" },
    });
    upstream.on("socket", track);
    upstream.on("upgrade", (response, peer, remainder) => {
      const headers = Object.entries(response.headers).flatMap(([key, value]) =>
        (Array.isArray(value) ? value : [value]).map(item => `${key}: ${item}`));
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${headers.join("\r\n")}\r\n\r\n`);
      if (head.length) peer.write(head);
      if (remainder.length) socket.write(remainder);
      socket.on("error", () => peer.end());
      peer.on("error", () => socket.end());
      socket.pipe(peer).pipe(socket);
    });
    upstream.on("response", response => {
      response.resume(); rejectUpgrade(socket, response.statusCode === 503 ? 503 : 400);
    });
    upstream.on("error", () => rejectUpgrade(socket, 503));
    upstream.end();
  });
  lifecycle.quiesce(() => {
    for (const res of responses) {
      res.shouldKeepAlive = false;
      if (!res.headersSent) res.setHeader("Connection", "close");
    }
  });
  const startup = lifecycle.run(async () => {
    try {
      // Yield once so a latched, authenticated early stop can close admission.
      await Promise.resolve();
      if (lifecycle.draining) return;
      snapshot = frontendSnapshot(root);
      if (lifecycle.draining) return;
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(listenPort, host, () => { server.off("error", reject); resolve(); });
      });
      if (!lifecycle.draining) await onReady({ server, identity: snapshot.identity });
    } catch (error) { startupError = error; }
  });
  lifecycle.drain(async () => {
    await startup;
    if (server.listening) await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
      server.closeIdleConnections();
    });
    // Join inbound AND outbound/upgrade close events. Never force a stream.
    await Promise.all([...sockets].map(socket => new Promise(resolve => socket.once("close", resolve))));
  });
  lifecycle.finalize(async () => {
    if (sockets.size || server.listening) throw Error("MANAGED_FRONTEND_CONNECTIONS_NOT_DRAINED");
    process.stdout.write("MANAGED_FRONTEND_CLOSED\n");
  });
  exposeApplicationShutdown(lifecycle);
  await startup;
  if (startupError) { await lifecycle.shutdown(); throw startupError; }
  return { lifecycle, server };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.slice(2).join(" ") === "--verify") {
      const snapshot = frontendSnapshot(workspace);
      process.stdout.write(`PREBUILT_FRONTEND_VERIFIED ${snapshot.identity}\n`);
    } else {
      if (process.argv.length !== 2) throw Error("INVALID_FRONTEND_ARGUMENTS");
      await startManagedFrontend({ onReady: ({ server }) =>
        process.stdout.write(`MANAGED_FRONTEND_LISTENING ${JSON.stringify(server.address())}\n`) });
    }
  } catch {
    process.stderr.write("MANAGED_FRONTEND_START_FAILED_BUILD_MISSING_STALE_OR_INVALID_REVIEW_LOCALLY\n");
    process.exitCode = 1;
  }
}
