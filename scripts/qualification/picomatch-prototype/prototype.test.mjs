import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const patch = fileURLToPath(new URL("./reject-repeated-extglobs.patch.txt", import.meta.url));
const sourceDigest = "1054425e48b29baee21342ea67f1d603837c485089a606a118dc22102a383d83";
const parserDigest = "73211a8ba85ce257b827abd8960e52c9750385b3fd18e8ef1080b114d774eb23";
const hash = bytes => createHash("sha256").update(bytes).digest("hex");

function packageRoot(require, name) {
  let directory = path.dirname(require.resolve(name));
  while (true) {
    const manifest = path.join(directory, "package.json");
    if (fs.existsSync(manifest) && JSON.parse(fs.readFileSync(manifest)).name === name) return directory;
    const parent = path.dirname(directory);
    assert.notEqual(parent, directory, `Resolved package missing: ${name}`);
    directory = parent;
  }
}

function inventory(directory) {
  const rows = [];
  function walk(relative = "") {
    for (const entry of fs.readdirSync(path.join(directory, relative), { withFileTypes: true })) {
      const name = path.posix.join(relative, entry.name);
      if (entry.isDirectory()) walk(name);
      else {
        assert.ok(entry.isFile(), "Only regular package files accepted");
        rows.push(`${hash(fs.readFileSync(path.join(directory, name)))}  ${name}\n`);
      }
    }
  }
  walk();
  return rows.sort();
}

