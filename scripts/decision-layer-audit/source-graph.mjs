import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import ts from "typescript";

const extensions = [".ts", ".tsx", ".mjs", ".js"];
const ignored = /(?:^|\/)(?:node_modules|dist|\.git|__tests__|fixtures|generated)(?:\/|$)|\.(?:test|spec)\./;
export function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isSymbolicLink() || ignored.test(file)) return [];
    return entry.isDirectory() ? walk(file) : extensions.includes(path.extname(file)) ? [file] : [];
  });
}
export const visit = (node, fn) => { fn(node); ts.forEachChild(node, child => visit(child, fn)); };
const str = node => node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) ? node.text : null;
const name = node => node?.getText() ?? "";
const sha = text => crypto.createHash("sha256").update(text).digest("hex");
export function normalize(url) {
  return url.replace(/^\/api-server(?=\/api(?:\/|$))/, "").split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
}
export function matches(pattern, actual) {
  const a = normalize(pattern).split("/"), b = normalize(actual).split("/");
  if (a.at(-1) === "*") return b.length >= a.length - 1 && a.slice(0, -1).every((v, i) => v.startsWith(":") || v === b[i] || b[i]?.startsWith(":"));
  return a.length === b.length && a.every((v, i) => v.startsWith(":") || b[i]?.startsWith(":") || v === b[i]);
}
export class SourceGraph {
  constructor(root) {
    this.root = path.resolve(root); this.cache = new Map(); this.packages = new Map(); this.rawInputs = new Map();
    for (const group of ["artifacts", "lib"]) {
      const dir = path.join(this.root, group);
      if (!fs.existsSync(dir)) continue;
      for (const entry of fs.readdirSync(dir)) {
        const p = path.join(dir, entry, "package.json");
        if (fs.existsSync(p)) {
          const pkg = JSON.parse(this.raw(p));
          if (pkg.name) this.packages.set(pkg.name, { dir: path.dirname(p), pkg });
        }
      }
    }
  }
  raw(file) {
    const text = fs.readFileSync(file, "utf8");
    this.rawInputs.set(file, sha(text)); return text;
  }
  rel(file) { return path.relative(this.root, file).replaceAll(path.sep, "/"); }
  candidate(file) {
    for (const p of [file, ...extensions.map(e => file.replace(/\.(?:js|mjs)$/, "") + e), ...extensions.map(e => path.join(file, "index" + e))])
      if (fs.existsSync(p) && fs.lstatSync(p).isFile() && !fs.lstatSync(p).isSymbolicLink()) return p;
    return null;
  }
  resolve(from, spec) {
    if (spec.startsWith(".")) return this.candidate(path.resolve(path.dirname(from), spec));
    if (spec.startsWith("@/")) {
      const rel = this.rel(from).split("/");
      return this.candidate(path.join(this.root, rel[0], rel[1], "src", spec.slice(2)));
    }
    const entry = [...this.packages].find(([key]) => spec === key || spec.startsWith(key + "/"));
    if (!entry) return null;
    const [key, { dir, pkg }] = entry, sub = spec.slice(key.length);
    let exp = pkg.exports?.[sub ? "." + sub : "."] ?? pkg.exports;
    if (typeof exp === "object") exp = exp?.source ?? exp?.import ?? exp?.default;
    const dest = typeof exp === "string" ? this.candidate(path.join(dir, exp)) : null;
    return dest ?? this.candidate(path.join(dir, sub ? "src" + sub : "src/index"));
  }
  file(file) {
    if (this.cache.has(file)) return this.cache.get(file);
    const text = fs.readFileSync(file, "utf8");
    const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true,
      file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const data = { file, text, ast, hash: sha(text), imports: new Map(), declarations: new Map(), routers: [], mounts: [], endpoints: [], bindings: new Map(), factories: new Map() };
    this.cache.set(file, data);
    for (const stmt of ast.statements) {
      if (ts.isImportDeclaration(stmt) && !stmt.importClause?.isTypeOnly) {
        const target = this.resolve(file, stmt.moduleSpecifier.text);
        const clause = stmt.importClause;
        if (clause?.name) data.imports.set(clause.name.text, { target, symbol: "default" });
        if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings))
          for (const binding of clause.namedBindings.elements)
            if (!binding.isTypeOnly) data.imports.set(binding.name.text, { target, symbol: binding.propertyName?.text ?? binding.name.text });
        if (clause?.namedBindings && ts.isNamespaceImport(clause.namedBindings))
          data.imports.set(clause.namedBindings.name.text, { target, symbol: "*" });
      }
      if (ts.isFunctionDeclaration(stmt) && stmt.name) data.declarations.set(stmt.name.text, stmt);
      if (ts.isVariableStatement(stmt)) for (const dec of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(dec.name)) continue;
        data.declarations.set(dec.name.text, dec.initializer);
        if (dec.initializer && /(?:^|\.)(?:Router|express)$/.test(name(dec.initializer.expression))) data.routers.push(dec.name.text);
      }
    }
    const owner = node => {
      for (let p = node.parent; p; p = p.parent)
        if (ts.isFunctionDeclaration(p)) return p.name?.text ?? "anonymous";
      return "";
    };
    const routerKey = (node, receiver) => {
      const scoped = owner(node) + "::" + receiver;
      return data.routers.includes(scoped) ? scoped : receiver;
    };
    visit(ast, node => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
        const entries = data.bindings.get(node.name.text) ?? [];
        let scope = node.parent;
        while (scope && !ts.isBlock(scope) && !ts.isSourceFile(scope)) scope = scope.parent;
        entries.push({ scope, initializer: node.initializer }); data.bindings.set(node.name.text, entries);
        if (node.initializer && /(?:^|\.)Router$/.test(name(node.initializer.expression)) && owner(node)) {
          const key = owner(node) + "::" + node.name.text;
          if (!data.routers.includes(key)) data.routers.push(key);
          let p = node.parent;
          while (p && !ts.isFunctionDeclaration(p)) p = p.parent;
          let returnsThisRouter = false;
          if (p) visit(p.body, ret => { if (ts.isReturnStatement(ret) && name(ret.expression) === node.name.text) returnsThisRouter = true; });
          if (returnsThisRouter) data.factories.set(owner(node), key);
        }
      }
    });
    visit(ast, node => {
      if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return;
      const method = node.expression.name.text, receiver = routerKey(node, name(node.expression.expression));
      if (!data.routers.includes(receiver)) return;
      if (method === "use") data.mounts.push({ router: receiver, args: node.arguments });
      else if (["get", "post", "put", "patch", "delete", "head", "options", "all"].includes(method)) {
        const paths = ts.isArrayLiteralExpression(node.arguments[0]) ? node.arguments[0].elements : [node.arguments[0]];
        for (const route of paths) data.endpoints.push({ router: receiver, method: method.toUpperCase(), route: this.pattern(route, data), args: node.arguments.slice(1), line: this.line(data, node) });
      }
    });
    return data;
  }
  line(data, node) { return data.ast.getLineAndCharacterOfPosition(node.getStart(data.ast)).line + 1; }
  symbol(file, symbol, seen = new Set()) {
    const key = file + "#" + symbol;
    if (!file || seen.has(key)) return null;
    seen.add(key); const data = this.file(file);
    if (symbol === "*") return { file, symbol, node: data.ast };
    if (data.declarations.has(symbol)) return { file, symbol, node: data.declarations.get(symbol) };
    if (data.imports.has(symbol)) {
      const imp = data.imports.get(symbol);
      return imp.target ? this.symbol(imp.target, imp.symbol, seen) : null;
    }
    for (const stmt of data.ast.statements) {
      if (symbol === "default" && ts.isExportAssignment(stmt)) {
        if (ts.isIdentifier(stmt.expression)) return this.symbol(file, stmt.expression.text, seen);
        return { file, symbol, node: stmt.expression };
      }
      if (symbol === "default" && ts.isFunctionDeclaration(stmt) && stmt.modifiers?.some(m => m.kind === ts.SyntaxKind.DefaultKeyword))
        return { file, symbol, node: stmt };
      if (ts.isExportDeclaration(stmt) && stmt.moduleSpecifier) {
        const target = this.resolve(file, stmt.moduleSpecifier.text);
        if (!target) continue;
        if (stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
          const exp = stmt.exportClause.elements.find(e => e.name.text === symbol);
          if (exp) return this.symbol(target, exp.propertyName?.text ?? exp.name.text, seen);
        } else if (!stmt.exportClause) {
          const result = this.symbol(target, symbol, seen); if (result) return result;
        }
      }
    }
    return null;
  }
  pattern(node, data, seen = new Set()) {
    const literal = str(node); if (literal !== null) return literal;
    if (!node || seen.has(node)) return null;
    seen.add(node);
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) return this.pattern(node.expression, data, seen);
    if (ts.isIdentifier(node)) {
      const bindings = data.bindings.get(node.text) ?? [];
      for (let p = node.parent; p; p = p.parent) {
        const matches = bindings.filter(b => b.scope === p);
        if (matches.length === 1 && matches[0].initializer) return this.pattern(matches[0].initializer, data, seen);
      }
      const dec = data.declarations.get(node.text);
      if (dec) return this.pattern(dec, data, seen);
      return /^(base|API|BASE|apiBase|BASE_URL|API_BASE)$/i.test(node.text) ? "" : null;
    }
    if (ts.isTemplateExpression(node)) {
      let result = node.head.text;
      for (let i = 0; i < node.templateSpans.length; i++) {
        const span = node.templateSpans[i];
        let p = this.pattern(span.expression, data, new Set(seen));
        if (p === null) {
          const identifier = name(span.expression);
          if (i === 0 && result === "" && /^(base|API|BASE|apiBase|BASE_URL|API_BASE)$|getApiBase\(\)/i.test(identifier)) p = "";
          else if ((i === 0 && result === "") || /^(path|url|endpoint|route)$/i.test(identifier)) return null;
          else p = ":dynamic";
        }
        result += p + span.literal.text;
      }
      return result;
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const left = this.pattern(node.left, data, new Set(seen)), right = this.pattern(node.right, data, new Set(seen));
      return left !== null && right !== null ? left + right : null;
    }
    if (ts.isConditionalExpression(node)) {
      const a = this.pattern(node.whenTrue, data, new Set(seen)), b = this.pattern(node.whenFalse, data, new Set(seen));
      if (a !== null && b !== null && a.split("?")[0] === b.split("?")[0]) return a.split("?")[0];
      return null;
    }
    if (ts.isCallExpression(node)) {
      if (/^getApiBase$/.test(name(node.expression))) return "";
      if (ts.isIdentifier(node.expression)) {
        const dec = data.declarations.get(node.expression.text);
        if (dec) {
          let result = null;
          visit(dec, child => { if (ts.isReturnStatement(child) && child.expression && result === null) result = this.pattern(child.expression, data, new Set(seen)); });
          if ((ts.isArrowFunction(dec)) && !ts.isBlock(dec.body)) result = this.pattern(dec.body, data, new Set(seen));
          return result;
        }
      }
    }
    return null;
  }
  component(file, identifier) {
    const data = this.file(file);
    const imported = data.imports.get(identifier);
    if (imported?.target) return this.symbol(imported.target, imported.symbol) ?? { file: imported.target, symbol: imported.symbol, node: this.file(imported.target).ast, partial: true };
    const node = data.declarations.get(identifier);
    if (node) {
      let result = null;
      visit(node, child => {
        if (ts.isCallExpression(child) && child.expression.kind === ts.SyntaxKind.ImportKeyword) {
          const target = this.resolve(file, str(child.arguments[0]) ?? "");
          if (target) result = this.symbol(target, "default") ?? { file: target, symbol: "default", node: this.file(target).ast, partial: true };
        }
      });
      return result ?? { file, symbol: identifier, node };
    }
    return null;
  }
  frontend(dir) {
    const files = walk(path.join(dir, "src")), routes = [], menus = [];
    for (const file of files) {
      const data = this.file(file);
      visit(data.ast, node => {
        if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
          const attrs = new Map(node.attributes.properties.filter(ts.isJsxAttribute).map(a => [name(a.name), a.initializer && (ts.isJsxExpression(a.initializer) ? a.initializer.expression : a.initializer)]));
          if (name(node.tagName) === "Route" && attrs.has("path")) {
            const route = this.pattern(attrs.get("path"), data);
            let component = name(attrs.get("component"));
            if (!component && ts.isJsxOpeningElement(node) && ts.isJsxElement(node.parent))
              visit(node.parent, child => {
                if (!component && (ts.isJsxOpeningElement(child) || ts.isJsxSelfClosingElement(child))
                    && child !== node && /^[A-Z]/.test(name(child.tagName)) && !/^(Route|Suspense|CrmDataRoute|Layout)$/.test(name(child.tagName)))
                  component = name(child.tagName);
              });
            routes.push({ route, component, source: this.rel(file), line: this.line(data, node), target: component ? this.component(file, component) : null });
          }
          if (/^(Link|NavLink|a)$/.test(name(node.tagName)) && !/\/components\/ui\//.test(file) && (attrs.has("href") || attrs.has("to"))) {
            const url = this.pattern(attrs.get("href") ?? attrs.get("to"), data);
            menus.push({ label: url ?? "Dynamic link target", route: url, source: this.rel(file), line: this.line(data, node), declaration: url ? "link" : "dynamic-link" });
          }
          if (name(node.tagName) === "TabsTrigger" && !/\/components\/ui\//.test(file)) {
            const value = this.pattern(attrs.get("value"), data);
            menus.push({ label: value ?? "Dynamic tab value", route: null, source: this.rel(file), line: this.line(data, node), declaration: value ? "tab" : "dynamic-tab", target: { file, symbol: "*", node: data.ast } });
          }
        }
        if (ts.isCallExpression(node) && /^(setTab|setActiveTab|setPage|setView|setSection|navigate|setLocation)$/.test(name(node.expression))) {
          const value = this.pattern(node.arguments[0], data), routeNavigation = /navigate|setLocation/.test(name(node.expression));
          menus.push({ label: value ?? "Dynamic state navigation", route: routeNavigation ? value : null,
            source: this.rel(file), line: this.line(data, node), declaration: routeNavigation ? "state-route" : "state-navigation",
            target: routeNavigation ? null : { file, symbol: "*", node: data.ast } });
        }
        if (/(?:sidebar|header|navigation|navbar|menu|App\.tsx)/i.test(file) && !/\/components\/ui\//.test(file) && ts.isObjectLiteralExpression(node)) {
          const props = new Map(node.properties.filter(ts.isPropertyAssignment).map(p => [str(p.name) ?? name(p.name), p.initializer]));
          const route = this.pattern(props.get("path") ?? props.get("href") ?? props.get("to") ?? props.get("url"), data);
          const label = str(props.get("name") ?? props.get("label") ?? props.get("title"));
          if (route && label) menus.push({ label, route, source: this.rel(file), line: this.line(data, node), declaration: "navigation-object" });
        }
      });
    }
    const app = this.candidate(path.join(dir, "src/App"));
    if (!routes.length && app) routes.push({ route: "/", component: "App", source: this.rel(app), line: 1,
      target: this.symbol(app, "default") ?? { file: app, symbol: "*", node: this.file(app).ast } });
    return { files, routes, menus };
  }
  backend(index, prefix = "/api", rootSymbol = "default") {
    const endpoints = [], unresolved = [], seen = new Set();
    const root = this.symbol(index, rootSymbol);
    const routerTarget = symbol => {
      if (!symbol) return null;
      const data = this.file(symbol.file);
      if (data.routers.includes(symbol.symbol)) return symbol;
      if (symbol.node && ts.isCallExpression(symbol.node) && ts.isIdentifier(symbol.node.expression)) {
        const factory = this.symbol(symbol.file, symbol.node.expression.text);
        if (factory) {
          const key = this.file(factory.file).factories.get(factory.symbol);
          if (key) return { file: factory.file, symbol: key };
        }
      }
      return null;
    };
    const explore = (file, router, prefix, chain, depth = 0) => {
      const key = file + "#" + router + "#" + prefix;
      if (seen.has(key) || depth > 24) return;
      seen.add(key); const data = this.file(file);
      for (const endpoint of data.endpoints.filter(e => e.router === router)) {
        if (!endpoint.route) { unresolved.push({ source: this.rel(file), line: endpoint.line, reason: "dynamic handler path" }); continue; }
        const local = prefix + endpoint.route;
        endpoints.push({ path: normalize(local), method: endpoint.method, file, line: endpoint.line, nodes: endpoint.args, mountChain: chain });
      }
      for (const mount of data.mounts.filter(e => e.router === router)) {
        const first = mount.args[0], base = str(first);
        const prefixes = first && ts.isArrayLiteralExpression(first) ? first.elements.map(str).filter(x => x !== null) : [base ?? ""];
        const children = (base !== null || (first && ts.isArrayLiteralExpression(first))) ? mount.args.slice(1) : mount.args;
        for (const child of children) {
          if (!ts.isIdentifier(child)) continue;
          const imported = data.imports.get(child.text);
          const symbol = routerTarget(imported?.target ? this.symbol(imported.target, imported.symbol) : this.symbol(file, child.text));
          if (!symbol) continue;
          for (const p of prefixes) explore(symbol.file, symbol.symbol, prefix + p,
            [...chain, { source: this.rel(file), router, child: child.text }], depth + 1);
        }
      }
    };
    const resolvedRoot = routerTarget(root);
    if (!resolvedRoot) throw Error("API root router could not be resolved");
    explore(resolvedRoot.file, resolvedRoot.symbol, prefix, []);
    return { endpoints, unresolved, routersVisited: seen.size };
  }
  analyze(start) {
    const apis = [], signals = [], unresolved = [], files = new Set(), visited = new Set(), queue = [start];
    if (start?.partial || start?.symbol === "*") unresolved.push({ source: this.rel(start.file), reason: "container/module scope, not a resolved individual export or tab branch" });
    while (queue.length) {
      const entry = queue.shift();
      if (!entry?.file || !entry.node) continue;
      const key = entry.file + "#" + entry.symbol;
      if (visited.has(key)) continue;
      visited.add(key);
      if (visited.size > 400) { unresolved.push({ source: this.rel(entry.file), reason: "symbol traversal bound reached" }); break; }
      const data = this.file(entry.file); files.add(entry.file);
      const references = new Set(), namespaceMembers = new Map();
      visit(entry.node, node => {
        if (ts.isIdentifier(node)) references.add(node.text);
        if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && data.imports.get(node.expression.text)?.symbol === "*") {
          const members = namespaceMembers.get(node.expression.text) ?? new Set();
          members.add(node.name.text); namespaceMembers.set(node.expression.text, members);
        }
        if (ts.isBinaryExpression(node) && [ts.SyntaxKind.AsteriskToken, ts.SyntaxKind.SlashToken, ts.SyntaxKind.AsteriskAsteriskToken, ts.SyntaxKind.PercentToken].includes(node.operatorToken.kind))
          signals.push({ source: this.rel(entry.file), line: this.line(data, node), layer: "arithmetic", call: "arithmetic operator (source signal only)" });
        if (!ts.isCallExpression(node)) return;
        const callee = name(node.expression);
        const location = { source: this.rel(entry.file), line: this.line(data, node) };
        if (/^(?:Math\.(?:log|log2|log10|exp|sqrt|pow)|computeVts|runOpm|computeVtsSensitivity)$/.test(callee)) signals.push({ ...location, layer: "calculation", call: callee });
        if (/createHash|createHmac|verifySignature|verifyPayload|canonical|digestReceipt|hashGovernanceValue|loadAndVerifyChain|appendChainedAudit/i.test(callee)) signals.push({ ...location, layer: "integrity", call: callee });
        if (/evaluateWithTx|buildQuadradisicDecision|verifyQuadradisic|assertHubIntelligenceEgress|requireActionToken|approvalDecision|executionReplayDecision|recordGovernance|evaluatePredicate|appendGovernance|appendGovernorReceipt/i.test(callee)) signals.push({ ...location, layer: "policy", call: callee });
        if (/chat\.completions\.create|messages\.create|generateContent|callLocalModel|synthesize|runInference|resolveOpenAICompatEndpoint|detectTopics|buildKnowledgeContext/i.test(callee)) signals.push({ ...location, layer: "intelligence", call: callee });
        const directPattern = node.arguments[0] ? this.pattern(node.arguments[0], data) : null;
        const wrapper = directPattern?.startsWith("/api/") && /^(api|post|get|put|patch|del|read|callApi|apiJson|fetchJson|requestJson)$/.test(callee);
        const http = wrapper || /(?:^|\.)(fetch|customFetch|apiGet|apiPost|apiPatch|apiDelete|apiPut|request|apiFetch)$/.test(callee);
        if (http) {
          const url = this.pattern(node.arguments[0], data);
          const first = node.arguments[0];
          let method = wrapper ? "UNKNOWN" : callee === "apiPost" ? "POST" : callee === "apiPatch" ? "PATCH" : callee === "apiDelete" ? "DELETE" : callee === "apiPut" ? "PUT" : "GET";
          let options = node.arguments[1];
          if (options && ts.isObjectLiteralExpression(options)) {
            const property = options.properties.find(p => ts.isPropertyAssignment(p) && (str(p.name) ?? name(p.name)) === "method");
            if (property) method = str(property.initializer)?.toUpperCase() ?? "UNKNOWN";
            if (options.properties.some(ts.isSpreadAssignment)) method = "UNKNOWN";
          } else if (options && !/^(apiGet|apiPost|apiPatch|apiDelete|apiPut)$/.test(callee)) method = "UNKNOWN";
          if (url?.startsWith("/") && /[^/]:dynamic/.test(url.split("?")[0])) unresolved.push({ ...location, reason: "unresolved inline path suffix" });
          else if (url?.startsWith("/")) apis.push({ ...location, url: normalize(url), method });
          else if (url && /^https?:\/\//.test(url)) {
            try {
              const u = new URL(url); apis.push({ ...location, url: u.origin + u.pathname, method, external: true });
            } catch { unresolved.push({ ...location, reason: "dynamic external authority or port" }); }
          } else if (first) unresolved.push({ ...location, reason: "dynamic HTTP target or wrapper" });
        }
      });
      for (const ref of references) {
        const imp = data.imports.get(ref);
        if (imp?.target && !/\.(?:css|json)$/.test(imp.target) && !/\/components\/(?:ui|layout)\//.test(imp.target)
            && !/(?:Sidebar|Header|Footer|SiteMeta|Layout)\.(?:ts|tsx)$/.test(imp.target)) {
          const members = imp.symbol === "*" ? [...(namespaceMembers.get(ref) ?? [])] : [imp.symbol];
          if (!members.length) unresolved.push({ source: this.rel(entry.file), reason: "dynamic namespace import access", symbol: ref });
          for (const member of members) {
            const symbol = this.symbol(imp.target, member);
            if (symbol) queue.push(symbol);
            else unresolved.push({ source: this.rel(entry.file), reason: "unresolved imported symbol", symbol: ref + "." + member });
          }
        } else if (ref !== entry.symbol && data.declarations.has(ref) && data.declarations.get(ref))
          queue.push({ file: entry.file, symbol: ref, node: data.declarations.get(ref) });
      }
    }
    const unique = list => [...new Map(list.map(row => [JSON.stringify(row), row])).values()];
    return { apis: unique(apis), signals: unique(signals), unresolved: unique(unresolved), files: [...files].map(f => this.rel(f)) };
  }
  inventory() {
    const hashes = new Map(this.rawInputs);
    for (const [file, data] of this.cache) hashes.set(file, data.hash);
    return [...hashes].map(([file, hash]) => ({ file: this.rel(file), sha256: hash })).sort((a, b) => a.file.localeCompare(b.file));
  }
  verifyUnchanged() {
    for (const [file, data] of this.cache) if (sha(fs.readFileSync(file, "utf8")) !== data.hash)
      throw Error("Source changed during audit: " + this.rel(file));
    for (const [file, hash] of this.rawInputs) if (sha(fs.readFileSync(file, "utf8")) !== hash)
      throw Error("Metadata changed during audit: " + this.rel(file));
  }
}
