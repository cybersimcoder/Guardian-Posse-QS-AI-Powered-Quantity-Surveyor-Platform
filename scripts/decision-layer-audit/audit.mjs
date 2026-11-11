import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { SourceGraph, normalize, matches } from "./source-graph.mjs";
import { render } from "./render.mjs";
import { csvCell } from "./render.mjs";

const root = path.resolve(process.argv[2] ?? ".");
const output = path.resolve(process.argv[3] ?? ".agents/outputs/decision-layer-audit/coverage");
if (fs.existsSync(output)) throw Error("Refusing occupied output directory; choose a new audit destination");
const graph = new SourceGraph(root);
const app = path.join(root, "artifacts/api-server/src/app.ts");
const backend = graph.backend(app, "", "app");
const endpoints = [...new Map(backend.endpoints.map(e => [JSON.stringify([e.path, e.method, e.file, e.line]), e])).values()];
const products = [], rows = [], analysis = new Map(), backendAnalysis = new Map();
const scan = target => {
  if (!target) return { apis: [], signals: [], unresolved: [], files: [] };
  const key = target.file + "#" + target.symbol;
  if (!analysis.has(key)) analysis.set(key, graph.analyze(target));
  return analysis.get(key);
};
const engineFor = endpoint => {
  const key = endpoint.file + ":" + endpoint.line;
  if (!backendAnalysis.has(key)) {
    const signals = [], files = new Set();
    endpoint.nodes.forEach((node, i) => {
      const a = graph.analyze({ file: endpoint.file, symbol: "handler:" + endpoint.line + ":" + i, node });
      signals.push(...a.signals); a.files.forEach(f => files.add(f));
    });
    backendAnalysis.set(key, { signals: [...new Map(signals.map(s => [JSON.stringify(s), s])).values()], files: [...files] });
  }
  return backendAnalysis.get(key);
};
for (const [packageName, entry] of graph.packages) {
  if (!graph.rel(entry.dir).startsWith("artifacts/") || !fs.existsSync(path.join(entry.dir, "src/App.tsx"))) continue;
  const artifact = path.basename(entry.dir), front = graph.frontend(entry.dir);
  const toml = path.join(entry.dir, "artifact.toml");
  const metadata = fs.existsSync(toml) ? graph.raw(toml) : "";
  const title = /^title\s*=\s*"([^"]+)"/m.exec(metadata)?.[1] ?? artifact;
  const config = graph.candidate(path.join(entry.dir, "vite.config"));
  let base = "/" + artifact;
  if (config) {
    const text = graph.file(config).text;
    const match = /base:\s*["']([^"']+)/.exec(text);
    if (match) base = match[1].replace(/\/$/, "");
  }
  if (artifact === "guardian-qs") base = "";
  else if (artifact === "guardianposse-grid") base = "/guardianposse-grid";
  else if (artifact === "kojie-talent-scout") base = "/talent-scout";
  products.push({ artifact, package: packageName, title, base, registeredMetadata: Boolean(metadata),
    routeDeclarations: front.routes.length, navigationDeclarations: front.menus.length, scannedSourceFiles: front.files.length });
  const entries = [
    ...front.routes.map(r => ({ ...r, label: r.component || r.route || "dynamic route", declaration: "route" })),
    ...front.menus,
  ];
  for (const nav of entries) {
    let target = nav.target, resolution = nav.target ? "direct" : null;
    if (nav.route && /^https?:|^mailto:|^tel:|^#/.test(nav.route)) {
      const contact = /^(mailto|tel):/.exec(nav.route);
      const safeNav = contact ? { ...nav, route: contact[1] + ":[contact omitted]", label: "Contact reference" } : nav;
      rows.push({ artifact, title, ...safeNav, target: undefined, status: "REFERENCE_OR_EXTERNAL",
        kind: "reference", apiCalls: [], engineSignals: [], unresolved: [], files: [] }); continue;
    }
    let local = nav.route;
    if (local && base && (local === base || local.startsWith(base + "/"))) local = local.slice(base.length) || "/";
    if (!target && local) {
      const calcCandidates = artifact === "guardian-qs" && local.startsWith("/calc/")
        ? front.routes.filter(r => r.source.endsWith("/routes/calcRoutes.tsx") && r.route && matches(r.route, local.slice(5))) : [];
      const candidates = calcCandidates.length ? calcCandidates : front.routes.filter(r => r.route && matches(r.route, local));
      const exact = candidates.find(r => normalize(r.route) === normalize(calcCandidates.length ? local.slice(5) : local));
      const resolved = exact ?? candidates[0];
      if (resolved) { target = resolved.target; resolution = resolved.target ? (calcCandidates.length ? "calculator-alias" : "local-route") : "component-unresolved"; }
      if (!resolved && artifact === "guardian-qs" && local.startsWith("/calc/")) {
        const calc = front.routes.find(r => r.source.endsWith("/routes/calcRoutes.tsx") && r.route && matches(r.route, local.slice(5)));
        if (calc) { target = calc.target; resolution = target ? "calculator-alias" : "component-unresolved"; }
      }
    }
    if (!target && local) {
      const other = products.find(p => p.artifact !== artifact && p.base && (local === p.base || local.startsWith(p.base + "/")));
      if (other) resolution = "cross-product-review";
    }
    const detail = scan(target);
    const calls = detail.apis.map(call => {
      if (call.external) return { ...call, state: "external-provider-not-tested", handlers: [] };
      let found = endpoints.filter(e => matches(e.path, call.url) && (e.method === call.method || e.method === "ALL" || call.method === "UNKNOWN"));
      let prefix = "exact";
      if (!found.length && !call.url.startsWith("/api/")) {
        found = endpoints.filter(e => matches(e.path, "/api" + call.url) && (e.method === call.method || e.method === "ALL" || call.method === "UNKNOWN"));
        if (found.length) prefix = "inferred-api-prefix-needs-review";
      }
      return { ...call, state: found.length ? (prefix === "exact" && call.method !== "UNKNOWN" ? "handler-found" : "partial") : "handler-not-resolved",
        prefix, handlers: found.map(e => ({ source: graph.rel(e.file), line: e.line, method: e.method, path: e.path,
          protection: e.mountChain.some(m => /protected/i.test(m.router)) ? "protected-mount-chain" : "handler-or-global-auth-needs-review",
          signals: engineFor(e).signals })) };
    });
    const signals = [...detail.signals, ...calls.flatMap(c => c.handlers.flatMap(h => h.signals))];
    const engineSignals = [...new Map(signals.map(s => [JSON.stringify(s), s])).values()];
    const status = !target ? (resolution === "cross-product-review" ? "CROSS_PRODUCT_REVIEW" : "PAGE_NOT_RESOLVED")
      : calls.some(c => c.state === "handler-not-resolved") ? "API_REVIEW_REQUIRED"
      : detail.unresolved.length || calls.some(c => c.state !== "handler-found") ? "PARTIAL_STATIC_TRACE"
      : "STATIC_TRACE_RESOLVED";
    const layerSet = new Set(engineSignals.map(s => s.layer));
    const kind = layerSet.has("policy") ? "governance-or-action"
      : layerSet.has("intelligence") ? "intelligence"
      : layerSet.has("calculation") || layerSet.has("arithmetic") ? "calculation-signal"
      : layerSet.has("integrity") ? "evidence-integrity"
      : calls.length ? "records-or-evidence-view"
      : "presentation-or-local-helper";
    rows.push({ artifact, title, label: nav.label, route: nav.route, declaration: nav.declaration,
      source: nav.source, line: nav.line, component: nav.component ?? target?.symbol ?? null,
      componentSource: target ? graph.rel(target.file) : null, resolution, status, kind,
      apiCalls: calls, engineSignals, unresolved: detail.unresolved, files: detail.files,
      execution: "NOT_INVOKED", liveAcceptance: "NOT_VERIFIED" });
  }
}
// Cross-product references are resolved after all packages have been inventoried.
for (const row of rows.filter(r => r.status === "PAGE_NOT_RESOLVED")) {
  const other = products.find(p => p.artifact !== row.artifact && p.base && row.route &&
    (row.route === p.base || row.route.startsWith(p.base + "/")));
  if (other) { row.status = "CROSS_PRODUCT_REVIEW"; row.resolution = "cross-product-review"; }
}
const tally = key => rows.reduce((counts, row) => ({ ...counts, [row[key]]: (counts[row[key]] ?? 0) + 1 }), {});
graph.verifyUnchanged();
const report = {
  schema: "gp.menu-engine-source-audit.v1", createdAt: new Date().toISOString(),
  sourceOnly: true, productionReady: false, execution: "NOT_INVOKED",
  methodology: [
    "AST inventory of frontend route, link, labelled navigation object and TabsTrigger declarations.",
    "Symbol-scoped import/helper traversal; generated query hooks followed only by referenced symbols.",
    "Express app/router mounting and HTTP method/path matching; no HTTP requests or service starts.",
    "Engine signals are named runtime calls reachable in source, not proof of execution or authorization.",
    "Conditional menus, dynamic wrappers, base-prefix inference, opaque factories and global middleware require review.",
    "Tabs are traced at containing-component scope and can inherit other tabs' capabilities.",
    "State-navigation calls are declarations, not necessarily visible clickable menus. Dynamic declarations stay unresolved.",
    "Arithmetic operators are calculation signals only; they can also be counters/layout arithmetic rather than decision mathematics.",
    "Repeated declarations are retained: row counts are not unique rendered menus or unique workflows.",
    "Local-helper classification is not a standard-validity determination. No engine call is needed for a static product/reference page.",
    "AST matcher supports direct Router/express declarations and literal mounts; unresolved dynamic mounts are not live failures.",
  ],
  summary: { products: products.length, declarations: rows.length, backendHandlers: endpoints.length,
    routersVisited: backend.routersVisited, sourceFilesHashed: graph.inventory().length, statuses: tally("status"), kinds: tally("kind") },
  products, rows, unresolvedBackend: backend.unresolved, sourceInventory: graph.inventory(),
};
const traces = {};
const compactRows = report.rows.map(row => {
  const { apiCalls, engineSignals, unresolved, files, ...declaration } = row;
  const trace = { apiCalls, engineSignals, unresolved, files };
  const id = createHash("sha256").update(JSON.stringify(trace)).digest("hex");
  traces[id] ??= trace;
  return { ...declaration, traceId: id };
});
const compact = { ...report, schema: "gp.menu-engine-source-audit.v2", rows: compactRows, traces,
  traceEncoding: "Each row.traceId indexes traces; trace IDs hash serialized audit data, not signed release evidence." };
fs.mkdirSync(output, { recursive: true, mode: 0o700 });
fs.writeFileSync(path.join(output, "coverage.json"), JSON.stringify(compact, null, 2) + "\n", { flag: "wx", mode: 0o600 });
fs.writeFileSync(path.join(output, "coverage.html"), render(report), { flag: "wx", mode: 0o600 });
const columns = ["Product", "Declaration", "Menu/route", "Path", "Coverage", "Kind", "Page source", "Declaration source",
  "Engine layers", "API targets", "Unresolved trace count", "Live acceptance"];
const spreadsheet = [columns, ...report.rows.map(row => [row.title, row.declaration, row.label, row.route, row.status,
  row.kind, row.componentSource, row.source + ":" + row.line, [...new Set(row.engineSignals.map(s => s.layer))].join("; "),
  [...new Set(row.apiCalls.map(c => c.method + " " + c.url + " [" + c.state + "]"))].join("; "),
  row.unresolved.length, "NOT_VERIFIED"])].map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
fs.writeFileSync(path.join(output, "coverage.csv"), spreadsheet, { flag: "wx", mode: 0o600 });
console.log(JSON.stringify({ output, ...report.summary }, null, 2));
