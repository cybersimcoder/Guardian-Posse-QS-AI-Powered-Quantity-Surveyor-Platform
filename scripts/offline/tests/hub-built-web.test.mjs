import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { createBuiltWebServer } from "../hub-built-web.mjs";

const script = fileURLToPath(new URL("../hub-built-web.mjs", import.meta.url));
const listen = server => new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
function request(port, url, { method = "GET", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: "127.0.0.1", port, path: url, method, headers }, res => {
      const chunks = [];
      res.on("data", b => chunks.push(b));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject); req.end(body);
  });
}
async function fixture(t, basePath = "/") {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-built-web-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (name, content) => {
    const p = path.join(root, name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, content);
  };
  put("index.html", "<!doctype html><h1>Compiled application</h1>");
  put("assets/app.js", "globalThis.COMPILED=true;");
  put("assets/a b.txt", "encoded asset");
  put("brown-federal-demo/index.html", "<h1>Separate compiled document</h1>");
  put(".env", "SYNTHETIC_PRIVATE_VALUE");
  const observed = [];
  const api = http.createServer((req, res) => {
    req.on("error", () => {});
    const chunks = []; req.on("data", b => chunks.push(b));
    req.on("end", () => {
      observed.push({ url: req.url, method: req.method, headers: req.headers, body: Buffer.concat(chunks).toString() });
      if (req.url === "/api/disconnect") { req.socket.destroy(); return; }
      res.writeHead(req.url.startsWith("/api/deny") ? 403 : 200,
        { "content-type": "application/json", "set-cookie": ["session=SYNTHETIC; HttpOnly; SameSite=Strict"] });
      res.end(JSON.stringify({ observed: observed.length }));
    });
  });
  const apiPort = await listen(api), web = createBuiltWebServer({ root, basePath, apiPort });
  const webPort = await listen(web);
  t.after(() => { web.closeAllConnections(); web.close(); api.closeAllConnections(); api.close(); });
  return { root, put, apiPort, webPort, observed, web, api };
}