function applyPrototype(directory) {
  assert.equal(hash(inventory(directory).join("")), sourceDigest, "Exact reviewed package bytes required");
  assert.equal(JSON.parse(fs.readFileSync(path.join(directory, "package.json"))).version, "4.0.5");
  const parser = path.join(directory, "lib/parse.js");
  assert.equal(hash(fs.readFileSync(parser)), parserDigest);
  fs.chmodSync(parser, 0o600);
  const options = {
    cwd: directory,
    env: { PATH: process.env.PATH, HOME: directory, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" },
    timeout: 5000, maxBuffer: 8192,
  };
  execFileSync("git", ["apply", "--check", patch], options);
  execFileSync("git", ["apply", patch], options);
}

function child(cwd, code, args = [], timeout = 3000) {
  return spawnSync(process.execPath, ["--input-type=module", "-e", code, ...args], {
    cwd, env: {}, encoding: "utf8", timeout, killSignal: "SIGKILL", maxBuffer: 8192,
  });
}

function passed(result) {
  assert.equal(result.error, undefined, result.stderr);
  assert.equal(result.signal, null, result.stderr);
  assert.equal(result.status, 0, result.stderr);
}

test("unactivated repeated-extglob containment prototype in disposable copies", async t => {
  const consumer = createRequire(path.join(root, "artifacts/ai-governance-evidence/package.json"));
  const vite = packageRoot(consumer, "vite");
  const viteRequire = createRequire(path.join(vite, "package.json"));
  const original = packageRoot(viteRequire, "picomatch");
  const originalRows = inventory(original);
  assert.equal(hash(originalRows.join("")), sourceDigest, "Installed dependency differs from reviewed prototype input");
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "gp-picomatch-prototype-"));
  fs.chmodSync(fixture, 0o700);
  t.after(() => {
    try { assert.deepEqual(inventory(original), originalRows, "Installed dependency must remain unchanged"); }
    finally { fs.rmSync(fixture, { recursive: true, force: true }); }
  });
  const modules = path.join(fixture, "node_modules");
  fs.mkdirSync(modules);
  for (const [name, version] of [["vite", "7.3.7"], ["picomatch", "4.0.5"], ["tinyglobby", "0.2.16"], ["fdir", "6.5.0"]]) {
    const source = packageRoot(viteRequire, name);
    assert.equal(JSON.parse(fs.readFileSync(path.join(source, "package.json"))).version, version);
    fs.cpSync(source, path.join(modules, name), { recursive: true, force: false, errorOnExist: true });
  }
  for (const entry of fs.readdirSync(path.dirname(vite))) {
    if (fs.existsSync(path.join(modules, entry))) continue;
    fs.symlinkSync(fs.realpathSync(path.join(path.dirname(vite), entry)), path.join(modules, entry));
  }
  const prototype = path.join(modules, "picomatch");
  applyPrototype(prototype);
  const originalEntry = path.join(original, "index.js");
  const prototypeEntry = path.join(prototype, "index.js");
  const matchCode = `
    import assert from 'node:assert/strict';
    import { createRequire } from 'node:module';
    const p = createRequire(import.meta.url)(process.argv[1]);
  `;

  await t.test("unmodified ordinary matching control", () => {
    passed(child(fixture, matchCode + `assert.equal(p('**/*.ts')('src/app.ts'), true);`, [originalEntry]));
  });

  for (const [pattern, suffix] of [["+(*a)", "b"], ["+(*)", "/"]]) {
    await t.test(`unmodified ${pattern} exceeds the bounded deadline`, () => {
      const result = child(fixture, matchCode + `p(process.argv[2])('a'.repeat(32) + process.argv[3]);`,
        [originalEntry, pattern, suffix], 1000);
      assert.equal(result.error?.code, "ETIMEDOUT");
      assert.equal(result.signal, "SIGKILL");
    });
  }

  await t.test("refuses changed package input", () => {
    const changed = path.join(fixture, "changed");
    fs.cpSync(original, changed, { recursive: true });
    fs.chmodSync(path.join(changed, "lib/parse.js"), 0o600);
    fs.appendFileSync(path.join(changed, "lib/parse.js"), "\n");
    assert.throws(() => applyPrototype(changed), /Exact reviewed package bytes required/);
  });

  await t.test("prototype rejects repeated extglob entry points explicitly", () => {
    passed(child(fixture, matchCode + `
      const refused = fn => assert.throws(fn, error =>
        error instanceof SyntaxError && error.code === 'GP_PICOMATCH_REPEATED_EXTGLOB');
      for (const pattern of ['+(*a)', '+(*)', '*(*a)', '*(*)', '**/+(*a).ts',
          '!+(*a)', '@(+(*a)|b)', '+(*?a)', '+(abc|def)', '*(abc|def)']) {
        refused(() => p(pattern));
        refused(() => p.makeRe(pattern));
        refused(() => p.parse(pattern));
      }
      refused(() => p(['**/*.ts', '+(*)']));
      refused(() => p('**/*', { ignore: '+(*)' }));
      refused(() => p('+(*a)', { maxExtglobRecursion: false }));
      refused(() => p('+(*a)', { fastpaths: false, capture: true, windows: true }));
      const posix = createRequire(import.meta.url)(process.argv[1].replace(/index\\.js$/, 'posix.js'));
      refused(() => posix('+(*a)'));
    `, [prototypeEntry]));
  });

  await t.test("ordinary glob, negation, brace, bracket, escape and non-repeated extglob controls", () => {
    passed(child(fixture, matchCode + `
      const slash = String.fromCharCode(92);
      for (const [pattern, candidate, expected, options] of [
        ['**/*.ts', 'src/app.ts', true], ['**/*.ts', 'src/app.js', false],
        ['**/*.{ts,tsx}', 'src/app.tsx', true], ['file[0-9].txt', 'file3.txt', true],
        ['!**/*.test.ts', 'src/app.test.ts', false], ['!**/*.test.ts', 'src/app.ts', true],
        ['@(foo|bar).ts', 'foo.ts', true], ['?(foo).ts', '.ts', true, {dot:true}],
        ['!(*.test).ts', 'app.ts', true], ['!(*.test).ts', 'app.test.ts', false],
        ['**/*.ts', '.hidden/a.ts', false], ['**/*.ts', '.hidden/a.ts', true, {dot:true}],
        ['**/*.TS', 'src/app.ts', true, {nocase:true}],
        ['file' + slash + '+.ts', 'file+.ts', true],
        ['[+](abc)', '+abc', true], ['**/*.ts', 'src\\\\\\\\app.ts', true, {windows:true}]
      ]) assert.equal(p(pattern, options)(candidate), expected, pattern + ' / ' + candidate);
      assert.equal(p(['**/*.ts', '**/*.tsx'])('src/app.tsx'), true);
      assert.equal(p('**/*.ts', {ignore:'**/*.test.ts'})('src/app.test.ts'), false);
      assert.equal(p(slash + '+' + slash + '(abc' + slash + ')')('+(abc)'), true);
    `, [prototypeEntry]));
  });

  await t.test("actual Vite filter uses the private patched dependency", () => {
    passed(child(fixture, `
      import assert from 'node:assert/strict';
      import { createRequire } from 'node:module';
      import { pathToFileURL } from 'node:url';
      const require = createRequire(process.cwd() + '/package.json');
      const vite = require.resolve('vite');
      assert.equal(createRequire(vite).resolve('picomatch'), process.argv[1]);
      const { createFilter } = await import(pathToFileURL(vite).href);
      const normal = createFilter(['**/*.ts','**/*.tsx'], '**/*.test.ts', {resolve:false});
      assert.equal(normal('src/app.tsx'), true);
      assert.equal(normal('src/app.test.ts'), false);
      assert.throws(() => createFilter('+(*a)', undefined, {resolve:false})('a'.repeat(32)+'b'),
        {code:'GP_PICOMATCH_REPEATED_EXTGLOB'});
      assert.throws(() => createFilter(undefined, '+(*a)', {resolve:false})('a'.repeat(32)+'b'),
        {code:'GP_PICOMATCH_REPEATED_EXTGLOB'});
    `, [prototypeEntry], 5000));
  });

  await t.test("actual tinyglobby and fdir preserve scoped file enumeration and refuse repeated extglobs", () => {
    const tree = path.join(fixture, "tree");
    fs.mkdirSync(path.join(tree, "src"), { recursive: true });
    for (const name of ["app.ts", "app.test.ts", "app.js"]) fs.writeFileSync(path.join(tree, "src", name), "");
    passed(child(fixture, `
      import assert from 'node:assert/strict';
      import { createRequire } from 'node:module';
      const require = createRequire(process.cwd() + '/package.json');
      const { glob } = require('tinyglobby');
      const { fdir } = require('fdir');
      for (const name of ['tinyglobby','fdir']) {
        assert.equal(createRequire(require.resolve(name)).resolve('picomatch'), process.argv[1]);
      }
      assert.deepEqual((await glob(['**/*.ts','!**/*.test.ts'], {cwd:process.argv[2]})).sort(), ['src/app.ts']);
      assert.deepEqual(new fdir().withRelativePaths().glob('**/*.ts').crawl(process.argv[2]).sync().sort(),
        ['src/app.test.ts','src/app.ts']);
      await assert.rejects(() => glob('+(*a)', {cwd:process.argv[2]}), {code:'GP_PICOMATCH_REPEATED_EXTGLOB'});
      await assert.rejects(() => glob('**/*', {cwd:process.argv[2], ignore:'+(*a)'}),
        {code:'GP_PICOMATCH_REPEATED_EXTGLOB'});
      assert.throws(() => new fdir().glob('+(*a)').crawl(process.argv[2]).sync(),
        {code:'GP_PICOMATCH_REPEATED_EXTGLOB'});
    `, [prototypeEntry, tree]));
  });

  await t.test("the patch changes only the parser, keeps upstream identity and cannot be applied twice", () => {
    const patchedRows = inventory(prototype);
    assert.deepEqual(patchedRows.filter(line => !line.endsWith("  lib/parse.js\n")),
      originalRows.filter(line => !line.endsWith("  lib/parse.js\n")));
    assert.notEqual(hash(fs.readFileSync(path.join(prototype, "lib/parse.js"))), parserDigest);
    assert.throws(() => applyPrototype(prototype), /Exact reviewed package bytes required/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(prototype, "package.json"))).name, "picomatch");
    assert.equal(JSON.parse(fs.readFileSync(path.join(prototype, "package.json"))).version, "4.0.5");
  });
});
