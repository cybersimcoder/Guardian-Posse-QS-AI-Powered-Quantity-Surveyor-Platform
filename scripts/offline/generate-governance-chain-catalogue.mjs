/** Source-route inventory only. Never queries a ledger or grants admission. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUTPUT = "artifacts/guardian-qs/src/data/governance-chain-catalogue.json";
const APPS = [
  ["guardian-qs", ""], ["guardianposse-grid", "/guardianposse-grid"],
  ["guardian-crm", "/guardian-crm"], ["verified-legal-ai", "/verified-legal-ai"],
  ["ai-governance-evidence", "/ai-governance-evidence"], ["kojie-tools", "/kojie-tools"],
  ["kojie-talent-scout", "/talent-scout"], ["lsoa-desktop-agent", "/lsoa-desktop-agent"],
  ["forward-plan-engine", "/forward-plan-engine"], ["sovereign-wl-composer", "/sovereign-wl-composer"],
];
const CORE = new Set(["HubGovernance", "KojieHub", "GpRtosAiSovereignty",
  "VeriGateSovereignBridge", "SpiderclawAgentHub", "Pcm4SovereigntyStack",
  "NucleusKissSuite", "LsoaDashboard", "AIGoverner", "GovrndCouncilHub"]);
const OMIT = new Set(["/governance-chains", "/verigate-admission"]);
const APP_LABELS = { "guardian-qs": "Guardian QS", "guardianposse-grid": "Guardian Posse PCM^RTOS",
  "guardian-crm": "Guardian CRM", "verified-legal-ai": "Verified Legal AI",
  "ai-governance-evidence": "AI Governance Evidence", "kojie-tools": "Kojie Nuclear Tools",
  "kojie-talent-scout": "Talent Scout", "lsoa-desktop-agent": "Sovereign Desktop Agent",
  "forward-plan-engine": "Forward Plan Engine", "sovereign-wl-composer": "Sovereign WL Composer" };
const LABELS = { AIGoverner: "AI Governor", GovrndCouncilHub: "Governance Council",
  GpRtosAiSovereignty: "GP_RTOS AI", VeriGateSovereignBridge: "VeriGate Receipt Bridge",
  NucleusKissSuite: "Nucleus Suite", LsoaDashboard: "LSOA Dashboard",
  SpiderclawAgentHub: "SpiderClaw Agent Hub" };
function walk(node, visit) { visit(node); ts.forEachChild(node, n => walk(n, visit)); }
export function sourceRoutes(text) {
  const ast = ts.createSourceFile("App.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const imports = new Map(), routes = [];
  walk(ast, n => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      const spec = n.moduleSpecifier.text;
      if (n.importClause?.name) imports.set(n.importClause.name.text, spec);
      const bindings = n.importClause?.namedBindings;
      if (bindings && ts.isNamedImports(bindings))
        for (const e of bindings.elements) imports.set(e.name.text, spec);
    }
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
      const specs = [];
      walk(n.initializer, c => {
        if (ts.isCallExpression(c) && c.expression.kind === ts.SyntaxKind.ImportKeyword &&
            c.arguments.length === 1 && ts.isStringLiteral(c.arguments[0])) specs.push(c.arguments[0].text);
      });
      if (specs.length === 1) imports.set(n.name.text, specs[0]);
    }
    if (!ts.isJsxSelfClosingElement(n) && !ts.isJsxOpeningElement(n)) return;
    if (n.tagName.getText(ast) !== "Route") return;
    let route, component;
    for (const a of n.attributes.properties) if (ts.isJsxAttribute(a)) {
      const init = a.initializer;
      if (a.name.text === "path") {
        if (init && ts.isStringLiteral(init)) route = init.text;
        else if (init && ts.isJsxExpression(init) && init.expression && ts.isStringLiteral(init.expression))
          route = init.expression.text;
      }
      if (a.name.text === "component" && init && ts.isJsxExpression(init) &&
          init.expression && ts.isIdentifier(init.expression)) component = init.expression.text;
    }
    if (route && component && imports.has(component)) routes.push({ path: route, component, module: imports.get(component) });
  });
  return routes;
}
function label(component) {
  return LABELS[component] ?? component.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2").replace(/^Atombeam/i, "Guardian Posse");
}
function category(component) {
  if (/VeriGate|Verifier|LegalVerify/i.test(component)) return "verigate";
  if (/Nucleus|Rtos|Pcm|Spiderclaw|Lsoa|KojieHub/i.test(component)) return "runtime";
  if (/Govern|Council|Audit|Evidence|Attest|Integrity/i.test(component)) return "governance";
  return "domain";
}
export function buildCatalogue(root = ROOT) {
  const entries = [], unresolved = [], contextRoutes = [];
  for (const [artifact, prefix] of APPS) {
    const src = `artifacts/${artifact}/src`, app = `${src}/App.tsx`;
    if (!fs.existsSync(path.join(root, app))) { unresolved.push(app); continue; }
    const grouped = new Map();
    for (const r of sourceRoutes(fs.readFileSync(path.join(root, app), "utf8"))) {
      if (OMIT.has(r.path)) continue;
      const relative = r.module.startsWith("@/") ? path.join(src, r.module.slice(2)) :
        r.module.startsWith(".") ? path.join(src, r.module) : null;
      if (!relative) continue;
      const source = [relative + ".tsx", relative + ".ts", path.join(relative, "index.tsx")]
        .find(p => fs.existsSync(path.join(root, p)));
      if (!source) { unresolved.push(`${app}:${r.component}`); continue; }
      const text = fs.readFileSync(path.join(root, source), "utf8");
      if (!/crta/i.test(text) && !CORE.has(r.component)) continue;
      const id = `${artifact}:${r.component}`;
      const e = grouped.get(id) ?? { id,
        name: prefix ? `${label(r.component)} — ${APP_LABELS[artifact]}` : label(r.component), path: "", aliases: [],
        routeTemplates: [], component: r.component, source: source.replaceAll(path.sep, "/"),
        category: category(r.component), evidenceBasis: "source-reference",
        external: !!prefix, requiresContext: false };
      const full = `${prefix}${r.path}`;
      if (/[:*]/.test(r.path)) {
        e.routeTemplates.push(full); contextRoutes.push(full);
      } else if (!e.path) e.path = full;
      else if (e.path !== full) e.aliases.push(full);
      grouped.set(id, e);
    }
    for (const e of grouped.values()) {
      if (!e.path) {
        // The existing QS dashboard lists projects; /projects is not a registered route.
        if (!prefix && e.routeTemplates.every(r => r.startsWith("/projects/:"))) {
          e.path = "/dashboard"; e.requiresContext = true;
        } else { unresolved.push(...e.routeTemplates); continue; }
      }
      // These retained Kojie implementations are now operated from the Hub.
      // Preserve their identity/source and legacy aliases, not stale launch URLs.
      const hubPiPaths = {
        PentestPi: "/pentest-pi", PentestHub: "/pentest-hub",
        PiEnclave: "/pi-enclave", PiCalculatorBridge: "/pi-calculator-bridge",
        PcapAnalyzer: "/pcap-analyzer",
      };
      if (artifact === "kojie-tools" && hubPiPaths[e.component]) {
        const destination = hubPiPaths[e.component];
        const hubRoutes = sourceRoutes(fs.readFileSync(path.join(root, "artifacts/guardian-qs/src/App.tsx"), "utf8"));
        if (!hubRoutes.some(route => route.path === destination)) throw new Error(`Hub Pi route missing: ${destination}`);
        e.aliases = [...new Set([e.path, ...e.aliases])];
        e.path = destination;
        e.external = false;
      }
      entries.push(e);
    }
  }
  entries.sort((a,b) => a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id, "en"));
  return { schema: "gp.governance.navigation.v1", evidenceBasis: "source-route-inventory",
    coverage: "CRTA-referencing directly registered page modules and named core governance views in listed artifacts; not a ledger inventory",
    scannedArtifacts: APPS.map(([dir]) => dir), entries,
    excludedDynamicRoutes: unresolved.filter(r => r.startsWith("/") && /[:*]/.test(r)).length,
    contextRouteTemplates: contextRoutes.length,
    unresolvedSourceReferences: [...new Set(unresolved)].sort() };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const expected = JSON.stringify(buildCatalogue(), null, 2) + "\n";
  if (process.argv.length === 3 && process.argv[2] === "--check") {
    const actual = fs.existsSync(path.join(ROOT, OUTPUT)) ? fs.readFileSync(path.join(ROOT, OUTPUT), "utf8") : "";
    if (actual !== expected) { console.error("Governance navigation catalogue is stale; regenerate it."); process.exitCode = 1; }
    else console.log("Governance navigation catalogue matches its source routes.");
  } else if (process.argv.length === 2) {
    fs.mkdirSync(path.dirname(path.join(ROOT, OUTPUT)), { recursive: true });
    fs.writeFileSync(path.join(ROOT, OUTPUT), expected);
    console.log(`Generated ${JSON.parse(expected).entries.length} source-reference destinations; no live ledger queries.`);
  } else { console.error("Usage: node scripts/offline/generate-governance-chain-catalogue.mjs [--check]"); process.exitCode = 2; }
}
