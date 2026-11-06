import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readServiceMap } from "./build-service.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const config = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8"));
const map = readServiceMap();

// Metadata only: do not start a build, evaluate application modules or install.
function assertQualifiedNode(manifest) {
  assert.equal(manifest.engines?.node, "22.x", "Vercel must select the qualified Node 22 major");
}
function assertQualifiedPnpm(manifest) {
  assert.equal(manifest.packageManager, "pnpm@10.26.1",
    "Vercel must select the qualified pnpm 10.26.1 release");
}
test("root package-manager pin agrees with CI and the real pnpm parser fixtures", () => {
  assertQualifiedPnpm(JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")));
  const workflow = fs.readFileSync(path.join(root, ".github/workflows/qs-source-sync.yml"), "utf8");
  assert.match(workflow, /uses: pnpm\/action-setup@v4\s+with:\s+version: 10\.26\.1(?:\r?\n|$)/);
  const fixtures = fs.readFileSync(path.join(root, "scripts/offline/test-isolated-builder-pnpm-options.cjs"), "utf8");
  assert.match(fixtures, /packageManager:\s*"pnpm@10\.26\.1"/);
  for (const service of Object.values(config.services)) {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, service.root, "package.json"), "utf8"));
    if (Object.hasOwn(manifest, "packageManager")) assertQualifiedPnpm(manifest);
  }
});
for (const packageManager of [undefined, "pnpm@10", "pnpm@10.28.0", "npm@10.26.1", ""]) {
  test(`package-manager metadata rejects an absent or different pin: ${String(packageManager)}`, () => {
    assert.throws(() => assertQualifiedPnpm({ packageManager }), /qualified pnpm 10\.26\.1/);
  });
}
test("root and all twelve frontend build roots pin the qualified Node 22 major", () => {
  for (const directory of [".", ...Object.values(config.services).map(service => service.root)]) {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, directory, "package.json"), "utf8"));
    assertQualifiedNode(manifest);
  }
  const runner = fs.readFileSync(path.join(root, "scripts/vercel/build-service.mjs"), "utf8");
  assert.match(runner, /assert\.equal\(process\.versions\.node\.split\("\."\)\[0\], "22"/);
});
for (const node of [undefined, "26.x", ">=22", "^22", ""]) {
  test(`Node build metadata rejects an absent or unqualified engine: ${String(node)}`, () => {
    assert.throws(() => assertQualifiedNode({ engines: { node } }), /qualified Node 22/);
  });
}

test("only the twelve frontend services are active; no API or binding is implied", () => {
  assert.deepEqual(Object.keys(config.services).sort(), map.services.map(s => s.name).sort());
  assert.equal(config.services["api-server"], undefined);
  assert.deepEqual(Object.keys(config).sort(), ["$schema", "rewrites", "services"]);
  for (const key of ["framework", "buildCommand", "outputDirectory", "installCommand", "functions"]) {
    assert.ok(!Object.hasOwn(config, key));
  }
});

test("reserved API prefixes precede application routes and the root catch-all is last", () => {
  assert.deepEqual(config.rewrites.slice(0, 2), [
    { source: "/api/:path*", destination: { service: "guardian-qs", path: "/api/:path*" } },
    { source: "/api-server/:path*", destination: { service: "guardian-qs", path: "/api-server/:path*" } },
  ]);
  assert.deepEqual(config.rewrites.at(-1), {
    source: "/:path*", destination: { service: "guardian-qs", path: "/:path*" },
  });
  assert.equal(config.rewrites.length, 23);
  assert.equal(new Set(config.rewrites.map(r => r.source)).size, 23);
});

function assertRootEntry(rewrites) {
  const entries = rewrites.filter(rule => rule.source === "/");
  assert.deepEqual(entries, [{
    source: "/", destination: { service: "guardian-qs", path: "/index.html" },
  }], "exact root entry must select Guardian QS index.html");
  assert.ok(rewrites.indexOf(entries[0]) < rewrites.findIndex(rule => rule.source === "/:path*"),
    "exact root entry must precede the generic catch-all");
}
test("exact root entry selects the known HTML asset before the generic catch-all", () => {
  assertRootEntry(config.rewrites);
});
test("root entry contract rejects the previous implicit root lookup", () => {
  assert.throws(() => assertRootEntry(config.rewrites.filter(rule => rule.source !== "/")),
    /exact root entry must select/);
});
for (const [label, destination] of [
  ["implicit directory", { service: "guardian-qs", path: "/" }],
  ["sibling frontend", { service: "guardianposse-grid", path: "/index.html" }],
  ["withheld backend", { service: "api-server", path: "/index.html" }],
]) {
  test(`root entry contract rejects ${label}`, () => {
    const mutated = config.rewrites.map(rule => rule.source === "/" ? { ...rule, destination } : rule);
    assert.throws(() => assertRootEntry(mutated), /exact root entry must select/);
  });
}
test("root entry contract rejects shadowing by the generic catch-all", () => {
  const rootRule = config.rewrites.find(rule => rule.source === "/");
  assert.throws(() => assertRootEntry([
    ...config.rewrites.filter(rule => rule.source !== "/"), rootRule,
  ]), /exact root entry must precede/);
});

