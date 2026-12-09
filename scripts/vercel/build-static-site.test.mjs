import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { readServiceMap, createBuildPlan } from "./build-service.mjs";
import { configurationForProfile, MULTI_APP_PROFILE } from "./deployment-profile.mjs";
import {
  assembleStaticOutputs, createStaticConfiguration, createStaticPlan,
  readPublicationPolicy, runStaticBuild, shouldPublish, qualifyHtmlResources, validateStaticPlan,
} from "./build-static-site.mjs";

// Dormant definitions. Running this file is a separately authorized operation:
// it imports only the metadata/build helpers and creates disposable synthetic
// filesystem trees. It must never invoke the real frontend build plans.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const map = readServiceMap();
const policy = readPublicationPolicy();
const sha = value => createHash("sha256").update(value).digest("hex");

function put(directory, relative, content) {
  const filename = path.join(directory, relative);
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  fs.writeFileSync(filename, content);
  return filename;
}
function fixture(t) {
  const temporary = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-static-fixture-"));
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
  const specs = map.services.map((service, i) => {
    const directory = path.join(temporary, `input-${i}`);
    fs.mkdirSync(directory);
    put(directory, "index.html",
      `<!doctype html><html><head><script type="module" src="${service.prefix}assets/index-example.js"></script>` +
      `<link rel="stylesheet" href="${service.prefix}assets/index-example.css">` +
      '<link rel="icon" href="./favicon.svg"></head><body><div id="root"></div></body></html>');
    put(directory, "assets/index-example.js", "// synthetic file; never evaluated\n");
    put(directory, "assets/index-example.css", '@font-face{src:url("./font-example.woff2")}');
    put(directory, "assets/font-example.woff2", "synthetic font bytes, not browser qualification");
    put(directory, "favicon.svg", "<svg xmlns=\"http://www.w3.org/2000/svg\"/>");
    put(directory, "downloads/operator.mjs", "// withheld synthetic operator artifact\n");
    put(directory, "packets/private.json", '{"synthetic":true}');
    return { name: service.name, prefix: service.prefix, directory };
  });
  return { temporary, specs, container: path.join(temporary, "assembled") };
}
function inputSnapshot(specs) {
  const result = [];
  function walk(directory, relative, owner) {
    for (const name of fs.readdirSync(directory).sort()) {
      const filename = path.join(directory, name);
      const child = relative ? `${relative}/${name}` : name;
      const stat = fs.lstatSync(filename);
      if (stat.isDirectory()) walk(filename, child, owner);
      else if (stat.isSymbolicLink()) result.push([owner, child, "symlink", fs.readlinkSync(filename)]);
      else result.push([owner, child, stat.mode, sha(fs.readFileSync(filename))]);
    }
  }
  for (const spec of specs) walk(spec.directory, "", spec.name);
  return result;
}
function rejectWithoutAssembly(f, expected) {
  const before = inputSnapshot(f.specs);
  assert.throws(() => assembleStaticOutputs(f.specs, f.container), expected);
  assert.equal(fs.existsSync(f.container), false, "invalid inputs never create an assembly directory");
  assert.deepEqual(inputSnapshot(f.specs), before, "rejection does not repair or mutate input files");
}

