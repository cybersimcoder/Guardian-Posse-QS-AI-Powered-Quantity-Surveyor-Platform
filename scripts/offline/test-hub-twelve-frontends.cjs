"use strict";
// Read-only source parity, not native startup or application acceptance.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const { products } = require("./mac-isolated-build-source.cjs");
const root = path.resolve(__dirname, "../..");
test("the delivered Jacob frontend carries the approved character icon", () => {
  const app = path.join(root, "artifacts/guardian-qs");
  assert.ok(fs.readFileSync(path.join(app,"index.html"),"utf8").includes("jacob-icons/jacob-32.png"));
  assert.deepEqual(fs.readFileSync(path.join(app,"public/jacob-icons/jacob-32.png")),
    fs.readFileSync(path.join(root,"lib/brand-tokens/assets/jacob/jacob-32.png")));
});
const read = name => fs.readFileSync(path.join(root, name), "utf8");
const start = read("scripts/offline/start.sh");
const siblings = [...start.matchAll(/^\s+"([\w-]+):(\d+):(\/[^"]+\/)"$/gm)]
  .map(([, dir, port, basePath]) => ({ dir, port: Number(port), basePath }));
test("unified builds deliver one frontend while retaining the historical listener inventory", () => {
  const built = products(root);
  const served = ["guardian-qs", ...siblings.map(p => p.dir)];
  assert.equal(built.length, 1); assert.equal(served.length, 11);
  assert.equal(new Set(served).size, 11);
  assert.ok(!served.includes("bfs-recruiter-guide-reference"));
  assert.deepEqual(built.map(p => p.dir), ["guardian-qs"]);
  assert.ok(start.includes('[ "$_JACOB_SINGLE_FRONTEND" = 0 ]'));
  assert.deepEqual([5173, ...siblings.map(p => p.port)].sort((a, b) => a - b),
    Array.from({ length: 12 }, (_, i) => 5173 + i).filter(port => port !== 5175));
  for (const product of built) {
    const pkg = JSON.parse(read(`artifacts/${product.dir}/package.json`));
    assert.ok(pkg.scripts.build && pkg.scripts.serve, product.dir);
    if (product.dir !== "guardian-qs")
      assert.equal(siblings.find(p => p.dir === product.dir).basePath, product.basePath);
  }
});
test("all ten siblings have collision checks, local routing, readiness and operator URLs", () => {
  const collisions = read("scripts/offline/check-hub-port-collisions.sh");
  const installer = read("scripts/offline/install-mac-hub.sh");
  const resolver = read("artifacts/guardian-qs/src/lib/hubUrl.ts");
  const web = installer.match(/WEB_SURFACES=\(([\s\S]*?)\n\)/)[1];
  assert.equal([...web.matchAll(/"http:\/\/localhost:/g)].length, 11);
  for (const { dir, port, basePath } of siblings) {
    assert.ok(collisions.includes(`"${dir}:${port}"`), `collision check: ${dir}`);
    assert.ok(web.includes(`"http://localhost:${port}${basePath}"`), `readiness: ${dir}`);
    assert.ok(start.includes(`http://localhost:${port}${basePath}`), `operator URL: ${dir}`);
    assert.match(resolver, new RegExp(`\\["${basePath.slice(0, -1)}",\\s*${port}\\]`), `routing: ${dir}`);
  }
  assert.ok(start.includes('for _entry in "${SIBLING_CONFIG[@]}"; do'));
  assert.ok(start.includes('_poll_url "http://localhost:${_port}${_base}"'));
  assert.match(start, /start_logged "\$\{_app\}" env BASE_PATH="\$\{_base\}" PORT="\$\{_port\}"/);
  assert.ok(start.includes('run serve --host 127.0.0.1 --strictPort'));
});
test("full startup remains the default and core-only stays an explicit reduced mode", () => {
  assert.ok(start.includes('if [[ "${CORE_ONLY:-0}" != "1" ]]'));
  assert.ok(start.includes("(CORE_ONLY=1: sibling applications are not started;"));
  assert.ok(!start.includes("export CORE_ONLY=0"), "do not silently overwrite operator configuration");
});
test("transport inventory and source completeness guard agree on current applications", async () => {
  const { hubApps } = await import("./check-full-hub-links.mjs");
  const { moduleIds } = require("../jacob/packaging-inputs.cjs").delivery(root);
  assert.deepEqual(hubApps.map(([id]) => id).sort(), ["guardian-qs", ...moduleIds].sort());
  const helper = read("scripts/offline/lib/hub-platform-sources.sh");
  const names = helper.match(/local apps=\(([\s\S]*?)\n\s*\)/)[1].trim().split(/\s+/);
  assert.deepEqual(names.sort(), hubApps.map(([id]) => id).sort());
  assert.ok(helper.includes('FULL_PLATFORM_SOURCE_PRESENT ${#apps[@]}'));
});
