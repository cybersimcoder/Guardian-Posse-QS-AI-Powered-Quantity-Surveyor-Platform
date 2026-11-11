import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export const CUSTOMER_POLICY = Object.freeze({
  schema: "gp.customer.publication-policy.v1",
  qualification: "DORMANT_SOURCE_NOT_DEPLOYMENT_ACCEPTANCE",
  intermediateContainer: "artifacts/guardian-qs/dist/customer-release",
  entry: "customer-release/index.html", publicDirectory: "public",
  buildManifest: "build-manifest.json", outputContainer: "dist/customer-release-site",
  privateInventory: "inventory.json",
  assetExtensions: Object.freeze([".js", ".css", ".svg", ".png", ".jpg", ".jpeg", ".webp", ".ico", ".woff", ".woff2", ".ttf", ".otf"]),
  brandingFiles: Object.freeze([]), initialJavaScriptByteLimit: 1048576,
  fileCountLimit: 5000, artifactByteLimit: 209715200, productionReady: false,
});
export function validateCustomerPolicy(policy) {
  assert.deepEqual(policy, CUSTOMER_POLICY, "only the reviewed customer policy is accepted");
  return policy;
}
const safe = value => typeof value === "string" && value.length < 400 &&
  /^[A-Za-z0-9_./-]+$/.test(value) && !value.startsWith("/") &&
  !value.split("/").some(p => !p || p === "." || p === ".." || p.startsWith("."));
const asset = (name, policy) => safe(name) && name.startsWith("assets/") &&
  name.split("/").length === 2 && policy.assetExtensions.includes(path.posix.extname(name));
const fail = message => { throw new Error(message); };

