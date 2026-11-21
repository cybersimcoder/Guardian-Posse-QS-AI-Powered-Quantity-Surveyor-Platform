import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { buildComposerPilot } from "./build-composer-pilot.mjs";
import { syntheticEnvironment } from "../../artifacts/api-server/src/composer/composer-test-fixture.mjs";

const env = () => ({ ...syntheticEnvironment(), GP_QS_COMPOSER_DEPLOYMENT_BUILD: "1" });
const service = "sovereign-wl-composer";
const entry = `/${service}/workspace.html`;
const output = root => path.join(root, "dist/composer-vercel-output");
function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "composer-pilot-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dist = path.join(root, `artifacts/${service}/dist/public`);
  const frontend = () => {
    fs.mkdirSync(path.join(dist, "assets"), { recursive: true });
    fs.writeFileSync(path.join(dist, "index.html"), '<title>Composer</title><script src="./assets/main-a.js"></script>');
    fs.writeFileSync(path.join(dist, "workspace.html"), '<title>Workspace</title><script src="./assets/workspace-b.js"></script>');
    for (const file of ["main-a", "workspace-b"]) fs.writeFileSync(path.join(dist, `assets/${file}.js`), "void 0;");
    fs.writeFileSync(path.join(dist, "private.txt"), "not published");
  };
  return { root, dist, frontend, bundle: async () => Buffer.from("module.exports = {};\n") };
}

test("separate package resolves direct workspace links and only serves Composer", async t => {
  const { root, frontend, bundle } = fixture(t);
  const original = fs.readFileSync(new URL("../../vercel.json", import.meta.url));
  const result = await buildComposerPilot(env(), { root, frontend, bundle });
  const dir = path.join(output(root), "output");
  const { routes } = JSON.parse(fs.readFileSync(path.join(dir, "config.json")));
  function resolve(url, method = "GET") {
    const { pathname } = new URL(url, "https://composer.example");
    for (const route of routes) {
      if (route.handle === "filesystem") {
        if (fs.existsSync(path.join(dir, "static", pathname)) &&
          fs.statSync(path.join(dir, "static", pathname)).isFile()) return pathname;
      } else if (!route.continue && new RegExp(route.src).test(pathname) &&
        (!route.methods || route.methods.includes(method))) return route.dest ?? route.status;
    }
  }
  assert.equal(resolve(entry + "?workspace=pilot"), entry);
  assert.match(fs.readFileSync(path.join(dir, "static", entry), "utf8"), /<title>Workspace<\/title>.*\/sovereign-wl-composer\/assets\/workspace-b\.js/);
  assert.equal(resolve(`/${service}/launch`), `/${service}/index.html`);
  assert.equal(resolve(`/${service}/assets/nonexistent.js`), 404);
  assert.equal(resolve("/platform"), 404);
  assert.equal(resolve("/api/white-label-customers/me"), "/api/composer");
  assert.equal(resolve("/api/white-label-customers/me", "POST"), 503);
  assert.equal(resolve("/api/white-label-customers/pilot/users"), 503);
  assert.equal(resolve("/api/white-label-customers/pilot/telemetry"), 503);
  assert.equal(resolve("/api/composer"), 503);
  assert.equal(resolve("/api/customer/projects"), 503);
  assert.equal(result.productionReady, false);
  assert.ok(result.files.every(file => !file.path.endsWith("private.txt")));
  for (const file of result.files) {
    const bytes = fs.readFileSync(path.join(dir, file.path));
    assert.equal(bytes.length, file.bytes);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), file.sha256);
  }
  assert.deepEqual(fs.readFileSync(new URL("../../vercel.json", import.meta.url)), original);
  await assert.rejects(buildComposerPilot(env(), { root, frontend, bundle }), /EEXIST/);
});

test("packaging stays off without compatible configuration and writes nothing", async t => {
  const { root } = fixture(t);
  await assert.rejects(buildComposerPilot(syntheticEnvironment(), { root }), /default-off/);
  await assert.rejects(buildComposerPilot({ ...env(), GP_COMPOSER_ORIGIN: "https://wrong.example" }, { root }), /configuration refused/);
  assert.equal(fs.existsSync(output(root)), false);
});

for (const [label, mutate, error] of [
  ["missing entry", dist => fs.unlinkSync(path.join(dist, "workspace.html")), /nonempty frontend/],
  ["missing workspace script", dist => fs.unlinkSync(path.join(dist, "assets/workspace-b.js")), /missing or excluded/],
  ["linked asset", dist => fs.linkSync(path.join(dist, "assets/main-a.js"), path.join(dist, "assets/other.js")), /hardlinked/],
]) test(`refuses a ${label} and leaves the private candidate incomplete`, async t => {
  const { root, dist, frontend, bundle } = fixture(t);
  await assert.rejects(buildComposerPilot(env(), { root, frontend: () => { frontend(); mutate(dist); }, bundle }), error);
  assert.equal(JSON.parse(fs.readFileSync(path.join(output(root), "qualification.json"))).status, "INCOMPLETE");
  assert.equal(fs.existsSync(path.join(output(root), "output")), false);
});
