import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { resolvePnpmFixtureTool } from "./pnpm-fixture-tool.mjs";

function fixture(t, version = "10.26.1") {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "gp-pnpm-discovery-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const pkg = path.join(root, "node_modules/pnpm");
  fs.mkdirSync(path.join(pkg, "bin"), { recursive: true });
  fs.writeFileSync(path.join(pkg, "package.json"), JSON.stringify({ name: "pnpm", version }));
  const entry = path.join(pkg, "bin/pnpm.cjs");
  fs.writeFileSync(entry, "throw Error('ENTRY_MUST_NOT_EXECUTE');");
  const command = path.join(root, "node_modules/.bin/pnpm");
  fs.mkdirSync(path.dirname(command), { recursive: true });
  return { root, pkg, entry, command };
}

test("setup-pnpm regular shim resolves the pinned Node entry without executing the shell wrapper", t => {
  const f = fixture(t);
  fs.writeFileSync(f.command, "#!/bin/sh\nexit 97\n");
  assert.equal(resolvePnpmFixtureTool(f.command), f.entry);
});

test("a symlinked command resolves the same pinned Node entry", t => {
  const f = fixture(t);
  fs.symlinkSync("../pnpm/bin/pnpm.cjs", f.command);
  assert.equal(resolvePnpmFixtureTool(f.command), f.entry);
});

test("a different installed pnpm version is refused rather than silently skipped", t => {
  const f = fixture(t, "10.26.2");
  fs.writeFileSync(f.command, "#!/bin/sh\nexit 97\n");
  assert.throws(() => resolvePnpmFixtureTool(f.command), /10.26.1.*must not be skipped/);
});

test("missing or linked package entries are refused without running anything", t => {
  const f = fixture(t);
  fs.writeFileSync(f.command, "#!/bin/sh\nexit 97\n");
  fs.unlinkSync(f.entry);
  assert.throws(() => resolvePnpmFixtureTool(f.command), /Node entry required/);
  fs.symlinkSync(f.command, f.entry);
  assert.throws(() => resolvePnpmFixtureTool(f.command), /Node entry required/);
});
