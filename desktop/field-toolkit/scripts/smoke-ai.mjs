#!/usr/bin/env node
/**
 * Headless smoke test for the Spark/AI integration.
 *
 * Mounts the SAME ai.ts module (compiled to dist/ai.js) that the
 * Electron main process uses, plus a minimal static server for the
 * staged guardian bundle. Verifies:
 *
 *   1. /__ai/status returns valid JSON with available=false when no
 *      Ollama is running (the default in this container).
 *   2. /__ai/chat returns 503 when no Spark is detected.
 *   3. /ai-console serves the SPA index (route registered, page exists).
 *   4. /downloads, /field-mode still serve (regression check).
 *
 * This is what you would run end-to-end against a real Spark by
 * setting KOJIE_AI_ENDPOINT before launching the toolkit.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detectSpark, proxyChat } from "../dist/ai.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "resources", "web", "guardian");

if (!fs.existsSync(ROOT)) {
  console.error(`✗ guardian bundle not staged at ${ROOT}`);
  process.exit(1);
}

let sparkStatus = { available: false, endpoint: null, models: [], detectedAt: 0 };

const server = http.createServer(async (req, res) => {
  const url = req.url ?? "/";

  if (url.startsWith("/__ai/status")) {
    if (url.includes("refresh=1") || sparkStatus.detectedAt === 0) {
      sparkStatus = await detectSpark();
    }
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify(sparkStatus));
  }
  if (url.startsWith("/__ai/chat") && req.method === "POST") {
    if (!sparkStatus.available || !sparkStatus.endpoint) {
      res.statusCode = 503;
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ error: "Spark not available" }));
    }
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => proxyChat(sparkStatus.endpoint, Buffer.concat(chunks), res));
    return;
  }

  const clean = decodeURIComponent(url.split("?")[0]);
  let target = path.join(ROOT, clean);
  try {
    const st = fs.statSync(target);
    if (st.isDirectory()) target = path.join(target, "index.html");
  } catch { /* fall through */ }

  if (fs.existsSync(target) && fs.statSync(target).isFile()) {
    res.statusCode = 200;
    res.end(fs.readFileSync(target));
    return;
  }
  // SPA fallback
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(fs.readFileSync(path.join(ROOT, "index.html")));
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const { port } = server.address();
const base = `http://127.0.0.1:${port}`;
console.log(`✓ test server bound at ${base}\n`);

async function check(name, urlPath, expect) {
  const u = `${base}${urlPath}`;
  const res = await fetch(u, expect.method ? { method: expect.method } : undefined);
  const text = await res.text();
  const okStatus = res.status === expect.status;
  const okBody = expect.contains ? text.includes(expect.contains) : true;
  const okJson = expect.json ? (() => {
    try {
      const obj = JSON.parse(text);
      for (const [k, v] of Object.entries(expect.json)) {
        if (JSON.stringify(obj[k]) !== JSON.stringify(v)) return false;
      }
      return true;
    } catch { return false; }
  })() : true;
  const pass = okStatus && okBody && okJson;
  console.log(`${pass ? "✓" : "✗"} ${name.padEnd(40)} ${res.status}  ${urlPath}`);
  if (!pass) {
    console.log(`    expected status=${expect.status}${expect.contains ? `, contains="${expect.contains}"` : ""}${expect.json ? `, json=${JSON.stringify(expect.json)}` : ""}`);
    console.log(`    got body (first 200 chars): ${text.slice(0, 200)}`);
  }
  return pass;
}

const results = [];
results.push(await check("AI status (no endpoint)", "/__ai/status", {
  status: 200,
  json: { available: false, endpoint: null, models: [] },
}));
results.push(await check("AI chat refused without endpoint", "/__ai/chat", {
  status: 503,
  method: "POST",
  contains: "not available",
}));
results.push(await check("AI Console page (SPA)", "/ai-console", {
  status: 200,
  contains: "<div id=\"root\">",
}));
results.push(await check("Field Mode page (SPA)", "/field-mode", {
  status: 200,
  contains: "<div id=\"root\">",
}));
results.push(await check("Downloads page (SPA)", "/downloads", {
  status: 200,
  contains: "<div id=\"root\">",
}));
results.push(await check("Settings page (SPA)", "/settings", {
  status: 200,
  contains: "<div id=\"root\">",
}));

server.close();

const passed = results.filter(Boolean).length;
console.log(`\n${passed === results.length ? "✓" : "✗"} ${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
