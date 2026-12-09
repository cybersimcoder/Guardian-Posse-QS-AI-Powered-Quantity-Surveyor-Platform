import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readServiceMap } from "./build-service.mjs";
import { createStaticConfiguration, createStaticPlan, readPublicationPolicy } from "./build-static-site.mjs";
import { configurationForProfile, MULTI_APP_PROFILE } from "./deployment-profile.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = name => fs.readFileSync(path.join(root, name), "utf8");
// Check the actual explicit selection, then retain all twelve-app assertions
// against the multi-app root or its frozen non-selected reference.
const config = configurationForProfile(MULTI_APP_PROFILE, root);
const map = readServiceMap();
const policy = readPublicationPolicy();

function assertQualifiedNode(manifest, expected = "22.x") {
  assert.equal(manifest.engines?.node, expected, "Vercel must select the qualified Node 22 engine policy");
}
function assertQualifiedPnpm(manifest) {
  assert.equal(manifest.packageManager, "pnpm@10.26.1", "qualified pnpm 10.26.1 release required");
}

test("root package-manager pin agrees with CI and retained offline parser definitions", () => {
  assertQualifiedPnpm(JSON.parse(read("package.json")));
  assert.match(read(".github/workflows/qs-source-sync.yml"),
    /uses: pnpm\/action-setup@v4\s+with:\s+version: 10\.26\.1(?:\r?\n|$)/);
  assert.match(read("scripts/offline/test-isolated-builder-pnpm-options.cjs"),
    /packageManager:\s*"pnpm@10\.26\.1"/);
  for (const service of map.services) {
    const manifest = JSON.parse(read(`artifacts/${service.name}/package.json`));
    if (Object.hasOwn(manifest, "packageManager")) assertQualifiedPnpm(manifest);
  }
});
for (const packageManager of [undefined, "pnpm@10", "pnpm@10.28.0", "npm@10.26.1", ""]) {
  test(`rejects absent or different package-manager pin: ${String(packageManager)}`, () => {
    assert.throws(() => assertQualifiedPnpm({ packageManager }), /qualified pnpm/);
  });
}
test("root and twelve frontend manifests retain Node 22", () => {
  for (const directory of [".", ...map.services.map(service => `artifacts/${service.name}`)]) {
    assertQualifiedNode(JSON.parse(read(`${directory}/package.json`)),
      directory === "." ? ">=22.23.4 <23" : "22.x");
  }
  assert.match(read("scripts/vercel/build-service.mjs"),
    /assert\.equal\(process\.versions\.node\.split\("\."\)\[0\], "22"/);
});
for (const node of [undefined, "26.x", ">=22", "^22", ""]) {
  test(`rejects absent or unqualified Node engine: ${String(node)}`, () => {
    assert.throws(() => assertQualifiedNode({ engines: { node } }), /qualified Node 22/);
  });
}
for (const node of [undefined, "22.x", ">=22", ">=22.23.3 <23", ">=22.23.4", "^22.23.4", ""]) {
  test(`workspace rejects a relaxed runtime floor or major ceiling: ${String(node)}`, () => {
    assert.throws(() => assertQualifiedNode({ engines: { node } }, ">=22.23.4 <23"), /qualified Node 22/);
  });
}

function assertConfiguration(candidate) {
  assert.deepEqual(candidate, createStaticConfiguration(map, policy),
    "only the complete static-only configuration is selected");
}
test("single static output exactly matches the versioned publication policy", () => {
  assertConfiguration(config);
  assert.deepEqual(Object.keys(config).sort(), [
    "$schema", "buildCommand", "framework", "installCommand", "outputDirectory", "routes",
  ]);
  assert.equal(config.framework, null);
  assert.equal(config.outputDirectory, "dist/vercel-static/public");
  assert.equal(config.buildCommand, "node scripts/vercel/build-static-site.mjs --build");
  assert.equal(config.installCommand,
    "pnpm install --frozen-lockfile --ignore-scripts --config.ignore-pnpmfile=true");
  assert.equal(policy.siblingEntryMode, "INTERNAL_HTML_REWRITE_PRESERVE_BROWSER_URL");
  assert.ok(config.routes.every(route =>
    !route.headers || !Object.keys(route.headers).some(key => key.toLowerCase() === "location")));
  assert.ok(config.routes.every(route => !route.status || route.status < 300 || route.status >= 400));
});
for (const [key, value] of [
  ["services", { "api-server": { root: "artifacts/api-server" } }],
  ["functions", {}], ["bindings", []], ["rewrites", []],
  ["buildCommand", "pnpm run build"], ["outputDirectory", "."],
  ["installCommand", "pnpm install"], ["framework", "express"],
]) {
  test(`configuration rejects unexpected ${key}`, () => {
    assert.throws(() => assertConfiguration({ ...config, [key]: value }));
  });
}
test("fixed plan retains all twelve existing guarded frontend plans, not the API", () => {
  const plan = createStaticPlan();
  assert.equal(plan.builds.length, 11);
  assert.deepEqual(plan.builds.map(build => build.service), map.services.map(service => service.name));
  assert.ok(!plan.builds.some(build => build.service === "api-server"));
  assert.deepEqual(map.bindings, []);
  assert.equal(map.productionReady, false);
  assert.equal(map.withheldServices[0].status, "BLOCKED_PENDING_REQUEST_GRAPH_QUALIFICATION");
  assert.equal(plan.publicOutput, config.outputDirectory);
});

// Documentary literal-path selection only. This is not Vercel's compiled
// router, filesystem, URL normalization, HTTP server, or authentication layer.
function select(pathname, present = new Set()) {
  for (const rule of config.routes) {
    if (rule.handle === "filesystem") {
      if (present.has(pathname)) return { file: pathname };
      continue;
    }
    const pattern = new RegExp(rule.src);
    if (!pattern.test(pathname)) continue;
    if (rule.status) return { status: rule.status, ...(rule.headers ? { headers: rule.headers } : {}) };
    return { html: pathname.replace(pattern, rule.dest) };
  }
}

for (const service of map.services) {
  const prefix = service.prefix === "/" ? "" : service.prefix.slice(0, -1);
  test(`${service.name}: own HTML entry, deep route and bundled assets retain full public prefix`, () => {
    const entry = `${service.prefix}index.html`;
    const js = `${service.prefix}assets/index-example.js`;
    const css = `${service.prefix}assets/index-example.css`;
    const present = new Set([entry, js, css]);
    assert.deepEqual(select(entry, present), { file: entry });
    assert.deepEqual(select(js, present), { file: js });
    assert.deepEqual(select(css, present), { file: css });
    assert.deepEqual(select(`${service.prefix}workspace`, present), { html: entry });
    assert.deepEqual(select(service.prefix, present), { html: entry });
  });
  test(`${service.name}: missing resources never become HTML success`, () => {
    for (const suffix of ["assets/missing.js", "assets/missing.css", "assets/missing",
      "favicon.svg", "missing.pdf", "nested/missing.png"]) {
      assert.deepEqual(select(`${service.prefix}${suffix}`), { status: 404 });
    }
  });
  test(`${service.name}: exclusions precede even synthetic existing files`, () => {
    for (const suffix of ["api", "api/jobs", "api-server/jobs"]) {
      const pathname = `${service.prefix}${suffix}`;
      assert.deepEqual(select(pathname, new Set([pathname])), { status: 503 });
    }
    for (const suffix of [".git/config", ".env", ".env.production", "src/main.tsx",
      "scripts/run", "lib/internal", "formal/ROOT", "node_modules/example",
      "package.json", "pnpm-lock.yaml", "source-manifest.json", "vercel.json",
      "downloads/install.kit", "field-toolkit/stop.sh", "packets/evidence.zip",
      "testbed/telemetry.jsonl", "oscal/report.json", "bridge/whitepaper.pdf",
      "maintenance/power.html"]) {
      const pathname = `${service.prefix}${suffix}`;
      assert.deepEqual(select(pathname, new Set([pathname])), { status: 404 });
    }
  });
  if (prefix) {
    test(`${service.name}: slashless entry selects HTML internally before filesystem lookup`, () => {
      assert.deepEqual(select(prefix, new Set([prefix])), { html: `${service.prefix}index.html` });
      const rule = config.routes.find(candidate => candidate.src === `^${prefix}$`);
      assert.deepEqual(rule, { src: `^${prefix}$`, dest: `${service.prefix}index.html` });
      assert.ok(config.routes.indexOf(rule) < config.routes.findIndex(candidate => candidate.handle === "filesystem"));
      assert.deepEqual(select(`${prefix}-other/workspace`), { html: "/index.html" });
    });
    for (const query of ["?invite=synthetic", "?state=synthetic%2Bvalue&return=%2Fworkspace",
      "?duplicate=one&duplicate=two&empty="]) {
      test(`${service.name}: documentary query-bearing entry ${query}`, () => {
        // This checks pathname selection and the absence of our redirect only.
        // Real HTTP/browser acceptance must verify original path/query text,
        // duplicate parameters, encoding, empty values and no Location header.
        // No synthetic URL object is evidence that Vercel preserves a query.
        const requested = new URL(`https://static.invalid${prefix}${query}`);
        assert.deepEqual(select(requested.pathname), { html: `${service.prefix}index.html` });
        assert.ok(!config.routes.some(rule => rule.headers &&
          Object.keys(rule.headers).some(key => key.toLowerCase() === "location")));
      });
    }
  }
}

test("root remains a root HTML fallback, not a redirect to index.html", () => {
  assert.deepEqual(select("/"), { html: "/index.html" });
  assert.deepEqual(select("/dashboard"), { html: "/index.html" });
  assert.deepEqual(config.routes.at(-1), { src: "^/(.*)$", dest: "/index.html" });
});
test("literal encoded separator/dot and backslash paths fail closed", () => {
  for (const pathname of ["/%2e%2e/src", "/guardian-crm/%2Fapi",
    "/guardianposse-grid/%5csrc", "/%25encoded", "/%00", "/bad\\path"]) {
    assert.deepEqual(select(pathname, new Set([pathname])), { status: 404 });
  }
});
test("test models carry explicit non-runtime qualification", () => {
  assert.equal(policy.qualification, "SOURCE_DEFINITION_NOT_EXECUTION_OR_DEPLOYMENT_ACCEPTANCE");
  assert.equal(createStaticPlan().qualification, "PLAN_ONLY_NOT_BUILD_OR_DEPLOYMENT_EVIDENCE");
  assert.equal(policy.productionReady, false);
});
