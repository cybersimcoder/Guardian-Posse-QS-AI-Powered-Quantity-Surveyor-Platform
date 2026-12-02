import fs from "node:fs/promises";
import path from "node:path";
import ts from "typescript";
import { MODULE_IDS } from "./consolidate-modules.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const parse = (file, text) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function literal(node, declarations = new Map(), visited = new Set()) {
  if (!node) return null;
  if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) return node.text;
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) return literal(node.expression, declarations, visited);
  if (ts.isIdentifier(node) && declarations.has(node.text) && !visited.has(node.text)) {
    return literal(declarations.get(node.text), declarations, new Set([...visited, node.text]));
  }
  if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap(element => {
    if (ts.isSpreadElement(element)) return literal(element.expression, declarations, visited) ?? [];
    return [literal(element, declarations, visited)];
  });
  if (ts.isObjectLiteralExpression(node)) return Object.fromEntries(node.properties.flatMap(property =>
    ts.isPropertyAssignment(property) && "text" in property.name
      ? [[property.name.text, literal(property.initializer, declarations, visited)]]
      : [],
  ));
  return null;
}
function declarations(source) {
  const result = new Map();
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) result.set(node.name.text, node.initializer);
    ts.forEachChild(node, visit);
  }
  visit(source);
  return result;
}
const humanize = value => value.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ").replace(/\b\w/g, char => char.toUpperCase());

export async function generateCatalogue({ check = false } = {}) {
  const found = new Map();
  for (const id of ["guardian-qs", ...MODULE_IDS]) {
    const file = path.join(root, id === "guardian-qs" ? "artifacts/guardian-qs/src/App.tsx" : `lib/jacob-${id}/src/App.tsx`);
    const source = parse(file, await fs.readFile(file, "utf8"));
    function visit(node) {
      if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText(source) === "Route") {
        const attrs = node.attributes.properties.filter(ts.isJsxAttribute);
        const routeAttr = attrs.find(attr => attr.name.getText(source) === "path");
        const value = routeAttr?.initializer;
        const route = value && literal(ts.isJsxExpression(value) ? value.expression : value);
        if (typeof route === "string" && route.startsWith("/") && !route.includes("*") && !/sign-(in|up)/.test(route)) {
          const prefix = id === "guardian-qs" ? "" : `/${id}`;
          const href = `${prefix}${route === "/" && prefix ? "" : route}`;
          const component = attrs.find(attr => attr.name.getText(source) === "component")?.initializer;
          const name = component && ts.isJsxExpression(component) && component.expression && ts.isIdentifier(component.expression)
            ? component.expression.text : null;
          const tail = route.split("/").filter(part => part && !part.startsWith(":")).pop();
          if (!found.has(href)) found.set(href, {
            module: id, href,
            label: id === "guardian-qs" && route === "/projects" ? "Projects" : humanize(name ?? tail ?? id),
            contextRequired: /[:?]/.test(route),
          });
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  const navFile = path.join(root, "artifacts/guardian-qs/src/components/layout/GlobalNav.tsx");
  const nav = parse(navFile, await fs.readFile(navFile, "utf8"));
  const values = declarations(nav);
  const menuNames = ["NUCLEAR_MENU", "DEPLOY_MENU", "SECURE_COMMS_MENU", "ECOSYSTEM_MENU", "SOVEREIGNTY_MENU", "COMMAND_MENU"];
  const menus = menuNames.map(name => literal(values.get(name), values)).filter(Boolean);
  const toolFile = path.join(root, "lib/jacob-kojie-tools/src/lib/navCategories.ts");
  const tools = parse(toolFile, await fs.readFile(toolFile, "utf8"));
  const categories = literal(declarations(tools).get("CATEGORIES"));
  if (!Array.isArray(categories) || menus.length !== menuNames.length) throw new Error("The reference navigation was not fully understood.");
  const extras = categories.filter(category => category && ["cybersecurity", "laser"].includes(category.key)).map(category => ({
    key: category.key, label: category.key === "laser" ? "Laser & Photonics" : "Cybersecurity",
    groups: [{ label: category.fullLabel ?? category.label, items: category.tools.filter(tool => tool?.label && tool?.path).map(tool => ({
      name: tool.label,
      path: ["/pentest-pi", "/pentest-hub", "/pi-enclave", "/pi-calculator-bridge", "/pcap-analyzer"].includes(tool.path)
        ? tool.path : tool.href ?? `/kojie-tools${tool.path}`,
    })) }],
  }));
  const out = path.join(root, "lib/jacob-shell/src/generated");
  await fs.mkdir(out, { recursive: true });
  const routes = [...found.values()].sort((a, b) => a.href.localeCompare(b.href));
  const files = {
    "routes.json": routes,
    "hub-menus.json": [...menus, ...extras].map(menu => ({
    id: menu.key, label: menu.label,
    links: menu.groups.flatMap(group => group.items ?? []).filter(item => item?.name && item?.path?.startsWith("/")).map(item => ({ label: item.name, href: item.path })),
    })),
  };
  for (const [name, value] of Object.entries(files)) {
    const content = JSON.stringify(value, null, 2) + "\n";
    if (check) {
      if (await fs.readFile(path.join(out, name), "utf8") !== content) throw new Error(`Jacob catalogue is stale: ${name}`);
    } else await fs.writeFile(path.join(out, name), content);
  }
  console.log(JSON.stringify({ sourceModules: MODULE_IDS.length + 1, literalRoutes: routes.length, referenceMenuGroups: menus.length + extras.length }));
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) await generateCatalogue({ check: process.argv.includes("--check") });
