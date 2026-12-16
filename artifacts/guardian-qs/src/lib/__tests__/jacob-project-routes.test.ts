import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { renderHook } from "@testing-library/react";
import { matchRoute, useRouter } from "wouter";

// Read the real route table without importing every application and starting
// their providers. Use Wouter's actual matcher, just as GatedRouter does.
const app = ts.createSourceFile(
  "App.tsx", readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8"),
  ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX,
);
function declaration(name: string) {
  const node = app.statements.find(s => ts.isFunctionDeclaration(s) && s.name?.text === name);
  if (!node) throw new Error(`Missing application function: ${name}`);
  return node;
}
const routes: { path: string; component: string }[] = [];
function visit(node: ts.Node) {
  if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(app) === "Route") {
    const attributes = node.attributes.properties.filter(ts.isJsxAttribute);
    const path = attributes.find(a => a.name.getText(app) === "path")?.initializer;
    const component = attributes.find(a => a.name.getText(app) === "component")?.initializer;
    if (path && ts.isStringLiteral(path) && component && ts.isJsxExpression(component) && component.expression)
      routes.push({ path: path.text, component: component.expression.getText(app) });
  }
  ts.forEachChild(node, visit);
}
visit(declaration("workspaceRoutes"));

describe("Jacob project route continuity", () => {
  it.each([
    ["/projects", "Dashboard"],
    ["/dashboard", "Dashboard"],
    ["/projects/384", "ProjectDetail"],
    ["/projects/384/photos", "ProjectPhotos"],
  ])("matches the real %s destination", (location, component) => {
    const { result, unmount } = renderHook(() => useRouter());
    try {
      expect(routes.find(route => matchRoute(result.current.parser, route.path, location)[0])?.component)
        .toBe(component);
    } finally { unmount(); }
  });
  it("keeps project selection inside the existing authenticated workspace", () => {
    const gate = declaration("GatedRouter").getText(app);
    expect(gate).toContain("<AuthProvider>");
    expect(gate).toContain("<ClerkGate>{content}</ClerkGate>");
    expect(gate).toContain("if (!known) return <NotFound />");
  });
  it("names the project destination consistently in the generated tool catalogue", () => {
    const catalogue = JSON.parse(readFileSync(
      resolve(process.cwd(), "../../lib/jacob-shell/src/generated/routes.json"), "utf8",
    )) as { href: string; label: string; contextRequired: boolean }[];
    expect(catalogue.find(route => route.href === "/projects"))
      .toMatchObject({ label: "Projects", contextRequired: false });
  });
});