test("serves exact built bytes, MIME and HEAD without loading package code", async t => {
  const f = await fixture(t);
  f.put("package.json", JSON.stringify({ scripts: { start: "SHOULD_NOT_EXECUTE" } }));
  const result = await request(f.webPort, "/assets/app.js");
  assert.equal(result.status, 200); assert.equal(result.body.toString(), "globalThis.COMPILED=true;");
  assert.match(result.headers["content-type"], /javascript/);
  assert.equal(result.headers["x-content-type-options"], "nosniff");
  assert.equal(result.headers["cache-control"], "no-store");
  const head = await request(f.webPort, "/assets/app.js", { method: "HEAD" });
  assert.equal(head.body.length, 0); assert.equal(head.headers["content-length"], String(result.body.length));
  assert.equal((await request(f.webPort, "/assets/a%20b.txt")).body.toString(), "encoded asset");
});
test("SPA fallback is HTML-only and does not turn missing assets or API into HTML", async t => {
  const f = await fixture(t);
  assert.match((await request(f.webPort, "/records/deep", { headers: { accept: "text/html" } })).body.toString(), /Compiled application/);
  assert.equal((await request(f.webPort, "/missing.js", { headers: { accept: "text/html" } })).status, 404);
  assert.equal((await request(f.webPort, "/records/deep")).status, 404);
  assert.equal((await request(f.webPort, "/api/deny", { headers: { accept: "text/html" } })).status, 403);
  assert.match((await request(f.webPort, "/brown-federal-demo")).body.toString(), /Separate compiled document/);
});
test("sibling base routing, redirect query and out-of-base paths remain separate", async t => {
  const f = await fixture(t, "/guardianposse-grid/");
  const redirect = await request(f.webPort, "/guardianposse-grid?view=1");
  assert.equal(redirect.status, 308); assert.equal(redirect.headers.location, "/guardianposse-grid/?view=1");
  assert.equal((await request(f.webPort, "/guardianposse-grid/assets/app.js")).status, 200);
  assert.equal((await request(f.webPort, "/assets/app.js")).status, 404);
  assert.equal((await request(f.webPort, "/guardianposse-grid/records", { headers: { accept: "text/html" } })).status, 200);
});
test("forwards auth, exact bodies, encoded API arguments, query and status without inventing identity", async t => {
  const f = await fixture(t);
  const result = await request(f.webPort, "/api-server/api/files/a%20b?x=%2F", {
    method: "POST", body: "exact payload",
    headers: { authorization: "Bearer SYNTHETIC", cookie: "route=SYNTHETIC", "idempotency-key": "SYNTHETIC_OPERATION",
      "content-type": "application/octet-stream", origin: "http://localhost:5173" },
  });
  assert.equal(result.status, 200); assert.ok(result.headers["set-cookie"]);
  assert.equal(f.observed[0].url, "/api/files/a%20b?x=%2F");
  assert.equal(f.observed[0].body, "exact payload");
  assert.equal(f.observed[0].headers.authorization, "Bearer SYNTHETIC");
  assert.equal(f.observed[0].headers.cookie, "route=SYNTHETIC");
  assert.equal(f.observed[0].headers["idempotency-key"], "SYNTHETIC_OPERATION");
  assert.equal(f.observed[0].headers["x-forwarded-for"], undefined);
  await request(f.webPort, "/api/deny");
  assert.equal(f.observed[1].headers.authorization, undefined);
});
test("forwarding evidence cannot be erased to manufacture local-operator authority", async t => {
  const f = await fixture(t);
  for (const name of ["forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip"]) {
    const result = await request(f.webPort, "/api/platform/local-operator", {
      method: "POST", headers: { [name]: "SYNTHETIC_PROXY_VALUE", connection: name,
        origin: "http://localhost:5173", "x-gp-local-operator": "1" },
    });
    assert.equal(result.status, 403);
  }
  assert.equal(f.observed.length, 0);
});
test("upstream lost response is explicit, not retried and never converted to SPA success", async t => {
  const f = await fixture(t);
  const result = await request(f.webPort, "/api/disconnect", { method: "POST", body: "once" });
  assert.equal(result.status, 502); assert.match(result.body.toString(), /outcome not confirmed/);
  assert.equal(f.observed.length, 1);
});
test("an aborted streamed upload does not crash the server or replay the request", { timeout: 5000 }, async t => {
  const f = await fixture(t), incoming = once(f.api, "request");
  let attempts = 0; f.api.on("request", () => attempts++);
  const client = http.request({ hostname: "127.0.0.1", port: f.webPort, path: "/api/upload", method: "POST" });
  client.on("error", () => {}); client.write("partial body");
  const [upstream] = await incoming, aborted = once(upstream, "aborted");
  client.destroy(); await aborted;
  assert.equal(f.observed.length, 0);
  assert.equal((await request(f.webPort, "/")).status, 200);
  assert.equal(attempts, 1);
});
test("rejects traversal, dotfiles, linked files and untrusted Host headers", async t => {
  const f = await fixture(t);
  fs.symlinkSync(path.join(f.root, ".env"), path.join(f.root, "public.txt"));
  fs.symlinkSync(f.root, path.join(f.root, "linked"));
  for (const url of ["/.env", "/assets/../.env", "/%2e%2e/.env", "/%5c.env", "/bad%zz",
    "/node_modules/anything", "/public.txt", "/linked/.env", "//outside.example/api", "/%61pi/deny"]) {
    const result = await request(f.webPort, url);
    assert.ok(result.status >= 400, url); assert.doesNotMatch(result.body.toString(), /SYNTHETIC_PRIVATE_VALUE/);
  }
  assert.equal((await request(f.webPort, "/", { headers: { host: "untrusted.example" } })).status, 403);
  assert.equal((await request(f.webPort, "/assets/app.js", { method: "DELETE" })).status, 405);
});
test("configuration refuses missing entry, unsafe base and API port", async t => {
  const f = await fixture(t);
  for (const overrides of [{ basePath: "//outside/" }, { basePath: "/../" }, { apiPort: 0 }, { apiPort: 65536 }])
    assert.throws(() => createBuiltWebServer({ root: f.root, basePath: "/", apiPort: f.apiPort, ...overrides }));
  fs.unlinkSync(path.join(f.root, "index.html"));
  assert.throws(() => createBuiltWebServer({ root: f.root, basePath: "/", apiPort: f.apiPort }), /ENTRY_REQUIRED/);
});
test("real CLI runs with no package manager or inherited application environment", async t => {
  const f = await fixture(t);
  const probe = http.createServer(); const selected = await listen(probe); await new Promise(r => probe.close(r));
  const child = spawn(process.execPath, [script, "--root", f.root, "--base", "/", "--port", String(selected),
    "--api-port", String(f.apiPort)], { env: { PATH: "/no-tools", HOME: f.root }, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => child.kill());
  await Promise.race([once(child.stdout, "data"), once(child, "exit").then(() => assert.fail("CLI exited before listening"))]);
  assert.equal((await request(selected, "/")).status, 200);
  child.kill("SIGTERM"); const [code] = await once(child, "exit"); assert.equal(code, 0);
});
test("CLI rejects identical ports, unexpected options and duplicates without echoing private arguments", async t => {
  const f = await fixture(t);
  const args = ["--root", f.root, "--base", "/", "--port", "12000", "--api-port", "12000"];
  for (const extra of [[], ["--host", "SYNTHETIC_PRIVATE_VALUE"], ["--root", "SYNTHETIC_PRIVATE_VALUE"]]) {
    const result = spawnSync(process.execPath, [script, ...args, ...extra], { env: {}, encoding: "utf8", timeout: 5000 });
    assert.equal(result.status, 1); assert.doesNotMatch(result.stderr, /SYNTHETIC_PRIVATE_VALUE/);
  }
});
