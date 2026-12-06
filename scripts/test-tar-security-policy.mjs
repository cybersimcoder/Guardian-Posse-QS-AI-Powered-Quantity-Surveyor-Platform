import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function nested(from, name) {
  return createRequire(from.resolve(name));
}

function version(from, name) {
  let directory = dirname(from.resolve(name));
  while (true) {
    try {
      const manifest = JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
      if (manifest.name === name) return manifest.version;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    const parent = dirname(directory);
    if (parent === directory) throw Error(`Resolved manifest missing: ${name}`);
    directory = parent;
  }
}

for (const relative of ["desktop/field-toolkit", "scripts/offline/macos-app"]) {
  const app = createRequire(new URL(`../${relative}/package.json`, import.meta.url));
  const builder = nested(nested(app, "electron-builder"), "app-builder-lib");
  for (const [label, consumer] of [
    ["packager", builder],
    ["native dependency builder", nested(nested(builder, "@electron/rebuild"), "node-gyp")],
  ]) {
    test(`${relative} ${label} uses patched tar and roundtrips a private fixture`, async (t) => {
      assert.equal(version(consumer, "tar"), "8.0.4");
      const tar = consumer("tar");
      const root = await mkdtemp(join(tmpdir(), "jacob-tar-policy-"));
      t.after(() => rm(root, { recursive: true, force: true }));
      const source = join(root, "input");
      const output = join(root, "output");
      await mkdir(source);
      await mkdir(output);
      await writeFile(join(source, "receipt.txt"), "synthetic fixture only\n");
      const file = join(root, "fixture.tar.gz");
      await tar.create({ cwd: source, file, gzip: true }, ["receipt.txt"]);
      const entries = [];
      await tar.list({ file, onReadEntry: entry => entries.push(entry.path) });
      assert.deepEqual(entries, ["receipt.txt"]);
      await tar.extract({ file, cwd: output, strict: true });
      assert.equal(await readFile(join(output, "receipt.txt"), "utf8"), "synthetic fixture only\n");
    });
  }
}
