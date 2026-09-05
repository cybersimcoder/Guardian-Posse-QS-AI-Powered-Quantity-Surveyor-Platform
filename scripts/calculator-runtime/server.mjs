#!/usr/bin/env node
// Dependency-free runtime for the self-contained Kojie Tools static build.
import http from "node:http";
import https from "node:https";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.env.CALCULATOR_ROOT || path.join(here, "..", "public"));
const mode = process.env.CALCULATOR_MODE || "offline";
const port = Number(process.env.CALCULATOR_PORT || process.env.PORT || 8787);
const maxBody = 1024 * 1024;
const maxResponse = 5 * 1024 * 1024;
const timeoutMs = 10_000;
const inventoryFile = path.join(root, "kojie-tools-calculator-inventory.json");
let projectControls = [];
try {
  const inventory = JSON.parse(fs.readFileSync(inventoryFile, "utf8"));
  projectControls = (inventory.items || [])
    .filter(item => item.categoryKey === "project-controls")
    .map(({ id, route, label }) => ({ id, route, label }));
  if (projectControls.length !== 18) throw new Error(`expected 18 project-controls calculators, found ${projectControls.length}`);
} catch (error) {
  throw new Error(`Calculator Runtime inventory proof is invalid: ${error.message}`);
}
let upstream;
if (!["offline", "online"].includes(mode)) throw new Error("CALCULATOR_MODE must be offline or online");
if (mode === "online") {
  try { upstream = new URL(process.env.CALCULATOR_ONLINE_UPSTREAM || ""); } catch { throw new Error("online mode requires CALCULATOR_ONLINE_UPSTREAM as an HTTPS URL"); }
  if (upstream.protocol !== "https:" || upstream.username || upstream.password) throw new Error("online mode requires a credential-free HTTPS upstream URL");
}
const types = { ".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".css":"text/css; charset=utf-8", ".json":"application/json; charset=utf-8", ".svg":"image/svg+xml", ".png":"image/png", ".jpg":"image/jpeg", ".jpeg":"image/jpeg", ".woff2":"font/woff2", ".ico":"image/x-icon" };
function json(res, code, body) { res.writeHead(code, {"content-type":"application/json; charset=utf-8","cache-control":"no-store"}); res.end(JSON.stringify(body)); }
function safeFile(urlPath) {
  let decoded;
  try { decoded = decodeURIComponent(urlPath); } catch { return null; }
  if (!decoded.startsWith("/") || decoded.includes("\0") || decoded.split("/").includes("..") || decoded.includes("\\")) return null;
  const candidate = path.resolve(root, "." + decoded);
  return candidate.startsWith(root + path.sep) || candidate === root ? candidate : null;
}
function proxy(req, res) {
  let seen = 0, settled = false;
  const headers = {...req.headers};
  for (const name of ["host","connection","proxy-authorization","proxy-authenticate","upgrade","te","trailer","transfer-encoding","keep-alive"]) delete headers[name];
  // Build from an origin-relative parsed request, never from a network-path
  // reference such as //attacker.example.
  const incoming = new URL(req.url, "http://localhost");
  const target = new URL(incoming.pathname + incoming.search, upstream);
  const chunks = [];
  req.on("data", chunk => {
    seen += chunk.length;
    if (seen > maxBody && !settled) {
      settled = true;
      json(res, 413, {error:"request body too large"});
      req.destroy();
    } else if (!settled) chunks.push(chunk);
  });
  req.on("end", () => {
    if (settled) return;
    const outbound = https.request(target, { method:req.method, headers, timeout:timeoutMs }, response => {
      const responseHeaders={...response.headers};
      for (const name of ["connection","proxy-authenticate","upgrade","te","trailer","transfer-encoding","keep-alive"]) delete responseHeaders[name];
      const body=[]; let received=0;
      response.on("data", chunk => {
        received += chunk.length;
        if (received > maxResponse) response.destroy(new Error("upstream response too large"));
        else body.push(chunk);
      });
      response.on("end", () => {
        if (settled) return;
        settled=true;
        res.writeHead(response.statusCode || 502,responseHeaders);
        res.end(Buffer.concat(body));
      });
      response.on("error", () => {
        if (settled) return;
        settled=true;
        if (!res.headersSent) json(res,502,{error:"upstream response failed"}); else res.destroy();
      });
    });
    outbound.on("timeout", () => outbound.destroy(new Error("upstream timeout")));
    outbound.on("error", () => {
      if (settled) return;
      settled=true;
      if (!res.headersSent) json(res,502,{error:"upstream request failed"}); else res.destroy();
    });
    const body=Buffer.concat(chunks);
    if (body.length) outbound.write(body);
    outbound.end();
  });
}
http.createServer((req,res) => {
  const pathname = new URL(req.url, "http://localhost").pathname;
  if (pathname === "/__gp/health") return json(res,200,{status:"ok",service:"calculator-runtime",mode,calculatorSubsets:{projectControls:{count:projectControls.length,items:projectControls}}});
  if (pathname === "/__gp/smoke") return json(res,200,{operation:"add",inputs:[2,3],result:5});
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    if (mode === "offline") return json(res,503,{error:"api unavailable in offline mode"});
    return proxy(req,res);
  }
  const file = safeFile(pathname);
  if (!file) return json(res,400,{error:"invalid path"});
  let chosen = file;
  if (!fs.existsSync(chosen) || !fs.statSync(chosen).isFile()) {
    if (path.extname(pathname)) return json(res,404,{error:"not found"});
    chosen = path.join(root,"index.html");
  }
  fs.readFile(chosen,(err,data) => {
    if (err) return json(res,404,{error:"not found"});
    res.writeHead(200,{"content-type":types[path.extname(chosen).toLowerCase()] || "application/octet-stream","x-content-type-options":"nosniff"});
    res.end(data);
  });
}).listen(port,"127.0.0.1",() => console.log(`calculator-runtime listening on 127.0.0.1:${port}`));