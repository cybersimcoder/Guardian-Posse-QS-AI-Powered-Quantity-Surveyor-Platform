import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkGridNamespace } from "./check-grid-namespace.mjs";

const legacy = ["atombeam", "grid"].join("-");
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-grid-namespace-"));
  const write = (relative, content) => {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };
  write("artifacts/guardianposse-grid/package.json", '{"name":"@workspace/guardianposse-grid"}');
  write("pnpm-lock.yaml", "importers:\n  artifacts/guardianposse-grid:\n");
  write("artifacts/guardianposse-grid/.replit-artifact/artifact.toml", `id = "artifacts/${legacy}"\n`);
  return { root, write, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test("retains immutable registry identity and historical legal text without permitting legacy commands", () => {
  const f = fixture();
  try {
    f.write("artifacts/guardianposse-grid/src/lib/patent.ts", `// Historical ${legacy} legal record.\n`);
    assert.deepEqual(checkGridNamespace(f.root), []);
    f.write("scripts/start.sh", `pnpm --filter @workspace/${legacy} run dev\n`);
    assert.match(checkGridNamespace(f.root).join("\n"), /scripts\/start.sh:1/);
  } finally { f.cleanup(); }
});

test("rejects the old directory, package name and lockfile importer", () => {
  const f = fixture();
  try {
    f.write(`artifacts/${legacy}/package.json`, "{}");
    f.write("artifacts/guardianposse-grid/package.json", JSON.stringify({ name: `@workspace/${legacy}` }));
    f.write("pnpm-lock.yaml", `importers:\n  artifacts/${legacy}:\n`);
    const errors = checkGridNamespace(f.root).join("\n");
    assert.match(errors, /Legacy product directory/);
    assert.match(errors, /package is missing or misnamed/);
    assert.match(errors, /lockfile importer is missing/);
  } finally { f.cleanup(); }
});
