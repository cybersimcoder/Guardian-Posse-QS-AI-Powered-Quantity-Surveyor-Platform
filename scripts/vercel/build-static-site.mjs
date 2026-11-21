import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createBuildPlan, readServiceMap, runBuildPlan } from "./build-service.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const POLICY = path.join(ROOT, "scripts/vercel/static-site-policy.json");
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

// Importing this module launches nothing. Plan mode reads metadata only.
// Builds, filesystem assembly and any tests require separate execution approval.
export function readPublicationPolicy() {
  const policy = JSON.parse(fs.readFileSync(POLICY, "utf8"));
  assert.equal(policy.schema, "gp.vercel.static-publication-policy.v1");
  assert.equal(policy.qualification, "SOURCE_DEFINITION_NOT_EXECUTION_OR_DEPLOYMENT_ACCEPTANCE");
  assert.equal(policy.outputContainer, "dist/vercel-static");
  assert.equal(policy.publicDirectory, "public");
  assert.equal(policy.inventoryFile, "inventory.json");
  assert.equal(policy.siblingEntryMode, "INTERNAL_HTML_REWRITE_PRESERVE_BROWSER_URL");
  assert.equal(policy.productionReady, false);
  assert.deepEqual(policy.assetExtensions, [
    ".js", ".css", ".svg", ".png", ".jpg", ".jpeg", ".gif", ".webp",
    ".avif", ".ico", ".woff", ".woff2", ".ttf", ".otf",
  ]);
  assert.deepEqual(policy.reservedSegments, [
    ".git", "src", "scripts", "lib", "formal", "node_modules",
    "downloads", "field-toolkit", "packets", "testbed", "oscal", "bridge",
    "maintenance", "package.json", "pnpm-lock.yaml", "source-manifest.json",
    "vercel.json",
  ]);
  assert.deepEqual(policy.rootFiles, [
    "index.html", "favicon.svg", "favicon.ico", "logo.svg",
    "guardian-posse-logo.png", "opengraph.jpg", "robots.txt",
    "sitemap.xml", "llms.txt", "llms-full.txt", "manifest.webmanifest",
    "brown-federal-mark.svg", "brown-federal-services-logo.png",
    "brown-federal-services-logo-transparent.png", "eagle-logo.png",
    "kojie-logo.jpg", "og-preview.jpg",
  ]);
  assert.equal(policy.blogImageOwner, "kojie-tools");
  assert.equal(policy.blogImagePattern, "^blog-[a-z0-9-]+\\.jpg$");
  assert.deepEqual(Object.keys(policy).sort(), [
    "assetExtensions", "blogImageOwner", "blogImagePattern",
    "inventoryFile", "outputContainer", "productionReady", "publicDirectory",
    "qualification", "reservedSegments", "rootFiles", "schema", "siblingEntryMode",
  ]);
  return policy;
}

function safeRelative(relative) {
  assert.equal(typeof relative, "string");
  assert.ok(relative && !relative.includes("\\") && !relative.includes("%"),
    "nonliteral or escaped file path");
  assert.ok(!path.posix.isAbsolute(relative));
  assert.ok(relative.split("/").every(part =>
    part !== "." && part !== ".." && /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(part)),
  "unsafe file component");
  return relative;
}

export function shouldPublish(relative, service, policy = readPublicationPolicy()) {
  // Exclusions are not transformed into public downloads. Unknown files stay
  // excluded even if Vite's publicDir copied them into a frontend build.
  try { safeRelative(relative); } catch { return false; }
  const parts = relative.split("/");
  if (parts.some(part => policy.reservedSegments.includes(part) ||
      part.startsWith(".") || part.startsWith(".env"))) return false;
  if (parts[0] === "assets" && parts.length > 1) {
    return policy.assetExtensions.includes(path.posix.extname(relative));
  }
  if (parts.length !== 1) return false;
  return policy.rootFiles.includes(relative) ||
    (service === policy.blogImageOwner && new RegExp(policy.blogImagePattern).test(relative));
}