test("plan is exactly the twelve existing guarded frontend plans", () => {
  const plan = createStaticPlan();
  assert.deepEqual(plan.builds, map.services.map(service => createBuildPlan(service.name)));
  assert.equal(plan.outputContainer, "dist/vercel-static");
  assert.equal(plan.publicOutput, "dist/vercel-static/public");
  assert.equal(plan.qualification, "PLAN_ONLY_NOT_BUILD_OR_DEPLOYMENT_EVIDENCE");
});
test("pure validation rejects a noncanonical plan without an execution dependency", () => {
  for (const mutation of [
    { outputContainer: "artifacts/api-server" },
    { builds: [] },
    { builds: [{ service: "api-server" }] },
    { publicOutput: "." },
  ]) {
    assert.throws(() => validateStaticPlan({ ...createStaticPlan(), ...mutation }),
      /only the current fixed frontend plan/);
  }
});
test("orchestration rejects each invalid plan with zero fail-closed executor calls", () => {
  for (const mutation of [
    { outputContainer: "artifacts/api-server" }, { builds: [] },
    { builds: [{ service: "api-server" }] }, { publicOutput: "." },
  ]) {
    let calls = 0;
    const refuse = () => {
      calls++;
      throw new Error("test executor refuses all builds");
    };
    assert.throws(() => runStaticBuild({ ...createStaticPlan(), ...mutation }, refuse),
      /only the current fixed frontend plan/);
    assert.equal(calls, 0);
  }
});
test("an omitted executor cannot fall back to the real frontend builder", () => {
  assert.throws(() => runStaticBuild(createStaticPlan()), /explicit frontend executor required/);
});
test("source declares explicit CLI modes and absent-output gates before child launches", () => {
  const source = fs.readFileSync(path.join(root, "scripts/vercel/build-static-site.mjs"), "utf8");
  assert.match(source, /args\.length === 1 && \["--plan", "--build"\]\.includes\(args\[0\]\)/);
  assert.ok(source.indexOf("if (args[0] === \"--plan\")") <
    source.indexOf("else runStaticBuild(plan, runBuildPlan)"));
  assert.ok(source.indexOf("for (const build of plan.builds) requireAbsent") <
    source.indexOf("for (const build of plan.builds) executeFrontend"));
  assert.ok(source.indexOf("for (const build of plan.builds) executeFrontend") <
    source.indexOf("return assembleStaticOutputs(specs, container, policy)"));
  assert.equal((source.match(/runStaticBuild\(plan, runBuildPlan\)/g) ?? []).length, 1);
  assert.match(source, /export function runStaticBuild\(plan, executeFrontend\)/);
  assert.doesNotMatch(source, /executeFrontend\s*=/);
  assert.doesNotMatch(source, /\b(?:fetch|setInterval|setTimeout|createServer|execSync)\s*\(/);
  assert.doesNotMatch(source, /\.listen\s*\(|(?:from|import\()\s*["'][^"']*(?:api-server|vite|clerk|\/db)/);
  assert.match(source, /if \(process\.argv\[1\] && pathToFileURL/);
});

for (const relative of ["index.html", "favicon.svg", "guardian-posse-logo.png",
  "assets/index-example.js", "assets/style.css", "assets/nested/icon.svg", "assets/font.woff2"]) {
  test(`publication includes reviewed frontend output: ${relative}`, () => {
    assert.equal(shouldPublish(relative, "guardian-crm", policy), true);
  });
}
for (const relative of ["../escape.js", "/index.html", "assets/../src/main.js",
  "assets/%2e%2e/escape.js", "assets\\escape.js", ".env", ".git/config",
  "src/main.tsx", "assets/chunk.js.map", "assets/install.cjs", "assets/module.wasm",
  "field-toolkit/run.js", "downloads/install.mjs", "packets/private.json",
  "testbed/report.jsonl", "bridge/report.pdf", "maintenance/power.html",
  "package.json", "source-manifest.json", "vercel.json", "operator.html",
  "verifier-signing-key.pub.pem", "product-catalog.json"]) {
  test(`publication excludes unreviewed or prohibited output: ${relative}`, () => {
    assert.equal(shouldPublish(relative, "guardian-crm", policy), false);
  });
}
test("reviewed blog image pattern belongs only to Kojie Tools", () => {
  assert.equal(shouldPublish("blog-alara-estimator.jpg", "kojie-tools", policy), true);
  assert.equal(shouldPublish("blog-alara-estimator.jpg", "guardian-crm", policy), false);
  assert.equal(shouldPublish("blog-private.json", "kojie-tools", policy), false);
});

test("synthetic twelve-app assembly qualifies HTML resources, preserves other bytes and excludes operator artifacts", t => {
  const f = fixture(t);
  const before = inputSnapshot(f.specs);
  const inventory = assembleStaticOutputs(f.specs, f.container);
  assert.equal(inventory.files.length, 11 * 5);
  assert.equal(inventory.excluded.length, 11 * 2);
  assert.equal(inventory.productionReady, false);
  assert.equal(inventory.qualification,
    "ASSEMBLED_FILES_ONLY_NOT_HTTP_AUTHENTICATION_OR_DEPLOYMENT_ACCEPTANCE");
  for (const spec of f.specs) {
    for (const relative of ["index.html", "assets/index-example.js", "assets/index-example.css",
      "assets/font-example.woff2", "favicon.svg"]) {
      const publicPath = spec.prefix.slice(1) + relative;
      const entry = inventory.files.find(file => file.path === publicPath);
      assert.equal(entry.service, spec.name);
      const copied = fs.readFileSync(path.join(f.container, "public", publicPath));
      assert.equal(sha(copied), entry.sha256);
      const original = fs.readFileSync(path.join(spec.directory, relative));
      assert.equal(entry.sourceSha256, sha(original));
      if (relative === "index.html") {
        assert.equal(copied.toString(), qualifyHtmlResources(original.toString(), publicPath));
        assert.ok(copied.toString().includes(`href="${spec.prefix}favicon.svg"`));
      } else assert.deepEqual(copied, original);
    }
    for (const relative of ["downloads/operator.mjs", "packets/private.json"]) {
      assert.equal(fs.existsSync(path.join(f.container, "public", spec.prefix.slice(1), relative)), false);
    }
  }
  assert.equal(fs.existsSync(path.join(f.container, "INCOMPLETE")), false);
  assert.equal(fs.existsSync(path.join(f.container, "ASSEMBLED")), true);
  assert.equal(fs.existsSync(path.join(f.container, "inventory.json")), true);
  assert.equal(fs.existsSync(path.join(f.container, "public", "inventory.json")), false);
  assert.deepEqual(inputSnapshot(f.specs), before);
});
test("HTML normalization is limited to resource attributes, not forms, links or inline authentication code", () => {
  const input = '<script>const auth="./auth/callback";const template=\'<img src="./private.svg">\';</script>' +
    '<!-- <img src="./comment.svg"> -->' +
    '<form action="./auth"><input name="value"></form><a href="./accounts">Accounts</a>' +
    '<link rel="canonical" href="./canonical"><img data-src="./deferred.svg" src="./favicon.svg">' +
    '<script src="./assets/index.js"></script>';
  const output = qualifyHtmlResources(input, "guardian-crm/index.html");
  assert.ok(output.includes('<img data-src="./deferred.svg" src="/guardian-crm/favicon.svg">'));
  assert.ok(output.includes('<script src="/guardian-crm/assets/index.js"></script>'));
  for (const unchanged of ['const auth="./auth/callback";', '<form action="./auth">',
    '<a href="./accounts">', '<link rel="canonical" href="./canonical">',
    'const template=\'<img src="./private.svg">\';', '<!-- <img src="./comment.svg"> -->']) {
    assert.ok(output.includes(unchanged));
  }
});
test("Evidence HTML changes only its three logo resource references to the Vite base placeholder", () => {
  const source = fs.readFileSync(path.join(root, "artifacts/ai-governance-evidence/index.html"), "utf8");
  assert.equal((source.match(/\b(?:href|src)="%BASE_URL%guardian-posse-logo\.png"/g) ?? []).length, 3);
  assert.doesNotMatch(source, /\b(?:href|src)="\/guardian-posse-logo\.png"/);
  assert.equal(sha(source.replaceAll("%BASE_URL%guardian-posse-logo.png", "/guardian-posse-logo.png")),
    "3ef7a970522d4a3008c5588b8184129af06a413089870073bbea4c81fb0b9834",
    "all other HTML, including canonical links and external JSON-LD, remains unchanged");
});
test("Evidence owns a byte-identical copy of the pinned existing Guardian QS PNG", () => {
  const files = [
    "artifacts/guardian-qs/public/guardian-posse-logo.png",
    "artifacts/ai-governance-evidence/public/guardian-posse-logo.png",
  ];
  const bytes = files.map(relative => {
    const filename = path.join(root, relative);
    const stat = fs.lstatSync(filename);
    assert.ok(stat.isFile() && !stat.isSymbolicLink());
    const content = fs.readFileSync(filename);
    assert.equal(content.length, 295131);
    assert.equal(sha(content), "cdd93099379293194f724240d8561a2e196e888b31bd04f8dd1de7fb611a3bde");
    assert.deepEqual(content.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    return content;
  });
  assert.deepEqual(bytes[0], bytes[1]);
});
for (const prefix of ["/", "/ai-governance-evidence/"]) {
  test(`synthetic logo substitution at ${prefix} is not Vite build or browser evidence`, () => {
    // Hand substitution is only an expected-output model. Never import or invoke Vite here.
    const template = '<link rel="icon" href="%BASE_URL%guardian-posse-logo.png">' +
      '<link rel="apple-touch-icon" href="%BASE_URL%guardian-posse-logo.png">' +
      '<noscript><img src="%BASE_URL%guardian-posse-logo.png"></noscript>';
    const modeled = template.replaceAll("%BASE_URL%", prefix);
    assert.equal((modeled.match(/\b(?:href|src)="/g) ?? []).length, 3);
    assert.equal(modeled.includes("%BASE_URL%"), false);
    assert.equal(qualifyHtmlResources(modeled, `${prefix.slice(1)}index.html`), modeled);
    assert.equal((modeled.split(`${prefix}guardian-posse-logo.png`).length - 1), 3);
  });
}
function evidenceLogoFixture(t) {
  const f = fixture(t);
  const evidence = f.specs.find(spec => spec.name === "ai-governance-evidence");
  const rootApp = f.specs.find(spec => spec.prefix === "/");
  assert.ok(evidence && rootApp);
  const relative = "guardian-posse-logo.png";
  const html = fs.readFileSync(path.join(evidence.directory, "index.html"), "utf8");
  put(evidence.directory, "index.html", html
    .replace("</head>", `<link rel="icon" href="${evidence.prefix}${relative}">` +
      `<link rel="apple-touch-icon" href="${evidence.prefix}${relative}"></head>`)
    .replace("</body>", `<noscript><img src="${evidence.prefix}${relative}"></noscript></body>`));
  const synthetic = "synthetic logo bytes; no image decoding or browser acceptance";
  put(evidence.directory, relative, synthetic);
  // Deliberately present at both owners: cross-owner rejection must not compete
  // with missing-file rejection, and an own-owner resource remains available.
  put(rootApp.directory, relative, synthetic);
  return { ...f, evidence, logo: relative };
}
test("synthetic Evidence logo resources assemble only from the app-owned output", t => {
  const f = evidenceLogoFixture(t);
  const before = inputSnapshot(f.specs);
  const inventory = assembleStaticOutputs(f.specs, f.container);
  const publicPath = `${f.evidence.prefix.slice(1)}${f.logo}`;
  assert.equal(inventory.files.find(file => file.path === publicPath)?.service, f.evidence.name);
  assert.equal(inventory.files.find(file => file.path === f.logo)?.service, "guardian-qs");
  assert.deepEqual(inputSnapshot(f.specs), before);
  assert.equal(inventory.productionReady, false);
});
for (const [label, mutate, expected] of [
  ["missing own-owner logo", f => fs.unlinkSync(path.join(f.evidence.directory, f.logo)),
    /referenced local resource is missing or excluded/],
  ["existing root-owner logo", f => {
    const filename = path.join(f.evidence.directory, "index.html");
    const html = fs.readFileSync(filename, "utf8");
    put(f.evidence.directory, "index.html",
      html.replaceAll(`${f.evidence.prefix}${f.logo}`, `/${f.logo}`));
  }, /resource reference crosses app ownership/],
]) {
  test(`synthetic Evidence logo rejection isolates ${label}`, t => {
    const control = evidenceLogoFixture(t);
    const before = inputSnapshot(control.specs);
    const inventory = assembleStaticOutputs(control.specs, control.container);
    assert.ok(inventory.files.some(file =>
      file.path === `${control.evidence.prefix.slice(1)}${control.logo}`));
    assert.deepEqual(inputSnapshot(control.specs), before);
    const negative = evidenceLogoFixture(t);
    mutate(negative);
    rejectWithoutAssembly(negative, expected);
  });
}
test("resource scanner does not adopt HTML-looking strings in comments or inline code", t => {
  const f = fixture(t);
  const original = fs.readFileSync(path.join(f.specs[0].directory, "index.html"), "utf8");
  put(f.specs[0].directory, "index.html", original.replace("</body>",
    '<!-- <script src="/missing-comment.js"></script> -->' +
    '<script>const template=\'<img src="/missing-template.svg">\';</script></body>'));
  const inventory = assembleStaticOutputs(f.specs, f.container);
  assert.equal(inventory.files.length, 11 * 5);
  assert.equal(inventory.resourceInspectionScope, "HTML_RESOURCE_ATTRIBUTES_AND_CSS_URL_FUNCTIONS_ONLY");
});
test("excluded files are named in the private inventory without reading or copying their contents", t => {
  const f = fixture(t);
  put(f.specs[0].directory, "operator.html", "<html>not public</html>");
  const inventory = assembleStaticOutputs(f.specs, f.container);
  assert.ok(inventory.excluded.some(item => item.path === "operator.html"));
  assert.equal(JSON.stringify(inventory).includes("not public"), false);
  assert.equal(fs.existsSync(path.join(f.container, "public", "operator.html")), false);
});
test("external HTML resources are inventoried by origin only and never fetched", t => {
  const f = fixture(t);
  const html = fs.readFileSync(path.join(f.specs[0].directory, "index.html"), "utf8");
  put(f.specs[0].directory, "index.html",
    html.replace("</head>", '<script src="https://example.invalid/script.js?synthetic=1"></script></head>'));
  const inventory = assembleStaticOutputs(f.specs, f.container);
  assert.deepEqual(inventory.externalResourceOrigins, ["https://example.invalid"]);
  assert.equal(JSON.stringify(inventory).includes("synthetic=1"), false);
});
for (const [label, mutate, expected] of [
  ["missing entry", f => fs.unlinkSync(path.join(f.specs[4].directory, "index.html")), /frontend entry/],
  ["empty entry", f => put(f.specs[4].directory, "index.html", ""), /frontend entry/],
  ["missing JavaScript", f => fs.unlinkSync(path.join(f.specs[1].directory, "assets/index-example.js")),
    /resource is missing/],
  ["missing CSS", f => fs.unlinkSync(path.join(f.specs[1].directory, "assets/index-example.css")),
    /resource is missing/],
  ["missing CSS font", f => fs.unlinkSync(path.join(f.specs[1].directory, "assets/font-example.woff2")),
    /resource is missing/],
  ["case collision", f => put(f.specs[0].directory, "assets/index-EXAMPLE.js", "// collision"),
    /colliding or case-ambiguous/],
  ["wrong public prefix", f => put(f.specs[1].directory, "index.html",
    '<script src="/guardian-crm/assets/index-example.js"></script>'), /crosses app ownership/],
  ["root-to-sibling resource", f => put(f.specs[0].directory, "index.html",
    '<script src="/guardian-crm/assets/index-example.js"></script>'), /crosses app ownership/],
  ["excluded resource", f => put(f.specs[0].directory, "index.html",
    '<script src="/downloads/operator.mjs"></script>'), /resource is missing/],
  ["HTML for script", f => put(f.specs[0].directory, "index.html",
    '<script src="/index.html"></script>'), /HTML entry cannot substitute/],
  ["CSS for script", f => put(f.specs[0].directory, "index.html",
    '<script src="/assets/index-example.css"></script>'), /extension disagrees/],
  ["JavaScript for stylesheet", f => put(f.specs[0].directory, "index.html",
    '<link rel="stylesheet" href="/assets/index-example.js">'), /extension disagrees/],
  ["base element", f => put(f.specs[0].directory, "index.html",
    '<base href="/guardian-crm/"><script src="index.html"></script>'), /base elements/],
  ["unquoted script src", f => put(f.specs[0].directory, "index.html",
    '<script src=/assets/index-example.js></script>'), /require quoted values/],
  ["HTTP external resource", f => put(f.specs[0].directory, "index.html",
    '<script src="http://example.invalid/script.js"></script>'), /non-HTTPS/],
  ["encoded traversal", f => put(f.specs[1].directory, "index.html",
    '<script src="/guardianposse-grid/%2e%2e/assets/index-example.js"></script>'), /encoded or escaped/],
  ["fake attribute masks missing real script", f => put(f.specs[1].directory, "index.html",
    '<script data-note=\' src="./assets/index-example.js"\' src="./assets/missing.js"></script>'),
    /resource is missing/],
  ["fake attribute masks missing real stylesheet", f => put(f.specs[1].directory, "index.html",
    '<link data-note=\' href="./assets/index-example.css"\' rel="stylesheet" href="./assets/missing.css">'),
    /resource is missing/],
  ["unquoted stylesheet rel", f => put(f.specs[1].directory, "index.html",
    '<link rel=stylesheet href="./assets/index-example.css">'), /require quoted values/],
  ["unquoted stylesheet href", f => put(f.specs[1].directory, "index.html",
    '<link rel="stylesheet" href=./assets/index-example.css>'), /require quoted values/],
  ["unquoted image srcset", f => put(f.specs[1].directory, "index.html",
    '<img srcset=./favicon.svg>'), /require quoted values/],
  ["duplicate script src", f => put(f.specs[1].directory, "index.html",
    '<script src="./assets/index-example.js" SRC="./assets/index-example.js"></script>'),
    /duplicate HTML attribute/],
  ["duplicate link rel", f => put(f.specs[1].directory, "index.html",
    '<link rel="stylesheet" REL="stylesheet" href="./assets/index-example.css">'),
    /duplicate HTML attribute/],
  ["duplicate link href", f => put(f.specs[1].directory, "index.html",
    '<link rel="stylesheet" href="./assets/index-example.css" HREF="./assets/index-example.css">'),
    /duplicate HTML attribute/],
  ["unterminated quoted resource", f => put(f.specs[1].directory, "index.html",
    '<script src="./assets/index-example.js></script>'), /unterminated HTML tag or attribute/],
  ["unseparated resource attributes", f => put(f.specs[1].directory, "index.html",
    '<script data-note="plain"src="./assets/index-example.js"></script>'), /whitespace separation/],
  ["unknown named resource entity", f => put(f.specs[1].directory, "index.html",
    '<script src="./assets/index&notSupported;example.js"></script>'), /unsupported named HTML entity/],
  ["unterminated numeric resource entity", f => put(f.specs[1].directory, "index.html",
    '<script src="./assets/index&#45example.js"></script>'), /unterminated HTML entity/],
  ["numeric resource control", f => put(f.specs[1].directory, "index.html",
    '<script src="./assets/index&#10;example.js"></script>'), /numeric HTML entity/],
  ["entity-hidden encoded traversal", f => put(f.specs[1].directory, "index.html",
    '<script src="./&#37;2e&#37;2e/assets/index-example.js"></script>'), /encoded or escaped/],
  ["duplicate srcset density", f => put(f.specs[1].directory, "index.html",
    '<img srcset="./favicon.svg, ./favicon.svg 1x">'), /duplicate srcset descriptor/],
  ["mixed-origin srcset needing normalization", f => put(f.specs[1].directory, "index.html",
    '<img srcset="./favicon.svg 1x, https://example.invalid/icon.svg 2x">'),
    /mixed-origin resource attribute/],
]) {
  test(`${label}: stop before assembly, without repairing input`, t => {
    const f = fixture(t);
    mutate(f);
    rejectWithoutAssembly(f, expected);
  });
}
test("quote-aware normalization ignores attribute-looking text and quoted tag delimiters", () => {
  const input = '<script data-note=\' > src="./assets/missing.js" < \' ' +
    'src="./assets/index-example.js"></script>';
  const expected = '<script data-note=\' > src="./assets/missing.js" < \' ' +
    'src="/guardian-crm/assets/index-example.js"></script>';
  assert.equal(qualifyHtmlResources(input, "guardian-crm/index.html"), expected);
});
test("fake missing attributes do not compete with a valid real resource", t => {
  const f = fixture(t);
  const spec = f.specs.find(item => item.name === "guardian-crm");
  const input = '<script data-note=\' > src="./assets/missing.js" < \' ' +
    'src="./assets/index-example.js"></script>' +
    '<link data-note=\' href="./assets/missing.css" \' rel="stylesheet" href="./assets/index-example.css">';
  put(spec.directory, "index.html", input);
  assembleStaticOutputs(f.specs, f.container);
  const actual = fs.readFileSync(path.join(f.container, "public/guardian-crm/index.html"), "utf8");
  assert.equal(actual,
    '<script data-note=\' > src="./assets/missing.js" < \' src="/guardian-crm/assets/index-example.js"></script>' +
    '<link data-note=\' href="./assets/missing.css" \' rel="stylesheet" href="/guardian-crm/assets/index-example.css">');
  assert.equal(fs.readFileSync(path.join(spec.directory, "index.html"), "utf8"), input);
});
test("resource-like markup inside a non-resource attribute or raw-text body is not adopted", t => {
  const f = fixture(t);
  const spec = f.specs[0];
  const original = fs.readFileSync(path.join(spec.directory, "index.html"), "utf8");
  const inert = '<div title=\'<script src="/missing-attribute.js"></script>\'>Text</div>' +
    '<textarea><img src="/missing-textarea.svg"></textarea>' +
    '<title>Literal <img src="/missing-title.svg"></title>';
  put(spec.directory, "index.html", original.replace("</body>", inert + "</body>"));
  assembleStaticOutputs(f.specs, f.container);
  const actual = fs.readFileSync(path.join(f.container, "public/index.html"), "utf8");
  assert.ok(actual.includes(inert));
});
test("numeric URL entities and named query entities resolve once and serialize safely", t => {
  const f = fixture(t);
  const spec = f.specs.find(item => item.name === "guardian-crm");
  const input = '<script src="./assets/index&#45;example.js?one=1&amp;two=2"></script>' +
    '<link rel="stylesh&#101;et" href="./assets/index&#x2d;example.css">' +
    '<img srcset="./favicon.svg 1x, ./favicon.svg?size=2&amp;mode=preview 2x">';
  const expected = '<script src="/guardian-crm/assets/index-example.js?one=1&amp;two=2"></script>' +
    '<link rel="stylesh&#101;et" href="/guardian-crm/assets/index-example.css">' +
    '<img srcset="/guardian-crm/favicon.svg 1x, /guardian-crm/favicon.svg?size=2&amp;mode=preview 2x">';
  assert.equal(qualifyHtmlResources(input, "guardian-crm/index.html"), expected);
  put(spec.directory, "index.html", input);
  const inventory = assembleStaticOutputs(f.specs, f.container);
  const actual = fs.readFileSync(path.join(f.container, "public/guardian-crm/index.html"), "utf8");
  assert.equal(actual, expected);
  const entry = inventory.files.find(item => item.path === "guardian-crm/index.html");
  assert.equal(entry.sha256, sha(expected));
  assert.equal(entry.sourceSha256, sha(input));
});
test("bare query separators remain semantic separators after local URL qualification", () => {
  const input = '<img src="./favicon.svg?one=1&two=2">';
  assert.equal(qualifyHtmlResources(input, "guardian-crm/index.html"),
    '<img src="/guardian-crm/favicon.svg?one=1&amp;two=2">');
});
test("external resource bytes and entity-encoded query text are not rewritten", () => {
  const input = '<script src="https://example.invalid/script.js?one=1&amp;two=2"></script>';
  assert.equal(qualifyHtmlResources(input, "guardian-crm/index.html"), input);
});
test("serialized HTML is inspected before any assembly container is created", () => {
  const source = fs.readFileSync(path.join(root, "scripts/vercel/build-static-site.mjs"), "utf8");
  assert.ok(source.includes("references.push(...htmlReferences(normalized))"));
  assert.ok(source.indexOf("const { externalResourceOrigins, normalizedHtml } = checkReferences(files, map)") <
    source.indexOf("fs.mkdirSync(container, { mode: 0o700 })"));
  assert.ok(source.includes("normalizedHtml.get(file.output)"));
});
for (const relative of ["assets/linked.js", "downloads/linked.bin"]) {
  test(`symlink rejected even for excluded input: ${relative}`, t => {
    const f = fixture(t);
    const target = put(f.temporary, "outside.txt", "synthetic outside");
    fs.symlinkSync(target, path.join(f.specs[0].directory, relative));
    rejectWithoutAssembly(f, /symlink/);
    assert.equal(fs.readFileSync(target, "utf8"), "synthetic outside");
  });
}
test("hardlinked output is not admitted", t => {
  const f = fixture(t);
  fs.linkSync(path.join(f.specs[0].directory, "assets/index-example.js"),
    path.join(f.specs[0].directory, "assets/alias.js"));
  rejectWithoutAssembly(f, /hardlinked/);
});
test("stale assembly directory is not reused, emptied or repaired", t => {
  const f = fixture(t);
  const marker = put(f.container, "INCOMPLETE", "retain this prior failure");
  const before = inputSnapshot(f.specs);
  assert.throws(() => assembleStaticOutputs(f.specs, f.container), /fresh absent output/);
  assert.equal(fs.readFileSync(marker, "utf8"), "retain this prior failure");
  assert.deepEqual(inputSnapshot(f.specs), before);
});
test("linked assembly destination is refused without touching its target", t => {
  const f = fixture(t);
  const outside = path.join(f.temporary, "outside");
  fs.mkdirSync(outside);
  put(outside, "sentinel.txt", "untouched");
  fs.symlinkSync(outside, f.container);
  assert.throws(() => assembleStaticOutputs(f.specs, f.container), /linked path/);
  assert.deepEqual(fs.readdirSync(outside), ["sentinel.txt"]);
  assert.equal(fs.readFileSync(path.join(outside, "sentinel.txt"), "utf8"), "untouched");
});
test("incomplete, duplicate, reordered or withheld frontend specifications are rejected", t => {
  const f = fixture(t);
  for (const specs of [
    f.specs.slice(1), [...f.specs].reverse(), [...f.specs.slice(0, -1), f.specs[0]],
    f.specs.map((spec, i) => i ? spec : { ...spec, name: "api-server" }),
    f.specs.map((spec, i) => i ? spec : { ...spec, prefix: "/wrong/" }),
  ]) {
    assert.throws(() => assembleStaticOutputs(specs, f.container));
    assert.equal(fs.existsSync(f.container), false);
  }
});
test("assembly destination cannot overlap a frontend input", t => {
  const f = fixture(t);
  const destination = path.join(f.specs[0].directory, "nested-output");
  assert.throws(() => assembleStaticOutputs(f.specs, destination), /overlap an input/);
  assert.equal(fs.existsSync(destination), false);
});
test("caller cannot replace publication policy, frontend map or output confinement", t => {
  const f = fixture(t);
  for (const mutation of [
    { ...policy, publicDirectory: "../escape" },
    { ...policy, rootFiles: [...policy.rootFiles, "operator.html"] },
    { ...policy, assetExtensions: [...policy.assetExtensions, ".pem"] },
  ]) {
    assert.throws(() => assembleStaticOutputs(f.specs, f.container, mutation), /fixed publication policy/);
    assert.equal(fs.existsSync(f.container), false);
  }
  assert.throws(() => assembleStaticOutputs(f.specs, f.container, policy,
    { ...map, bindings: [{ service: "api-server" }] }), /fixed frontend map/);
  assert.throws(() => assembleStaticOutputs(f.specs, "relative-output"), /must be absolute/);
});
test("interrupted copy retains incomplete output, admits no inventory and blocks reuse", t => {
  const f = fixture(t);
  const before = inputSnapshot(f.specs);
  const originalWrite = fs.writeFileSync;
  let stopped = false;
  try {
    fs.writeFileSync = function(filename, ...args) {
      if (String(filename).startsWith(path.join(f.container, "public") + path.sep) &&
          String(filename).endsWith("index-example.js")) {
        stopped = true;
        throw new Error("synthetic copy interruption");
      }
      return originalWrite.call(fs, filename, ...args);
    };
    assert.throws(() => assembleStaticOutputs(f.specs, f.container), /synthetic copy interruption/);
  } finally { fs.writeFileSync = originalWrite; }
  assert.equal(stopped, true);
  assert.equal(fs.existsSync(path.join(f.container, "INCOMPLETE")), true);
  assert.equal(fs.existsSync(path.join(f.container, "inventory.json")), false);
  assert.equal(fs.existsSync(path.join(f.container, "ASSEMBLED")), false);
  assert.deepEqual(inputSnapshot(f.specs), before);
  assert.throws(() => assembleStaticOutputs(f.specs, f.container), /fresh absent output/);
});
test("assembly code keeps its inventory outside the public directory and does not silently remove output", () => {
  const source = fs.readFileSync(path.join(root, "scripts/vercel/build-static-site.mjs"), "utf8");
  assert.match(source, /path\.join\(container, policy\.inventoryFile\)/);
  assert.match(source, /fs\.writeFileSync\(path\.join\(container, "INCOMPLETE"\)/);
  assert.match(source, /fs\.writeFileSync\(path\.join\(container, "ASSEMBLED"\)/);
  assert.doesNotMatch(source, /\b(?:rmSync|rmdirSync|renameSync)\s*\(/);
  assert.deepEqual(configurationForProfile(MULTI_APP_PROFILE, root),
    createStaticConfiguration());
});