const explicitSiblingEntries = new Set([
  "guardianposse-grid", "ai-governance-evidence", "forward-plan-engine", "guardian-crm",
]);
const explicitStaticServices = new Set([
  "guardianposse-grid", "ai-governance-evidence", "forward-plan-engine",
]);
const staticFileMappings = [
  { src: "^/assets/([A-Za-z0-9_-]+\\.[A-Za-z0-9._-]+)$", dest: "/assets/$1" },
  { src: "^/favicon\\.svg$", dest: "/favicon.svg" },
];
function siblingEntryRules(service) {
  return [service.prefix.slice(0, -1), service.prefix].map(source => ({
    source, destination: { service: service.name, path: "/index.html" },
  }));
}
function assertSiblingEntries(rewrites, service) {
  const expected = siblingEntryRules(service);
  const actual = rewrites.filter(rule => expected.some(entry => entry.source === rule.source));
  assert.deepEqual(actual, expected, "both sibling entry forms must select their own index.html");
  const wildcard = rewrites.findIndex(rule => rule.source === `${service.prefix}:path*`);
  const catchAll = rewrites.findIndex(rule => rule.source === "/:path*");
  assert.ok(wildcard >= 0 && catchAll > wildcard &&
    actual.every(entry => rewrites.indexOf(entry) < wildcard),
  "sibling entry forms must precede their wildcard and the root catch-all");
}
for (const service of map.services.filter(item => explicitSiblingEntries.has(item.name))) {
  test(`${service.name}: both exact entry forms select the HTML asset first`, () => {
    assertSiblingEntries(config.rewrites, service);
  });
  test(`${service.name}: entry contract rejects either missing slash variant`, () => {
    for (const entry of siblingEntryRules(service)) {
      assert.throws(() => assertSiblingEntries(
        config.rewrites.filter(rule => rule.source !== entry.source), service),
      /both sibling entry forms/);
    }
  });
  test(`${service.name}: entry contract rejects implicit, cross-app and backend targets`, () => {
    for (const entry of siblingEntryRules(service)) {
      for (const destination of [
        { service: service.name, path: "/" },
        { service: "guardian-qs", path: "/index.html" },
        { service: "api-server", path: "/index.html" },
      ]) {
        assert.throws(() => assertSiblingEntries(config.rewrites.map(rule =>
          rule.source === entry.source ? { ...rule, destination } : rule), service),
        /both sibling entry forms/);
      }
    }
  });
  test(`${service.name}: entry contract rejects wildcard shadowing`, () => {
    const entries = siblingEntryRules(service);
    const actual = config.rewrites.filter(rule => entries.some(entry => entry.source === rule.source));
    assert.throws(() => assertSiblingEntries([
      ...config.rewrites.filter(rule => !actual.includes(rule)), ...actual,
    ], service), /must precede/);
  });
  test(`${service.name}: documentary asset, deep and reserved lookups remain unchanged`, () => {
    for (const suffix of ["assets/example.js", "pipeline", "collect", "api/jobs", "src/main.tsx"]) {
      const pathname = service.prefix + suffix;
      assert.deepEqual(lookup(pathname), {
        service: service.name, path: "/" + suffix, originalPath: pathname,
      });
    }
    assert.deepEqual(lookup(service.prefix.slice(0, -1) + "-other/"), {
      service: "guardian-qs", path: service.prefix.slice(0, -1) + "-other/",
      originalPath: service.prefix.slice(0, -1) + "-other/",
    });
  });
}