function regexLiteral(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function createStaticConfiguration(map = readServiceMap(), policy = readPublicationPolicy()) {
  const siblings = map.services.filter(service => service.prefix !== "/");
  const names = siblings.map(service => regexLiteral(service.prefix.slice(1, -1))).join("|");
  const owner = `(?:(?:${names})/)?`;
  const denied = policy.reservedSegments.map(regexLiteral).join("|");
  return {
    $schema: "https://openapi.vercel.sh/vercel.json",
    framework: null,
    installCommand: "pnpm install --frozen-lockfile --ignore-scripts --config.ignore-pnpmfile=true",
    buildCommand: "node scripts/vercel/build-static-site.mjs --build",
    outputDirectory: `${policy.outputContainer}/${policy.publicDirectory}`,
    routes: [
      { src: `^/${owner}(?:api|api-server)(?:/.*)?$`, status: 503 },
      { src: `^/${owner}(?:\\.env[^/]*|${denied})(?:/.*)?$`, status: 404 },
      { src: "^/.*(?:%2[eEfF]|%5[cC]|%25|%00|\\\\).*$", status: 404 },
      ...siblings.map(service => ({
        src: `^${regexLiteral(service.prefix.slice(0, -1))}$`,
        dest: `${service.prefix}index.html`,
      })),
      { handle: "filesystem" },
      { src: `^/${owner}assets(?:/.*)?$`, status: 404 },
      { src: "^/.*\\.[^/]+$", status: 404 },
      ...siblings.map(service => ({
        src: `^${regexLiteral(service.prefix.slice(0, -1))}(?:/.*)?$`,
        dest: `${service.prefix}index.html`,
      })),
      { src: "^/(.*)$", dest: "/index.html" },
    ],
  };
}

export function createStaticPlan() {
  const policy = readPublicationPolicy();
  return {
    schema: "gp.vercel.static-build-plan.v1",
    qualification: "PLAN_ONLY_NOT_BUILD_OR_DEPLOYMENT_EVIDENCE",
    outputContainer: policy.outputContainer,
    publicOutput: `${policy.outputContainer}/${policy.publicDirectory}`,
    builds: readServiceMap().services.map(service => createBuildPlan(service.name)),
  };
}

export function validateStaticPlan(plan) {
  assert.deepEqual(plan, createStaticPlan(), "only the current fixed frontend plan is executable");
  return plan;
}

function statOrAbsent(filename) {
  try { return fs.lstatSync(filename); } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function noLinkedAncestors(filename) {
  const absolute = path.resolve(filename);
  let current = path.parse(absolute).root;
  for (const part of absolute.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    const stat = statOrAbsent(current);
    if (!stat) continue;
    assert.ok(!stat.isSymbolicLink(), "linked path component refused");
    if (current !== absolute) assert.ok(stat.isDirectory(), "non-directory ancestor refused");
  }
}

function requireAbsent(filename) {
  noLinkedAncestors(filename);
  assert.equal(statOrAbsent(filename), null, "fresh absent output required; no implicit cleanup or reuse");
}

function readRegular(filename, expected) {
  noLinkedAncestors(filename);
  const descriptor = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const stat = fs.fstatSync(descriptor);
    assert.ok(stat.isFile() && stat.nlink === 1, "only ordinary unlinked files are accepted");
    if (expected) {
      assert.equal(stat.dev, expected.dev);
      assert.equal(stat.ino, expected.ino);
      assert.equal(stat.size, expected.size);
    }
    return fs.readFileSync(descriptor);
  } finally { fs.closeSync(descriptor); }
}

function collectOutput(spec, policy, entries = ["index.html"]) {
  noLinkedAncestors(spec.directory);
  assert.ok(fs.lstatSync(spec.directory).isDirectory(), "frontend output missing");
  const files = [];
  const excluded = [];
  let totalBytes = 0;
  function visit(directory, relative = "") {
    for (const entry of fs.readdirSync(directory).sort()) {
      const name = relative ? `${relative}/${entry}` : entry;
      const filename = path.join(directory, entry);
      const stat = fs.lstatSync(filename);
      assert.ok(!stat.isSymbolicLink(), "symlink in frontend output refused, even when excluded");
      if (stat.isDirectory()) visit(filename, name);
      else {
        assert.ok(stat.isFile() && stat.nlink === 1, "special or hardlinked output refused");
        if (!shouldPublish(name, spec.name, policy)) {
          excluded.push({ service: spec.name, path: name });
          continue;
        }
        if (entries.length > 1) {
          totalBytes += stat.size;
          assert.ok(files.length < 512 && totalBytes <= 64 * 1024 * 1024, "Composer static artifact exceeds its budget");
        }
        const bytes = readRegular(filename, stat);
        const output = safeRelative(spec.prefix.slice(1) + name);
        files.push({
          service: spec.name, prefix: spec.prefix, relative: name, output,
          filename, stat, bytes: bytes.length, sha256: digest(bytes),
        });
      }
    }
  }
  visit(spec.directory);
  for (const entry of entries) {
    assert.ok(files.some(file => file.relative === entry && file.bytes > 0),
      "nonempty frontend entry required");
  }
  return { files, excluded };
}

const htmlSpace = character => /[\t\n\f\r ]/.test(character ?? "");
const resourceTags = new Set(["script", "link", "img", "source"]);

function tagEnd(html, start) {
  let quote = null;
  for (let i = start; i < html.length; i++) {
    const character = html[i];
    if (quote) {
      if (character === quote) quote = null;
    } else if (character === '"' || character === "'") quote = character;
    else if (character === ">") return i;
    else assert.notEqual(character, "<", "unsupported nested tag delimiter");
  }
  assert.fail("unterminated HTML tag or attribute");
}

function parseAttributes(html, start, end) {
  const attributes = new Map();
  let i = start;
  while (i < end) {
    const beforeSpace = i;
    while (i < end && htmlSpace(html[i])) i++;
    if (i === end || html[i] === "/" && html.slice(i + 1, end).trim() === "") break;
    assert.ok(i > beforeSpace, "attributes require whitespace separation");
    const match = html.slice(i, end).match(/^[A-Za-z_:][A-Za-z0-9_:.-]*/);
    assert.ok(match, "unsupported attribute name");
    const name = match[0].toLowerCase();
    assert.ok(!attributes.has(name), "duplicate HTML attribute");
    i += match[0].length;
    const afterName = i;
    while (i < end && htmlSpace(html[i])) i++;
    const attribute = { name, quote: null, raw: null, valueStart: null, valueEnd: null };
    if (html[i] === "=") {
      i++;
      while (i < end && htmlSpace(html[i])) i++;
      assert.ok(i < end, "missing HTML attribute value");
      if (html[i] === '"' || html[i] === "'") {
        attribute.quote = html[i++];
        attribute.valueStart = i;
        while (i < end && html[i] !== attribute.quote) i++;
        assert.ok(i < end, "unterminated quoted attribute");
        attribute.valueEnd = i;
        attribute.raw = html.slice(attribute.valueStart, i);
        i++;
      } else {
        attribute.valueStart = i;
        while (i < end && !htmlSpace(html[i])) i++;
        attribute.valueEnd = i;
        attribute.raw = html.slice(attribute.valueStart, i);
        assert.ok(attribute.raw && !/["'<=`]/.test(attribute.raw),
          "malformed unquoted attribute");
      }
    } else {
      // Leave separating whitespace for the next attribute's own boundary.
      i = afterName;
    }
    attributes.set(name, attribute);
  }
  return attributes;
}

function scanResourceTags(html) {
  // Restricted, quote-aware index-HTML scanner, not a general browser parser.
  // Unsupported declarations/resource syntax stop assembly before output writes.
  const tokens = [];
  let i = 0;
  while (i < html.length) {
    const start = html.indexOf("<", i);
    if (start < 0) break;
    if (html.startsWith("<!--", start)) {
      const close = html.indexOf("-->", start + 4);
      assert.ok(close >= 0, "unterminated HTML comment");
      i = close + 3;
      continue;
    }
    if (html.startsWith("<!", start)) {
      const end = tagEnd(html, start + 2);
      assert.ok(/^<!doctype\s+html\s*>$/i.test(html.slice(start, end + 1)),
        "unsupported HTML declaration");
      i = end + 1;
      continue;
    }
    assert.ok(!html.startsWith("<?", start), "unsupported HTML processing instruction");
    const opening = html.slice(start).match(/^<(\/?)([A-Za-z][A-Za-z0-9:-]*)/);
    if (!opening) {
      i = start + 1; // Literal text containing '<', not an opening element.
      continue;
    }
    const end = tagEnd(html, start + opening[0].length);
    const name = opening[2].toLowerCase();
    if (opening[1]) {
      assert.ok(html.slice(start + opening[0].length, end).trim() === "",
        "unsupported closing-tag attributes");
      i = end + 1;
      continue;
    }
    assert.notEqual(name, "base", "base elements require separate publication review");
    if (resourceTags.has(name)) {
      const attributes = parseAttributes(html, start + opening[0].length, end);
      // Resource-selecting syntax must be explicit, even for a non-stylesheet link.
      for (const key of ["src", "href", "srcset", "rel"]) {
        if (attributes.has(key)) assert.ok(attributes.get(key).quote,
          "resource attributes require quoted values");
      }
      tokens.push({ name, attributes });
    }
    i = end + 1;
    if (["script", "style", "textarea", "title"].includes(name)) {
      assert.ok(!/\/\s*>$/.test(html.slice(start, end + 1)),
        "self-closing raw-text elements require separate review");
      const closing = new RegExp(`</${name}[\\t\\n\\f\\r ]*>`, "gi");
      closing.lastIndex = i;
      const match = closing.exec(html);
      assert.ok(match, "unterminated raw-text element");
      i = closing.lastIndex;
    }
  }
  return tokens;
}

function decodeAttribute(raw) {
  const named = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
  return raw.replace(/&(?:#(?:[xX][0-9A-Fa-f]+|[0-9]+)|[A-Za-z][A-Za-z0-9]*);?/g,
    (reference, offset) => {
      if (!reference.endsWith(";")) {
        // A bare query delimiter before a name=value pair is literal in HTML
        // attributes. Other incomplete references require explicit review.
        assert.ok(!reference.startsWith("&#") &&
          /^&[A-Za-z][A-Za-z0-9_-]*=/.test(raw.slice(offset)),
        "unsupported unterminated HTML entity");
        return reference;
      }
      const entity = reference.slice(1, -1);
      if (!entity.startsWith("#")) {
        assert.ok(Object.hasOwn(named, entity), "unsupported named HTML entity");
        return named[entity];
      }
      const hex = /^#[xX]/.test(entity);
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      assert.ok(Number.isInteger(code) && code > 0x1f && code <= 0x10ffff &&
        !(code >= 0x7f && code <= 0x9f) && !(code >= 0xd800 && code <= 0xdfff),
      "unsupported numeric HTML entity");
      return String.fromCodePoint(code);
    });
}

function encodeAttribute(value, quote) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(quote === '"' ? /"/g : /'/g, quote === '"' ? "&quot;" : "&#39;");
}

function resourceAttributes(token) {
  const { name, attributes } = token;
  let names;
  let expected = null;
  if (name === "link") {
    const rel = decodeAttribute(attributes.get("rel")?.raw ?? "").toLowerCase().split(/\s+/);
    if (!rel.some(value => ["stylesheet", "modulepreload", "preload", "icon",
      "apple-touch-icon", "manifest"].includes(value))) return [];
    assert.ok(attributes.has("href"), "resource link requires a quoted href");
    names = ["href"];
    expected = rel.includes("stylesheet") ? ".css" : rel.includes("modulepreload") ? ".js" : null;
  } else {
    names = name === "script" ? ["src"] : ["src", "srcset"];
    if (name === "script") expected = ".js";
  }
  return names.filter(key => attributes.has(key)).map(key => {
    const attribute = attributes.get(key);
    const value = decodeAttribute(attribute.raw);
    assert.ok(value.trim() && !/[\u0000-\u001f\u007f-\u009f]/.test(value),
      "empty or control-bearing resource attribute");
    if (key !== "srcset") return {
      attribute, expected, candidates: [{ reference: value, descriptor: "" }],
    };
    assert.ok(!/data:/i.test(value), "complex data srcset requires separate review");
    const seen = new Set();
    const candidates = value.split(",").map(item => {
      const parts = item.trim().split(/\s+/);
      assert.ok(parts[0] && parts.length <= 2, "unsupported srcset candidate");
      const descriptor = parts[1] ?? "";
      assert.ok(!descriptor || /^(?:[1-9]\d*w|(?:[1-9]\d*(?:\.\d+)?|0\.\d*[1-9]\d*)x)$/.test(descriptor),
        "unsupported srcset descriptor");
      const key = descriptor || "1x";
      assert.ok(!seen.has(key), "duplicate srcset descriptor");
      seen.add(key);
      return { reference: parts[0], descriptor };
    });
    return { attribute, expected: null, candidates };
  });
}

// Qualify generated HTML resource attributes only, so refreshing a deep client
// route does not resolve a relative favicon/logo beneath /accounts/123/.
// Do not rewrite forms, anchors, inline scripts, authentication configuration,
// resource contents or external URLs. Input HTML remains unchanged.
export function qualifyHtmlResources(html, output) {
  function qualify(reference) {
    if (!reference || reference.startsWith("#") || reference.startsWith("data:")) return reference;
    const url = new URL(reference, `https://static.invalid/${output}`);
    return url.origin === "https://static.invalid" ? url.pathname + url.search + url.hash : reference;
  }
  const replacements = [];
  for (const token of scanResourceTags(html)) {
    for (const { attribute, candidates } of resourceAttributes(token)) {
      const qualified = candidates.map(candidate => ({
        ...candidate, qualified: qualify(candidate.reference),
      }));
      // An entirely external/data/fragment attribute is kept byte-for-byte.
      if (qualified.every(candidate => candidate.qualified === candidate.reference)) continue;
      assert.ok(!qualified.some(candidate =>
        new URL(candidate.reference, `https://static.invalid/${output}`).origin !== "https://static.invalid"),
      "mixed-origin resource attribute requires separate review");
      const value = qualified.map(candidate => candidate.qualified +
        (candidate.descriptor ? ` ${candidate.descriptor}` : "")).join(", ");
      replacements.push({
        start: attribute.valueStart, end: attribute.valueEnd,
        value: encodeAttribute(value, attribute.quote),
      });
    }
  }
  let result = html;
  for (const replacement of replacements.sort((a, b) => b.start - a.start)) {
    result = result.slice(0, replacement.start) + replacement.value + result.slice(replacement.end);
  }
  return result;
}

function htmlReferences(html) {
  const references = [];
  for (const token of scanResourceTags(html)) {
    for (const { candidates, expected } of resourceAttributes(token)) {
      references.push(...candidates.map(candidate => ({ reference: candidate.reference, expected })));
    }
  }
  return references;
}

function checkReferences(files, map, entries = ["index.html"]) {
  const indexed = new Map(files.map(file => [file.output, file]));
  const externalOrigins = new Set();
  const normalizedHtml = new Map();
  for (const file of files) {
    if (!entries.includes(file.relative) && !file.relative.endsWith(".css")) continue;
    const bytes = readRegular(file.filename, file.stat);
    assert.equal(digest(bytes), file.sha256, "build output changed while indexing");
    const text = bytes.toString("utf8");
    let references;
    if (entries.includes(file.relative)) {
      references = htmlReferences(text);
      const normalized = qualifyHtmlResources(text, file.output);
      // Inspect the bytes to be published too, before creating the container.
      references.push(...htmlReferences(normalized));
      normalizedHtml.set(file.output, Buffer.from(normalized));
    } else {
      references = [...text.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/g)]
        .map(match => ({ reference: match[1] ?? match[2] ?? match[3], expected: null }));
    }
    for (const { reference, expected } of references) {
      if (!reference || reference.startsWith("#") || reference.startsWith("data:")) continue;
      assert.ok(!reference.includes("\\") && !/%(?:2[eEfF]|5[cC]|25|00)/.test(reference),
        "encoded or escaped resource reference refused");
      const url = new URL(reference, `https://static.invalid/${file.output}`);
      if (url.origin !== "https://static.invalid") {
        assert.ok(url.protocol === "https:", "non-HTTPS external resource refused");
        externalOrigins.add(url.origin);
        continue; // Inventory only: never fetch external resources.
      }
      const relative = safeRelative(url.pathname.slice(1));
      const sibling = map.services.find(service => service.prefix !== "/" &&
        url.pathname.startsWith(service.prefix));
      assert.equal(sibling?.name ?? "guardian-qs", file.service,
        "resource reference crosses app ownership");
      assert.ok(indexed.has(relative), "referenced local resource is missing or excluded");
      const extension = path.posix.extname(relative);
      assert.ok(extension !== ".html", "an HTML entry cannot substitute for a resource");
      if (expected) assert.equal(extension, expected, "resource extension disagrees with its HTML role");
    }
  }
  return { externalResourceOrigins: [...externalOrigins].sort(), normalizedHtml };
}

export function collectComposerPilotStaticFiles(directory) {
  const entries = ["index.html", "workspace.html"];
  const map = readServiceMap();
  const spec = { ...map.services.find(service => service.name === "sovereign-wl-composer"), directory };
  const { files } = collectOutput(spec, {
    ...readPublicationPolicy(),
    rootFiles: [...entries, "favicon.svg", "brown-federal-services-logo.png"],
  }, entries);
  const paths = new Set();
  for (const file of files) {
    const key = file.output.toLowerCase();
    assert.ok(!paths.has(key), "case-ambiguous Composer asset");
    paths.add(key);
  }
  const { normalizedHtml } = checkReferences(files, map, entries);
  return files.map(file => {
    const original = readRegular(file.filename, file.stat);
    assert.equal(digest(original), file.sha256, "Composer artifact changed before packaging");
    return { path: `static/${file.output}`, bytes: normalizedHtml.get(file.output) ?? original };
  });
}

// Filesystem primitive for isolated temporary-directory acceptance definitions.
// Calling it is execution, not input adoption or evidence of a completed build.
// Production entry below supplies only just-built, fixed allowlisted directories.
export function assembleStaticOutputs(specs, container, policy = readPublicationPolicy(), map = readServiceMap()) {
  assert.deepEqual(policy, readPublicationPolicy(), "only the fixed publication policy is accepted");
  assert.deepEqual(map, readServiceMap(), "only the fixed frontend map is accepted");
  assert.ok(path.isAbsolute(container), "assembly container must be absolute");
  assert.deepEqual(specs.map(spec => ({ name: spec.name, prefix: spec.prefix })), map.services);
  for (const spec of specs) {
    assert.deepEqual(Object.keys(spec).sort(), ["directory", "name", "prefix"]);
    assert.ok(path.isAbsolute(spec.directory));
    assert.ok(path.resolve(container) !== path.resolve(spec.directory) &&
      !path.resolve(container).startsWith(path.resolve(spec.directory) + path.sep) &&
      !path.resolve(spec.directory).startsWith(path.resolve(container) + path.sep),
    "assembly output cannot overlap an input");
  }
  requireAbsent(container);
  const collected = specs.map(spec => collectOutput(spec, policy));
  const files = collected.flatMap(item => item.files);
  const seen = new Set();
  for (const file of files) {
    const key = file.output.toLowerCase();
    assert.ok(!seen.has(key), "colliding or case-ambiguous publication path");
    seen.add(key);
  }
  const { externalResourceOrigins, normalizedHtml } = checkReferences(files, map);
  // All collection/reference gates above precede creating the assembly directory.
  // Failed copies below retain INCOMPLETE; no automatic deletion or retry occurs.
  noLinkedAncestors(path.dirname(container));
  fs.mkdirSync(container, { mode: 0o700 });
  fs.writeFileSync(path.join(container, "INCOMPLETE"), "not publication evidence\n",
    { flag: "wx", mode: 0o600 });
  const publicRoot = path.join(container, policy.publicDirectory);
  fs.mkdirSync(publicRoot, { mode: 0o755 });
  const published = [];
  for (const file of files) {
    const original = readRegular(file.filename, file.stat);
    assert.equal(digest(original), file.sha256, "output changed before copying");
    const bytes = file.relative === "index.html" ? normalizedHtml.get(file.output) : original;
    assert.ok(bytes, "normalized HTML was not prevalidated");
    const target = path.join(publicRoot, file.output);
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o755 });
    noLinkedAncestors(target);
    fs.writeFileSync(target, bytes, { flag: "wx", mode: 0o644 });
    const sha256 = digest(bytes);
    assert.equal(digest(readRegular(target)), sha256, "assembly copy mismatch");
    published.push({
      service: file.service, path: file.output, bytes: bytes.length, sha256,
      sourceBytes: file.bytes, sourceSha256: file.sha256,
    });
  }
  for (const file of files) {
    assert.equal(digest(readRegular(file.filename, file.stat)), file.sha256,
      "input changed before assembly completion");
  }
  const inventory = {
    schema: "gp.vercel.static-output-inventory.v1",
    qualification: "ASSEMBLED_FILES_ONLY_NOT_HTTP_AUTHENTICATION_OR_DEPLOYMENT_ACCEPTANCE",
    productionReady: false,
    resourceInspectionScope: "HTML_RESOURCE_ATTRIBUTES_AND_CSS_URL_FUNCTIONS_ONLY",
    externalResourceOrigins,
    excluded: collected.flatMap(item => item.excluded),
    files: published,
  };
  fs.writeFileSync(path.join(container, policy.inventoryFile), JSON.stringify(inventory, null, 2) + "\n",
    { flag: "wx", mode: 0o600 });
  fs.unlinkSync(path.join(container, "INCOMPLETE"));
  fs.writeFileSync(path.join(container, "ASSEMBLED"), "not deployment acceptance\n",
    { flag: "wx", mode: 0o600 });
  return inventory;
}