/** Pure manifest/byte-record verification. Synthetic tests never run bundlers. */
export function inspectCustomerArtifacts({ files, manifest, policy = CUSTOMER_POLICY }) {
  validateCustomerPolicy(policy);
  assert.ok(Array.isArray(files) && files.length > 0 && files.length <= policy.fileCountLimit);
  assert.ok(manifest && typeof manifest === "object" && !Array.isArray(manifest));
  const byPath = new Map();
  let total = 0;
  for (const file of files) {
    assert.ok(safe(file.path) && (file.path === policy.entry || asset(file.path, policy) ||
      policy.brandingFiles.includes(file.path)), "unapproved public path");
    assert.ok(Buffer.isBuffer(file.bytes) && !byPath.has(file.path), "duplicate or invalid artifact record");
    assert.ok(!/\bsk_(?:live|test)_[A-Za-z0-9]{20,}\b|\bgh[pousr]_[A-Za-z0-9_]{30,}\b|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|postgres(?:ql)?:\/\/[^/\s:@]+:[^/\s@]+@/
      .test(file.bytes.toString("utf8")), "credential-shaped artifact content refused; values suppressed");
    total += file.bytes.length;
    assert.ok(total <= policy.artifactByteLimit, "artifact storage bound");
    byPath.set(file.path, file.bytes);
  }
  const entry = manifest[policy.entry];
  assert.ok(entry?.isEntry === true && entry.file?.endsWith(".js"), "single customer manifest entry required");
  const listed = new Set(), staticJs = new Set();
  for (const [key, row] of Object.entries(manifest)) {
    assert.ok(safe(key) && row && typeof row === "object", "unsafe manifest record");
    assert.ok(!row.isEntry || key === policy.entry, "unexpected application entry");
    for (const name of [row.file, ...(row.css ?? []), ...(row.assets ?? [])]) {
      assert.ok(asset(name, policy) && byPath.has(name), "missing or unsupported manifest artifact");
      listed.add(name);
    }
    for (const field of ["imports", "dynamicImports"]) {
      assert.ok(row[field] === undefined || Array.isArray(row[field]), "invalid dependency list");
      for (const dependency of row[field] ?? []) {
        assert.ok(typeof dependency === "string" && Object.hasOwn(manifest, dependency), "unresolved chunk");
      }
    }
  }
  for (const name of byPath.keys()) {
    assert.ok(name === policy.entry || policy.brandingFiles.includes(name) || listed.has(name), "unreferenced public artifact");
  }
  const seen = new Set();
  function initial(key) {
    if (seen.has(key)) return;
    seen.add(key);
    const row = manifest[key];
    assert.ok(row && row.file.endsWith(".js"), "static dependency must be JavaScript");
    staticJs.add(row.file);
    for (const next of row.imports ?? []) initial(next);
  }
  initial(policy.entry);
  const html = byPath.get(policy.entry)?.toString("utf8");
  assert.ok(html && !/<(?:base|iframe|object|embed)\b|\bon[a-z]+\s*=/i.test(html), "unexpected customer HTML");
  let scripts = 0;
  for (const tag of html.matchAll(/<(script|link)\b([^>]*)>/gi)) {
    const attrs = {};
    for (const pair of tag[2].matchAll(/([a-z-]+)\s*=\s*"([^"]*)"/gi)) {
      const name = pair[1].toLowerCase();
      assert.ok(!Object.hasOwn(attrs, name), "duplicate HTML attribute");
      attrs[name] = pair[2];
    }
    const script = tag[1].toLowerCase() === "script";
    const reference = script ? attrs.src : attrs.href;
    assert.ok(typeof reference === "string" && reference.startsWith("/assets/"), "external or unsupported HTML reference");
    const name = reference.slice(1);
    assert.ok(listed.has(name) && byPath.has(name), "missing HTML reference");
    if (script) {
      assert.ok(attrs.type === "module" && name === entry.file && ++scripts === 1, "unexpected HTML script");
    } else {
      assert.ok(["stylesheet", "modulepreload"].includes(attrs.rel), "unapproved HTML link");
      if (attrs.rel === "modulepreload") {
        const key = Object.keys(manifest).find(k => manifest[k].file === name);
        assert.ok(key, "preload missing from manifest");
        initial(key);
      }
    }
  }
  assert.equal(scripts, 1, "customer document must reference its sole entry");
  const initialBytes = [...staticJs].reduce((sum, name) => sum + byPath.get(name).length, 0);
  assert.ok(initialBytes <= policy.initialJavaScriptByteLimit, "initial JavaScript budget exceeded");
  return { schema: "gp.customer.artifact-review.v1", initialJavaScriptBytes: initialBytes,
    initialJavaScriptFiles: [...staticJs].sort(), totalBytes: total, productionReady: false,
    files: files.map(file => ({ path: file.path === policy.entry ? "index.html" : file.path,
      bytes: file.bytes.length, sha256: createHash("sha256").update(file.bytes).digest("hex") }))
      .sort((a, b) => a.path.localeCompare(b.path)) };
}

export function noLinkedCustomerAncestors(filename) {
  let current = path.parse(path.resolve(filename)).root;
  for (const part of path.resolve(filename).slice(current.length).split(path.sep)) {
    current = path.join(current, part);
    let st;
    try { st = fs.lstatSync(current); } catch (e) { if (e.code === "ENOENT") continue; throw e; }
    assert.ok(!st.isSymbolicLink(), "linked customer path refused");
  }
}
function regular(file, maximum = CUSTOMER_POLICY.artifactByteLimit) {
  noLinkedCustomerAncestors(file);
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const st = fs.fstatSync(fd);
    assert.ok(st.isFile() && st.nlink === 1, "ordinary unlinked artifact required");
    assert.ok(st.size <= maximum, "oversized source artifact");
    const bytes = Buffer.alloc(st.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = fs.readSync(fd, bytes, offset, bytes.length - offset, null);
      assert.ok(count > 0, "artifact changed during bounded read");
      offset += count;
    }
    assert.equal(fs.readSync(fd, Buffer.alloc(1), 0, 1, null), 0, "artifact grew during bounded read");
    const after = fs.fstatSync(fd);
    assert.ok(after.size === st.size && after.mtimeMs === st.mtimeMs, "artifact changed during read");
    return bytes;
  } finally { fs.closeSync(fd); }
}
/** Private handoff, not publication or recovery of an interrupted build.
 * A failed second move leaves the manifest outside staging and no public input.
 * A subsequent call refuses that partial state instead of reusing/repairing it.
 */
