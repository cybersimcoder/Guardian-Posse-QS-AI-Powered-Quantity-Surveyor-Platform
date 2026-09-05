#!/usr/bin/env node
/**
 * Small, dependency-free runtime used by the standalone product packages.
 *
 * It deliberately does not manufacture readiness from a successful static
 * response.  The package metadata declares the live probes that must pass.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";

const configuredRoot = process.env.GP_PRODUCT_ROOT;
if (!configuredRoot) throw new Error("GP_PRODUCT_ROOT must name a product release directory");
const root = path.resolve(configuredRoot);
if (root === path.parse(root).root) throw new Error("GP_PRODUCT_ROOT must name a product release directory");
const metadataPath = path.join(root, "product-metadata.json");
const metadata = JSON.parse(fs.readFileSync(metadataPath, "utf8"));
const publicRoot = path.join(root, "public");
const host = process.env.GP_BIND_HOST || "127.0.0.1";
const port = Number(process.env.GP_PORT || "8788");
const apiUrl = process.env.GP_SHARED_API_URL || "";
const proxyEnabled = process.env.GP_SHARED_API_PROXY === "true";
const readinessTokenPath = process.env.GP_SHARED_API_READINESS_TOKEN_FILE || "";
const allowedHosts = new Set(["127.0.0.1", "::1", "localhost"]);
if (!allowedHosts.has(host)) throw new Error("Product runtime only binds loopback; put a managed ingress in front of it.");
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("GP_PORT must be a valid TCP port");
let apiOrigin;
if (apiUrl) {
  const parsed = new URL(apiUrl);
  const testLoopbackHttp = process.env.NODE_ENV === "test" && parsed.protocol === "http:" &&
    ["127.0.0.1", "::1", "localhost"].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !testLoopbackHttp) throw new Error("GP_SHARED_API_URL must use HTTPS (HTTP is permitted only for NODE_ENV=test loopback)");
  if (parsed.username || parsed.password || parsed.hash) throw new Error("GP_SHARED_API_URL must not contain credentials or a fragment");
  apiOrigin = parsed.origin;
}
if (proxyEnabled && !apiUrl) throw new Error("GP_SHARED_API_PROXY=true requires GP_SHARED_API_URL");
if (readinessTokenPath && !path.isAbsolute(readinessTokenPath)) throw new Error("GP_SHARED_API_READINESS_TOKEN_FILE must be absolute");
let readinessToken = "";
if (readinessTokenPath) {
  const stat = fs.lstatSync(readinessTokenPath);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("GP_SHARED_API_READINESS_TOKEN_FILE must be a regular file");
  if (process.env.NODE_ENV !== "test" && (stat.mode & 0o777) !== 0o600) throw new Error("GP_SHARED_API_READINESS_TOKEN_FILE must have mode 0600");
  readinessToken = fs.readFileSync(readinessTokenPath, "utf8").trim();
  if (!readinessToken) throw new Error("GP_SHARED_API_READINESS_TOKEN_FILE is empty");
}

const basePath = metadata.basePath;
if (typeof basePath !== "string" || !/^\/[A-Za-z0-9._-]+\/$/.test(basePath)) {
  throw new Error("product-metadata.json has an invalid basePath");
}
const product = metadata.id;
const manifestPath = path.join(root, "release-manifest.json");
const manifestHash = crypto.createHash("sha256").update(fs.readFileSync(manifestPath)).digest("hex");

function json(response, status, value) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  response.end(`${JSON.stringify(value)}\n`);
}
function safeFile(urlPath) {
  const decoded = decodeURIComponent(urlPath);
  const candidate = path.resolve(publicRoot, `.${decoded}`);
  return candidate.startsWith(`${publicRoot}${path.sep}`) || candidate === publicRoot ? candidate : null;
}
function contentType(filename) {
  return ({ ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg", ".woff2": "font/woff2" })[path.extname(filename).toLowerCase()] || "application/octet-stream";
}
async function probe(url, required) {
  try {
    if (new URL(url).origin !== apiOrigin) throw new Error("readiness probe must use configured API origin");
    const response = await fetch(url, { signal: AbortSignal.timeout(3000), redirect: "error",
      headers: readinessToken ? { authorization: `Bearer ${readinessToken}` } : {} });
    return { name: required.name, required: true, expectedStatus: required.expectedStatus, status: response.status,
      passed: response.status === required.expectedStatus };
  } catch {
    return { name: required.name, required: true, expectedStatus: required.expectedStatus, status: null, passed: false };
  }
}
async function readiness() {
  if (!apiUrl) return { state: "STAGED", ready: false, reason: "shared_api_not_configured", product, probes: [] };
  const probes = Array.isArray(metadata.readinessProbes) ? metadata.readinessProbes : [];
  const results = await Promise.all(probes.map(item => {
    if (!item || typeof item.path !== "string" || !/^\/(?!\/)/.test(item.path)) throw new Error("invalid readiness probe");
    const target = new URL(item.path, apiUrl);
    if (target.origin !== apiOrigin) throw new Error("readiness probe origin is not configured API origin");
    return probe(target.toString(), item);
  }));
  return { state: results.every(item => item.passed) ? "READY" : "NOT_READY",
    ready: results.every(item => item.passed), product, probes: results };
}
function proxy(request, response) {
  const upstream = new URL(request.url, apiUrl);
  const client = upstream.protocol === "https:" ? https : http;
  const headers = { ...request.headers, host: upstream.host };
  const forwarded = client.request(upstream, { method: request.method, headers }, upstreamResponse => {
    response.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
    upstreamResponse.pipe(response);
  });
  forwarded.once("error", () => { if (!response.headersSent) json(response, 503, { error: "shared_api_unavailable" }); });
  request.pipe(forwarded);
}

http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url || "/", "http://loopback.invalid");
  if (requestUrl.pathname === "/__gp/health") {
    return json(response, 200, { status: "healthy", product, version: metadata.version, basePath, manifestSha256: manifestHash,
      staticAssets: true });
  }
  if (requestUrl.pathname === "/__gp/readiness") return json(response, 200, await readiness());
  if (proxyEnabled && requestUrl.pathname.startsWith(`${basePath}api/`)) return proxy(request, response);
  if (!requestUrl.pathname.startsWith(basePath)) return json(response, 404, { error: "not_found" });
  const relative = requestUrl.pathname.slice(basePath.length - 1);
  let filename = safeFile(relative);
  if (!filename || !fs.existsSync(filename) || !fs.statSync(filename).isFile()) filename = path.join(publicRoot, "index.html");
  response.writeHead(200, { "content-type": contentType(filename), "x-content-type-options": "nosniff" });
  fs.createReadStream(filename).pipe(response);
}).listen(port, host, () => {
  // This line intentionally contains only public identity/configuration.
  process.stdout.write(`GP_PRODUCT_RUNTIME product=${product} host=${host} port=${port} base=${basePath}\n`);
});