for (const service of map.services) {
  test(`${service.name}: build root, prefix mapping and static-only route boundary`, () => {
    const actual = config.services[service.name];
    assert.deepEqual(Object.keys(actual).sort(), [
      "buildCommand", "framework", "installCommand", "outputDirectory", "root", "routes",
    ]);
    assert.equal(actual.root, `artifacts/${service.name}`);
    assert.equal(actual.framework, "vite");
    assert.equal(actual.outputDirectory, "dist/public");
    assert.equal(actual.buildCommand, `node ../../scripts/vercel/build-service.mjs ${service.name}`);
    assert.equal(actual.installCommand,
      "pnpm install --frozen-lockfile --ignore-scripts --config.ignore-pnpmfile=true");
    if (service.prefix !== "/") {
      const matches = config.rewrites.filter(r => r.destination.service === service.name);
      assert.deepEqual(matches, [
        ...(explicitSiblingEntries.has(service.name) ? siblingEntryRules(service) : []), {
        source: `${service.prefix}:path*`,
        destination: { service: service.name, path: "/:path*" },
      }]);
    }
    const hasStaticMappings = explicitStaticServices.has(service.name);
    assert.equal(actual.routes.length, hasStaticMappings ? 8 : 6);
    assert.deepEqual(actual.routes[0], {
      src: "^/(?:api|api-server)(?:/.*)?$", status: 503,
    });
    assert.equal(actual.routes[1].status, 404);
    if (hasStaticMappings) assert.deepEqual(actual.routes.slice(2, 4), staticFileMappings);
    const tail = actual.routes.slice(hasStaticMappings ? 4 : 2);
    assert.deepEqual(tail, [
      { handle: "filesystem" },
      { src: "^/assets(?:/.*)?$", status: 404 },
      { src: "^/.*\\.[^/]+$", status: 404 },
      { src: "^/(.*)$", dest: "/index.html" },
    ]);
    const deny = new RegExp(actual.routes[1].src);
    for (const forbidden of [
      "/.git/config", "/.env", "/.env.production", "/src/main.tsx",
      "/scripts/run", "/node_modules/example", "/lib/internal",
      "/formal/ROOT", "/package.json", "/source-manifest.json", "/vercel.json",
      "/downloads/gp-rtos/install.kit", "/field-toolkit/stop.sh",
    ]) assert.ok(deny.test(forbidden), `explicitly withheld path: ${forbidden}`);
  });
}

