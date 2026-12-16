import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { pipeline } from "node:stream";
import { pathToFileURL } from "node:url";

const port = value => Number.isInteger(value) && value > 0 && value <= 65535;
const within = (root, file) => file === root || file.startsWith(root + path.sep);
const mime = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".ico": "image/x-icon",
  ".woff": "font/woff", ".woff2": "font/woff2", ".wasm": "application/wasm",
  ".pdf": "application/pdf", ".txt": "text/plain; charset=utf-8",
};
function proxyHeaders(headers) {
  const excluded = new Set(["connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
    "te", "trailer", "transfer-encoding", "upgrade", "forwarded",
    "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto",
    ...(headers.connection ?? "").toLowerCase().split(",").map(s => s.trim())]);
  return Object.fromEntries(Object.entries(headers).filter(([name]) => !excluded.has(name)));
}

export function createBuiltWebServer({ root, basePath, apiPort }) {
  if (typeof root !== "string" || !path.isAbsolute(root) || fs.lstatSync(root).isSymbolicLink() ||
      !fs.statSync(root).isDirectory() || !/^\/(?:[a-z0-9-]+\/)*$/.test(basePath) || !port(apiPort))
    throw Error("INVALID_BUILT_WEB_CONFIGURATION");
  root = fs.realpathSync(root);
  function regular(relative) {
    let file = root;
    for (const part of relative.split("/").filter(Boolean)) {
      if (part.startsWith(".") || part.includes("\\") || part.includes("\0")) return null;
      file = path.join(file, part);
      try { if (fs.lstatSync(file).isSymbolicLink()) return null; } catch { return null; }
    }
    try {
      return within(root, fs.realpathSync(file)) && fs.statSync(file).isFile() ? file : null;
    } catch { return null; }
  }
  if (!regular("index.html")) throw Error("BUILT_FRONTEND_ENTRY_REQUIRED");
  const server = http.createServer((req, res) => {
    const fail = (status, text) => {
      if (res.headersSent) { res.destroy(); return; }
      res.writeHead(status, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
      res.end(text + "\n");
    };
    if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers.host ?? ""))
      return fail(403, "Local Hub host required");
    // Removing these headers could turn a proxied peer into a local operator.
    if (["forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip"]
      .some(name => req.headers[name] !== undefined)) return fail(403, "Direct local Hub connection required");
    if (!req.url?.startsWith("/") || req.url.startsWith("//") || req.url.length > 16384)
      return fail(400, "Invalid request target");
    const [rawPath] = req.url.split("?");
    let pathname;
    try { pathname = decodeURIComponent(rawPath); } catch { return fail(400, "Invalid path"); }
    if (/[\0\\]/.test(pathname) || pathname.split("/").some(p => p === "." || p === ".."))
      return fail(400, "Invalid path");
    const api = pathname === "/api" || pathname.startsWith("/api/") ||
      pathname === "/api-server/api" || pathname.startsWith("/api-server/api/");
    if (api) {
      if (server.address()?.port === apiPort) return fail(503, "Hub API port must be distinct");
      // Keep encoded paths intact; only the exact routing prefix is rewritten.
      if (!/^\/(?:api(?:\/|$)|api-server\/api(?:\/|$))/.test(rawPath))
        return fail(400, "Encoded API routing prefix is not supported");
      const target = req.url.replace(/^\/api-server(?=\/api(?:\/|\?|$))/, "");
      const upstream = http.request({
        hostname: "127.0.0.1", port: apiPort, path: target, method: req.method,
        headers: { ...proxyHeaders(req.headers), host: `127.0.0.1:${apiPort}` },
      }, reply => {
        res.writeHead(reply.statusCode ?? 502, proxyHeaders(reply.headers));
        pipeline(reply, res, () => {});
      });
      upstream.setTimeout(120000, () => upstream.destroy());
      upstream.on("error", () => fail(502, "Hub API unavailable; outcome not confirmed"));
      req.on("aborted", () => upstream.destroy());
      req.on("error", () => upstream.destroy());
      res.on("close", () => { if (!res.writableFinished) upstream.destroy(); });
      req.pipe(upstream);
      return;
    }
    if (!["GET", "HEAD"].includes(req.method)) return fail(405, "Static resources are read-only");
    if (basePath !== "/" && pathname === basePath.slice(0, -1)) {
      res.writeHead(308, { location: basePath + req.url.slice(rawPath.length) }).end(); return;
    }
    if (!pathname.startsWith(basePath)) return fail(404, "Not found");
    const relative = pathname.slice(basePath.length);
    if (relative.split("/").some(p => p.startsWith(".") || p === "node_modules"))
      return fail(404, "Not found");
    let file = regular(relative);
    if (!file) file = regular(path.posix.join(relative, "index.html"));
    if (!file && !path.posix.extname(relative) && (req.headers.accept ?? "").includes("text/html"))
      file = regular("index.html");
    if (!file) return fail(404, "Not found");
    let descriptor;
    try { descriptor = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW); }
    catch { return fail(404, "Not found"); }
    const stat = fs.fstatSync(descriptor);
    if (!stat.isFile()) { fs.closeSync(descriptor); return fail(404, "Not found"); }
    res.writeHead(200, {
      "content-type": mime[path.extname(file)] ?? "application/octet-stream",
      "content-length": stat.size, "cache-control": "no-store", "x-content-type-options": "nosniff",
      "referrer-policy": "same-origin",
    });
    if (req.method === "HEAD") { fs.closeSync(descriptor); res.end(); return; }
    pipeline(fs.createReadStream(file, { fd: descriptor, autoClose: true }), res, () => {});
  });
  server.headersTimeout = 15000;
  server.requestTimeout = 120000;
  server.maxHeadersCount = 100;
  server.on("upgrade", (_req, socket) => socket.end("HTTP/1.1 501 Not Implemented\r\nConnection: close\r\n\r\n"));
  return server;
}

export function main(args) {
  const options = {}, flags = { "--root": "root", "--base": "basePath", "--port": "port", "--api-port": "apiPort" };
  for (let i = 0; i < args.length; i++) {
    const key = Object.hasOwn(flags, args[i]) && flags[args[i]];
    if (!key || Object.hasOwn(options, key) || !args[i + 1] || args[i + 1].startsWith("--"))
      throw Error("EXACT_BUILT_WEB_ARGUMENTS_REQUIRED");
    options[key] = args[++i];
  }
  for (const key of ["port", "apiPort"]) {
    if (!/^[1-9]\d{0,4}$/.test(options[key] ?? "")) throw Error("INVALID_PORT");
    options[key] = Number(options[key]);
  }
  if (!port(options.port) || options.port === options.apiPort) throw Error("INVALID_PORT");
  const server = createBuiltWebServer(options);
  server.listen(options.port, "127.0.0.1", () => console.log(`BUILT_WEB_LISTENING ${options.port}`));
  server.on("error", () => { console.error("BUILT_WEB_LISTEN_FAILED"); process.exitCode = 1; });
  const stop = () => { server.close(); server.closeAllConnections(); };
  process.once("SIGTERM", stop); process.once("SIGINT", stop);
  return server;
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try { main(process.argv.slice(2)); }
  catch { console.error("BUILT_WEB_REFUSED: verify built resources and local ports; no build or fallback attempted."); process.exitCode = 1; }
}
