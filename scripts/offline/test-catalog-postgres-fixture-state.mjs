import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fixtureState, checkFixtureState } from "./catalog-postgres-fixture-state.mjs";

function fixture(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "catalog-cache-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  fs.mkdirSync(path.join(base, "runtime/bin"), { recursive: true });
  for (const name of ["postgres", "psql", "initdb", "pg_ctl", "createdb"])
    fs.writeFileSync(path.join(base, "runtime/bin", name), "synthetic executable fixture", { mode: 0o700 });
  const recipe = path.join(base, "recipe");
  fs.writeFileSync(recipe, "build recipe");
  const expected = "a".repeat(64), recipes = [recipe];
  fs.writeFileSync(path.join(base, "runtime-state.json"), JSON.stringify(fixtureState(base, expected, recipes)));
  return { base, expected, recipes, check: () => checkFixtureState(base, expected, recipes) };
}
test("reuses only matching fixture bytes, permissions, source pin and recipe", t => {
  const f = fixture(t);
  assert.equal(f.check(), true);
  assert.equal(checkFixtureState(f.base, "b".repeat(64), f.recipes), false);
  fs.appendFileSync(f.recipes[0], "changed");
  assert.equal(f.check(), false);
});
test("detects changed, added and missing runtime files", t => {
  for (const operation of ["change", "add", "remove"]) {
    const f = fixture(t), target = path.join(f.base, "runtime/bin/postgres");
    if (operation === "change") fs.appendFileSync(target, "changed");
    if (operation === "add") fs.writeFileSync(path.join(f.base, "runtime/new-file"), "extra");
    if (operation === "remove") fs.unlinkSync(target);
    assert.equal(f.check(), false);
  }
});
test("rejects executable permission changes and escaping symlinks", t => {
  const f = fixture(t);
  fs.chmodSync(path.join(f.base, "runtime/bin/postgres"), 0o600);
  assert.equal(f.check(), false);
  const g = fixture(t);
  fs.symlinkSync(g.recipes[0], path.join(g.base, "runtime/escape"));
  assert.equal(g.check(), false);
});
test("rejects corrupt and absent cache receipts", t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.base, "runtime-state.json"), "{");
  assert.equal(f.check(), false);
  fs.unlinkSync(path.join(f.base, "runtime-state.json"));
  assert.equal(f.check(), false);
});