// Documentary route-lookup model only. It does not emulate Vercel's full
// router, URL decoding, authentication, deployment protection or HTTP runtime.
function lookup(pathname) {
  for (const rule of config.rewrites) {
    if (!rule.source.endsWith(":path*")) {
      if (pathname === rule.source) return {
        service: rule.destination.service,
        path: rule.destination.path,
        originalPath: pathname,
      };
      continue;
    }
    const stem = rule.source.slice(0, -":path*".length);
    const base = stem === "/" ? "" : stem.slice(0, -1);
    if (base && pathname !== base && !pathname.startsWith(`${base}/`)) continue;
    const suffix = pathname.slice(base.length).replace(/^\//, "");
    return {
      service: rule.destination.service,
      path: rule.destination.path.replace(":path*", suffix),
      originalPath: pathname,
    };
  }
}

for (const [pathname, expectedService, expectedLookup] of [
  ["/", "guardian-qs", "/index.html"],
  ["/index.html", "guardian-qs", "/index.html"],
  ["/dashboard", "guardian-qs", "/dashboard"],
  ["/guardianposse-grid", "guardianposse-grid", "/index.html"],
  ["/guardianposse-grid/", "guardianposse-grid", "/index.html"],
  ["/ai-governance-evidence", "ai-governance-evidence", "/index.html"],
  ["/ai-governance-evidence/", "ai-governance-evidence", "/index.html"],
  ["/forward-plan-engine", "forward-plan-engine", "/index.html"],
  ["/forward-plan-engine/", "forward-plan-engine", "/index.html"],
  ["/guardian-crm", "guardian-crm", "/index.html"],
  ["/guardian-crm/", "guardian-crm", "/index.html"],
  ["/guardianposse-grid/pipeline", "guardianposse-grid", "/pipeline"],
  ["/guardianposse-grid/assets/example.js", "guardianposse-grid", "/assets/example.js"],
  ["/talent-scout/", "kojie-talent-scout", "/"],
  ["/talent-scout/workspace", "kojie-talent-scout", "/workspace"],
  ["/guardian-crm/accounts/123", "guardian-crm", "/accounts/123"],
  ["/sovereign-wl-composer/workspace.html", "sovereign-wl-composer", "/workspace.html"],
  ["/verified-legal-ai/demo", "verified-legal-ai", "/demo"],
  ["/ai-governance-evidence/collect", "ai-governance-evidence", "/collect"],
  ["/api", "guardian-qs", "/api/"],
  ["/api/jobs/123", "guardian-qs", "/api/jobs/123"],
  ["/api-server/api/jobs/123", "guardian-qs", "/api-server/api/jobs/123"],
  ["/talent-scout-other", "guardian-qs", "/talent-scout-other"],
  ["/guardian-crm-other/", "guardian-qs", "/guardian-crm-other/"],
]) {
  test(`documentary service lookup: ${pathname}`, () => {
    assert.deepEqual(lookup(pathname), {
      service: expectedService, path: expectedLookup, originalPath: pathname,
    });
  });
}

test("documentary root lookup preserves the browser path rather than redirecting to index.html", () => {
  assert.deepEqual(lookup("/"), {
    service: "guardian-qs", path: "/index.html", originalPath: "/",
  });
  assert.equal(Object.hasOwn(config, "redirects"), false);
  for (const path of ["/api", "/api/jobs", "/api-server/api/jobs"]) {
    assert.notEqual(lookup(path).path, "/index.html", "reserved API is never the root HTML entry");
  }
});

// Source-contract model only: a direct static destination terminates selection.
// The local existence set below is synthetic, not a Vercel filesystem emulator.
function staticSelection(routes, pathname, exists) {
  for (const rule of routes) {
    if (rule.handle === "filesystem") {
      if (exists.has(pathname)) return { kind: "file", path: pathname };
      continue;
    }
    const pattern = new RegExp(rule.src);
    if (!pattern.test(pathname)) continue;
    if (rule.status) return { kind: "status", status: rule.status };
    const destination = pathname.replace(pattern, rule.dest);
    return exists.has(destination)
      ? { kind: "file", path: destination }
      : { kind: "status", status: 404 };
  }
}
for (const service of map.services.filter(item => explicitStaticServices.has(item.name))) {
  test(`${service.name}: direct asset and favicon mappings select only service-local files`, () => {
    const routes = config.services[service.name].routes;
    assert.deepEqual(routes.slice(2, 4), staticFileMappings);
    const exists = new Set(["/assets/index-example.js", "/assets/index-example.css", "/favicon.svg"]);
    for (const file of exists) {
      const selected = lookup(service.prefix.slice(0, -1) + file);
      assert.equal(selected.service, service.name);
      assert.equal(selected.path, file);
      assert.deepEqual(staticSelection(routes, selected.path, exists), { kind: "file", path: file });
    }
  });
  test(`${service.name}: static selection never substitutes HTML for a missing asset`, () => {
    const routes = config.services[service.name].routes;
    const exists = new Set(["/index.html"]);
    for (const pathname of ["/assets/absent.js", "/assets/absent.css", "/favicon.svg", "/assets/no-extension"]) {
      assert.deepEqual(staticSelection(routes, pathname, exists), { kind: "status", status: 404 });
    }
  });
  test(`${service.name}: static mapping rejects traversal, nested and nonliteral asset paths`, () => {
    const pattern = new RegExp(staticFileMappings[0].src);
    for (const pathname of ["/assets/../src/main.tsx", "/assets/%2e%2e/main.js",
      "/assets/.env", "/assets/nested/chunk.js", "/assets/a.js/extra", "/assets//a.js"]) {
      assert.equal(pattern.test(pathname), false);
    }
    // Literal source matching only; normalization/URL decoding requires deployed tests.
  });
  test(`${service.name}: static candidate preserves API/source denials and deep-link selection`, () => {
    const routes = config.services[service.name].routes;
    const exists = new Set(["/index.html", "/api/jobs", "/src/main.tsx", "/downloads/install.kit"]);
    for (const pathname of ["/api", "/api/jobs", "/api-server/jobs"]) {
      assert.deepEqual(staticSelection(routes, pathname, exists), { kind: "status", status: 503 });
    }
    for (const pathname of ["/src/main.tsx", "/downloads/install.kit", "/.env", "/vercel.json"]) {
      assert.deepEqual(staticSelection(routes, pathname, exists), { kind: "status", status: 404 });
    }
    assert.deepEqual(staticSelection(routes, "/workspace", exists), { kind: "file", path: "/index.html" });
  });
}

test("SPA fallback model does not turn missing assets or a withheld API into HTML success", () => {
  const routes = config.services["guardian-qs"].routes;
  function response(pathname, exists = false) {
    for (const rule of routes) {
      if (rule.handle === "filesystem") {
        if (exists) return "file";
      } else if (new RegExp(rule.src).test(pathname)) {
        return rule.status || rule.dest;
      }
    }
  }
  assert.equal(response("/dashboard"), "/index.html");
  assert.equal(response("/assets/present.js", true), "file");
  for (const url of ["/assets/missing.js", "/assets/missing", "/missing.pdf", "/missing.css"]) {
    assert.equal(response(url), 404);
  }
  for (const url of ["/api", "/api/jobs", "/api-server/api/jobs"]) {
    assert.equal(response(url, true), 503);
  }
  assert.equal(response("/downloads/install.kit", true), 404);
});
