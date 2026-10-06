import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { SourceGraph, matches, normalize } from "./source-graph.mjs";
import { render, csvCell } from "./render.mjs";
function fixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-menu-audit-"));
  for (const [file, text] of Object.entries(files)) {
    const p = path.join(root, file); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text);
  }
  return { root, graph: new SourceGraph(root), clean: () => fs.rmSync(root, { recursive: true, force: true }) };
}
test("method-safe route matching preserves double API prefixes and query-independent paths", () => {
  assert.equal(normalize("/api-server/api/projects/5?token=hidden"), "/api/projects/5");
  assert.equal(normalize("/api/api/agentic"), "/api/api/agentic");
  assert(matches("/api/projects/:id/evidence", "/api/projects/:dynamic/evidence"));
  assert(!matches("/api/projects/:id", "/api/projects/5/execute"));
});
test("router graph includes app prefix, protected mount and nested prefixes without inventing authority", () => {
  const f = fixture({
    "app.ts": 'import express from "express"; import router from "./index.js"; const app=express(); app.use("/api",router); export default app;',
    "index.ts": 'import {Router} from "express"; import child from "./child.js"; const router=Router(); const protectedRouter=Router(); protectedRouter.use("/gov",child); router.use(protectedRouter); export default router;',
    "child.ts": 'import {Router} from "express"; const router=Router(); router.post("/evaluate",()=>{}); export default router;',
  });
  try {
    const result = f.graph.backend(path.join(f.root, "app.ts"), "", "app");
    assert.equal(result.endpoints.length, 1); assert.equal(result.endpoints[0].path, "/api/gov/evaluate");
    assert.equal(result.endpoints[0].method, "POST");
    assert(result.endpoints[0].mountChain.some(m => m.router === "protectedRouter"));
  } finally { f.clean(); }
});
test("explicitly invoked router factories retain scoped routers and literal local prefixes", () => {
  const f = fixture({
    "index.ts": 'import {Router} from "express"; import child from "./child"; const router=Router();router.use(child);export default router;',
    "child.ts": 'import {Router} from "express"; function create(){const router=Router();const prefix="/platform/hub";router.post(`${prefix}/projects`,()=>{});return router} export default create();',
  });
  try { const a = f.graph.backend(path.join(f.root, "index.ts")); assert.equal(a.endpoints[0].path, "/api/platform/hub/projects"); }
  finally { f.clean(); }
});
test("literal route arrays retain canonical and compatibility paths", () => {
  const f = fixture({ "router.ts": 'import {Router} from "express";const router=Router();router.get(["/iop/spec","/api/iop/spec"],()=>{});export default router;' });
  try { assert.deepEqual(f.graph.backend(path.join(f.root, "router.ts")).endpoints.map(e => e.path), ["/api/iop/spec", "/api/api/iop/spec"]); }
  finally { f.clean(); }
});
test("named imports follow only referenced exports, not unrelated AI or governance barrel siblings", () => {
  const f = fixture({
    "page.tsx": 'import {used} from "./barrel"; export default function Page(){used(); return null}',
    "barrel.ts": 'export {used} from "./used"; export {other} from "./other";',
    "used.ts": 'export function used(){return Math.log(4)}',
    "other.ts": 'export function other(){buildQuadradisicDecision({});fetch("/api/unrelated")}',
  });
  try {
    const result = f.graph.analyze(f.graph.symbol(path.join(f.root, "page.tsx"), "default"));
    assert(result.signals.some(s => s.call === "Math.log"));
    assert(!result.signals.some(s => s.layer === "policy")); assert.equal(result.apis.length, 0);
  } finally { f.clean(); }
});
test("namespace member access does not credit unrelated exported engines", () => {
  const f = fixture({
    "page.tsx": 'import * as helpers from "./helpers";export default function Page(){helpers.local();return null}',
    "helpers.ts": 'export function local(){return Math.log(2)} export function remote(){fetch("/api/unrelated")}',
  });
  try { const a = f.graph.analyze(f.graph.symbol(path.join(f.root, "page.tsx"), "default")); assert.equal(a.apis.length, 0); assert(a.signals.some(s => s.call === "Math.log")); }
  finally { f.clean(); }
});
test("helper-scoped API templates resolve method, dynamic IDs and strip queries", () => {
  const f = fixture({ "page.tsx": 'function load(){return fetch(`${getApiBase()}/api/projects/${id}/evidence?filter=${x}`,{method:"POST"})} export default function Page(){load();return null}' });
  try {
    const result = f.graph.analyze(f.graph.symbol(path.join(f.root, "page.tsx"), "default"));
    assert.equal(result.apis[0].url, "/api/projects/:dynamic/evidence"); assert.equal(result.apis[0].method, "POST");
  } finally { f.clean(); }
});
test("local conditional query suffixes do not fabricate missing endpoint names", () => {
  const f = fixture({ "page.tsx": 'export default function Page(){const suffix=id?`?projectId=${id}`:"";fetch(`/api/actions${suffix}`);return null}' });
  try { const a = f.graph.analyze(f.graph.symbol(path.join(f.root, "page.tsx"), "default")); assert.equal(a.apis[0].url, "/api/actions"); }
  finally { f.clean(); }
});
test("unknown whole-path interpolation cannot match arbitrary backend handlers", () => {
  const f = fixture({ "page.tsx": 'export default function Page(){fetch(`/api/${path}`);return null}' });
  try { const a = f.graph.analyze(f.graph.symbol(path.join(f.root, "page.tsx"), "default")); assert.equal(a.apis.length, 0); assert(a.unresolved.length); }
  finally { f.clean(); }
});
test("dynamic HTTP targets remain unresolved and do not become successful integrations", () => {
  const f = fixture({ "page.tsx": 'export default function Page(){fetch(runtimeTarget(),options); return null}' });
  try { const a = f.graph.analyze(f.graph.symbol(path.join(f.root, "page.tsx"), "default")); assert.equal(a.apis.length, 0); assert(a.unresolved.length); }
  finally { f.clean(); }
});
test("dynamic external ports are unresolved, not a fabricated provider URL or an audit crash", () => {
  const f = fixture({ "page.tsx": 'export default function Page(){fetch(`http://localhost:${port}/api/model`);return null}' });
  try { const a = f.graph.analyze(f.graph.symbol(path.join(f.root, "page.tsx"), "default")); assert.equal(a.apis.length, 0); assert(a.unresolved.some(r => r.reason.includes("authority"))); }
  finally { f.clean(); }
});
test("dynamic links remain in the inventory and state navigation is explicitly classified", () => {
  const f = fixture({ "artifacts/example/src/App.tsx": 'export default function App(){setTab("policy");return <Link href={item.href}>Open</Link>}' });
  try {
    const a = f.graph.frontend(path.join(f.root, "artifacts/example"));
    assert(a.menus.some(r => r.declaration === "dynamic-link"));
    assert(a.menus.some(r => r.declaration === "state-navigation" && r.label === "policy"));
  } finally { f.clean(); }
});
test("source drift fails the snapshot rather than emitting a false stable inventory", () => {
  const f = fixture({ "one.ts": "export const value=1;" });
  try { f.graph.file(path.join(f.root, "one.ts")); fs.writeFileSync(path.join(f.root, "one.ts"), "export const value=2;"); assert.throws(() => f.graph.verifyUnchanged(), /Source changed/); }
  finally { f.clean(); }
});
test("HTML escapes labels and distinguishes source trace from live acceptance", () => {
  const html = render({ createdAt: "test", summary: { products: 0, declarations: 0, backendHandlers: 0, sourceFilesHashed: 0, statuses: {} }, products: [], rows: [], methodology: ["<script>unsafe</script>"] });
  assert(!html.includes("<script>unsafe</script>")); assert(html.includes("&lt;script&gt;unsafe")); assert(html.includes("not a live enforcement certificate"));
});
test("spreadsheet output escapes formula-like labels and quotes", () => {
  assert.equal(csvCell("=1+1"), "\"'=1+1\"");
  assert.equal(csvCell('hello "world"'), '"hello ""world"""');
});
test("complete CLI writes normalized traces and CSV without executing source modules", () => {
  const f = fixture({
    "artifacts/api-server/package.json": '{"name":"@fixture/api"}',
    "artifacts/api-server/src/app.ts": 'import express from "express";const app=express();app.get("/api/decision",()=>{});export default app;throw new Error("must never execute");',
    "artifacts/example/package.json": '{"name":"@fixture/example"}',
    "artifacts/example/artifact.toml": 'title = "Fixture"',
    "artifacts/example/src/App.tsx": 'export default function App(){Math.log(2);fetch("/api/decision");return <a href="/">Home</a>} throw new Error("must never execute");',
  });
  try {
    const out = path.join(f.root, "output");
    execFileSync(process.execPath, [new URL("./audit.mjs", import.meta.url).pathname, f.root, out], { stdio: "pipe" });
    const report = JSON.parse(fs.readFileSync(path.join(out, "coverage.json"), "utf8"));
    assert.equal(report.summary.products, 1); assert.equal(report.rows.length, 2);
    assert(report.rows.every(r => r.status === "STATIC_TRACE_RESOLVED"));
    assert(report.rows.every(r => report.traces[r.traceId].apiCalls[0].state === "handler-found"));
    assert(report.sourceInventory.some(r => r.file.endsWith("artifact.toml")));
    assert(fs.existsSync(path.join(out, "coverage.csv")));
    assert.throws(() => execFileSync(process.execPath, [new URL("./audit.mjs", import.meta.url).pathname, f.root, out], { stdio: "pipe" }));
  } finally { f.clean(); }
});
