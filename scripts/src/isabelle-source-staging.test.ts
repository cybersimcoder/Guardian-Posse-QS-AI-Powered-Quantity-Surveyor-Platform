import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stageIsabelleSources } from "./isabelle-source-staging.js";

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "gp-isabelle-staging-"));
  mkdirSync(join(root, "formal", "VeriGate"), { recursive: true });
  writeFileSync(join(root, "formal", "ROOT"), 'session VeriGate_Composition in "VeriGate" = HOL +\nsession PCM_Compositions in "VeriGate" = HOL +\n');
  for (const name of ["AttestationAlgebra_Properties", "PCM_Compositions"]) {
    writeFileSync(join(root, "formal", "VeriGate", `${name}.thy`), `theory ${name} imports Main begin\nlemma preserved: "True" by simp\nend\n`);
  }
  return root;
}

test("normalizes only build-copy session directories and preserves exact theory bytes", () => {
  const root = fixture();
  try {
    const original = readFileSync(join(root, "formal", "ROOT"), "utf8");
    const staged = stageIsabelleSources(root);
    assert.equal(readFileSync(join(root, "formal", "ROOT"), "utf8"), original);
    assert.match(readFileSync(join(staged.formalDir, "ROOT"), "utf8"), /PCM_Compositions in "PCM_Compositions"/);
    assert.equal(readFileSync(join(staged.formalDir, "PCM_Compositions", "PCM_Compositions.thy"), "utf8"),
      readFileSync(join(root, "formal", "VeriGate", "PCM_Compositions.thy"), "utf8"));
    staged.assertUnchanged();
    writeFileSync(join(staged.formalDir, "PCM_Compositions", "PCM_Compositions.thy"), "changed");
    assert.throws(staged.assertUnchanged, /changed/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test("rejects changed canonical proof inputs", () => {
  const root = fixture();
  try {
    const staged = stageIsabelleSources(root);
    writeFileSync(join(root, "formal", "ROOT"), "changed");
    assert.throws(staged.assertUnchanged, /changed/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test("each verification has a fresh staging directory", () => {
  const root = fixture();
  try { assert.notEqual(stageIsabelleSources(root).formalDir, stageIsabelleSources(root).formalDir); }
  finally { rmSync(root, { recursive: true, force: true }); }
});
