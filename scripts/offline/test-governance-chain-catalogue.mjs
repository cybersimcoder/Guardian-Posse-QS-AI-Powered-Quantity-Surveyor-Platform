import test from "node:test";
import assert from "node:assert/strict";
import { sourceRoutes, buildCatalogue } from "./generate-governance-chain-catalogue.mjs";
test("route inventory handles direct, lazy and alias registrations, not incidental strings", () => {
  const routes = sourceRoutes(`import A from "@/pages/A";
    const B=lazy(()=>import("./pages/B")); const unrelated="/fake";
    <><Route path="/a" component={A}/><Route path="/alias" component={A}/>
    <Route path="/b" component={B}/><Route path={unrelated} component={A}/></>`);
  assert.deepEqual(routes.map(x => x.path), ["/a", "/alias", "/b"]);
  assert.equal(routes[2].module, "./pages/B");
});
test("real catalogue keeps unique safe routes and explicit reference provenance", () => {
  const c = buildCatalogue();
  assert.ok(c.entries.length > 20);
  assert.equal(new Set(c.entries.map(x => x.id)).size, c.entries.length);
  for (const e of c.entries) {
    assert.equal(e.evidenceBasis, "source-reference");
    assert.ok(e.path.startsWith("/") && !e.path.includes(":") && !e.path.includes("*"));
    if (e.requiresContext) assert.equal(e.path, "/dashboard");
  }
  assert.ok(c.entries.some(x => x.path === "/hub-governance"));
  assert.ok(c.entries.some(x => x.external && x.path.startsWith("/guardianposse-grid/")));
});