export function runStaticBuild(plan, executeFrontend) {
  validateStaticPlan(plan);
  // No default executor. Tests cannot silently fall back to the real builder.
  // The CLI below supplies only the statically imported guarded build helper.
  assert.equal(typeof executeFrontend, "function", "explicit frontend executor required");
  assert.equal(process.versions.node.split(".")[0], "22", "Node 22 required");
  const policy = readPublicationPolicy();
  const configuration = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
  assert.deepEqual(configuration, createStaticConfiguration(), "static configuration/policy mismatch");
  const container = path.join(ROOT, plan.outputContainer);
  requireAbsent(container);
  // An old output is never treated as freshly built, removed or repaired here.
  // Existing retained dist/public outputs require a separate cleanup/fresh-checkout decision.
  for (const build of plan.builds) requireAbsent(path.join(ROOT, build.output));
  const identityFiles = ["package.json", "pnpm-lock.yaml", "scripts/vercel/service-map.json",
    "scripts/vercel/static-site-policy.json", "scripts/vercel/build-service.mjs",
    "scripts/vercel/build-static-site.mjs", "vercel.json"];
  const identities = identityFiles.map(relative => [relative, digest(readRegular(path.join(ROOT, relative)))]);
  for (const build of plan.builds) executeFrontend(build);
  for (const [relative, sha256] of identities) {
    assert.equal(digest(readRegular(path.join(ROOT, relative))), sha256, "build input changed");
  }
  const specs = plan.builds.map(build => ({
    name: build.service, prefix: build.prefix, directory: path.join(ROOT, build.output),
  }));
  // Only the ignored dist parent may be created, never arbitrary parents.
  const parent = path.dirname(container);
  noLinkedAncestors(parent);
  if (!statOrAbsent(parent)) fs.mkdirSync(parent, { mode: 0o755 });
  return assembleStaticOutputs(specs, container, policy);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = process.argv.slice(2);
    assert.ok(args.length === 1 && ["--plan", "--build"].includes(args[0]),
      "explicit --plan or --build required");
    const plan = createStaticPlan();
    // An explicit opt-in adds only the separately packaged read API graph.
    // Refuse bad production inputs before any expensive frontend child launch.
    const hostedBuild = process.env.GP_QS_READ_API_DEPLOYMENT_BUILD;
    assert.ok(hostedBuild === undefined || hostedBuild === "0" || hostedBuild === "1",
      "unknown hosted read build selection");
    let hosted;
    if (args[0] === "--build" && hostedBuild === "1") {
      hosted = await import("./read-api-deployment.mjs");
      hosted.createReadApiDeploymentPlan(process.env);
      requireAbsent(path.join(ROOT, ".vercel/output"));
    }
    if (args[0] === "--plan") console.log(JSON.stringify(plan, null, 2));
    else runStaticBuild(plan, runBuildPlan);
    if (hosted) await hosted.packageReadApiDeployment(process.env, { root: ROOT });
  } catch {
    console.error("Static frontend build refused or incomplete. No install, API startup or deployment is requested by this launcher.");
    process.exitCode = 1;
  }
}