export function promoteCustomerStaging(root, { rename = fs.renameSync } = {}) {
  const container = path.join(root, CUSTOMER_POLICY.intermediateContainer);
  const staging = path.join(container, "staging");
  const publicInput = path.join(container, CUSTOMER_POLICY.publicDirectory);
  const manifest = path.join(container, CUSTOMER_POLICY.buildManifest);
  const stagedManifest = path.join(staging, CUSTOMER_POLICY.buildManifest);
  for (const location of [staging, publicInput, manifest, stagedManifest]) noLinkedCustomerAncestors(location);
  assert.ok(fs.statSync(staging).isDirectory(), "private staging directory required");
  assert.ok(!fs.existsSync(publicInput) && !fs.existsSync(manifest), "fresh private handoff targets required");
  const parsed = JSON.parse(regular(stagedManifest, 4194304).toString("utf8"));
  assert.ok(parsed && !Array.isArray(parsed) &&
    parsed[CUSTOMER_POLICY.entry]?.isEntry === true, "customer manifest required before handoff");
  rename(stagedManifest, manifest);
  rename(staging, publicInput);
}
export function assembleCustomerSite(root, policy = CUSTOMER_POLICY) {
  validateCustomerPolicy(policy);
  noLinkedCustomerAncestors(root);
  const input = path.join(root, policy.intermediateContainer);
  const publicInput = path.join(input, policy.publicDirectory);
  const output = path.join(root, policy.outputContainer);
  noLinkedCustomerAncestors(output);
  assert.ok(!fs.existsSync(output), "fresh absent customer output required");
  noLinkedCustomerAncestors(publicInput);
  const files = [];
  let aggregateBytes = 0;
  function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
      const file = path.join(dir, name), st = fs.lstatSync(file);
      assert.ok(!st.isSymbolicLink(), "linked artifact refused");
      if (st.isDirectory()) {
        const relative = path.relative(publicInput, file).split(path.sep).join("/");
        assert.ok(["assets", "customer-release"].includes(relative), "unapproved artifact directory");
        walk(file);
      }
      else {
        assert.ok(files.length < policy.fileCountLimit, "artifact file-count bound");
        assert.ok(aggregateBytes + st.size <= policy.artifactByteLimit, "aggregate artifact read bound");
        const bytes = regular(file, policy.artifactByteLimit - aggregateBytes);
        aggregateBytes += bytes.length;
        files.push({ path: path.relative(publicInput, file).split(path.sep).join("/"), bytes });
      }
    }
  }
  walk(publicInput);
  const manifest = JSON.parse(regular(path.join(input, policy.buildManifest), 4194304).toString("utf8"));
  const review = inspectCustomerArtifacts({ files, manifest, policy });
  fs.mkdirSync(output, { recursive: true });
  const receipt = path.join(output, policy.privateInventory);
  fs.writeFileSync(receipt, JSON.stringify({ status: "INCOMPLETE", productionReady: false }) + "\n", { flag: "wx" });
  const publicOutput = path.join(output, policy.publicDirectory);
  fs.mkdirSync(publicOutput);
  for (const file of files) {
    const target = path.join(publicOutput, file.path === policy.entry ? "index.html" : file.path);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.bytes, { flag: "wx" });
  }
  fs.writeFileSync(receipt, JSON.stringify({
    status: "COMPLETE_LOCAL_ARTIFACT_NOT_DEPLOYMENT_ACCEPTANCE", ...review,
  }, null, 2) + "\n");
  return review;
}
