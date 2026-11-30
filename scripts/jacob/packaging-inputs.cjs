"use strict";
// Read data, never import/execute code from an operator-selected checkout.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const IDS = require("./module-ids.json");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
function regular(root, relative) {
  let file = root;
  for (const part of relative.split("/")) {
    if (!part || part === "." || part === "..") throw Error("Unsafe Jacob resource path");
    file = path.join(file, part);
    if (fs.lstatSync(file).isSymbolicLink()) throw Error(`Linked Jacob resource: ${relative}`);
  }
  if (!fs.statSync(file).isFile()) throw Error(`Missing Jacob resource: ${relative}`);
  return fs.readFileSync(file);
}
function delivery(root) {
  const file = path.join(root, "lib/verigate-contract/src/jacob-release.json");
  if (!fs.existsSync(file)) return null; // Historical source keeps its old floor.
  const c = JSON.parse(regular(root, "lib/verigate-contract/src/jacob-release.json"));
  if (!c.frontendDelivery) return null;
  const d = c.frontendDelivery;
  const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  if (c.schema !== "gp.jacob.release.v1" || c.qualification !== "candidate" ||
      c.bundleId !== "works.kojie.guardian-posse-offline" || c.entryPath !== "/jacob" ||
      d.mode !== "single-frontend" || d.id !== "guardian-qs" ||
      d.output !== "artifacts/guardian-qs/dist/public" || !Array.isArray(d.moduleIds) ||
      !same(d.moduleIds, IDS) || !same(c.components.filter(x => x.kind === "web-assets").map(x => x.id),
        ["guardian-qs", ...IDS]) ||
      !c.compatibility.some(p => p.desktopRelease === c.desktopRelease && p.cloudRelease === c.releaseId &&
        p.protocolVersion === 1 && p.qualification === "candidate"))
    throw Error("Invalid unified Jacob delivery inventory");
  return { ...d, releaseId: c.releaseId, desktopRelease: c.desktopRelease, protocolVersion: 1 };
}
function aliases(root) {
  const result = new Map([["artifacts/guardian-qs/public/kojie-tools", "../../kojie-tools/public"]]);
  if (!delivery(root)) return result;
  for (const id of IDS) {
    result.set(`artifacts/${id}/src`, `../../lib/jacob-${id}/src`);
    if (fs.existsSync(path.join(root, `artifacts/${id}/public`)))
      result.set(`lib/jacob-${id}/public`, `../../artifacts/${id}/public`);
  }
  return result;
}
function verifyAlias(root, relative) {
  const expected = aliases(root).get(relative), file = path.join(root, relative);
  if (!expected || !fs.lstatSync(file).isSymbolicLink() || fs.readlinkSync(file) !== expected)
    throw Error(`Unapproved Jacob compatibility link: ${relative}`);
  const actual = fs.realpathSync(file), target = path.resolve(path.dirname(file), expected);
  if (actual !== target || !actual.startsWith(fs.realpathSync(root) + path.sep) ||
      !fs.statSync(actual).isDirectory()) throw Error("Jacob compatibility link escaped or changed");
  return expected;
}
function files(root, relative = "", result = []) {
  const folder = path.join(root, relative);
  for (const name of fs.readdirSync(folder).sort()) {
    const rel = relative ? `${relative}/${name}` : name, item = path.join(root, rel), st = fs.lstatSync(item);
    if (st.isSymbolicLink()) throw Error(`Unexpected resource link: ${rel}`);
    if (st.isDirectory()) files(root, rel, result);
    else if (st.isFile()) result.push(rel);
    else throw Error("Special Jacob resource");
  }
  return result;
}
function checkSource(root) {
  const d = delivery(root);
  if (!d) throw Error("Unified Jacob delivery contract required");
  for (const relative of aliases(root).keys()) verifyAlias(root, relative);
  for (const id of IDS) {
    regular(root, `lib/jacob-${id}/package.json`);
    files(path.join(root, `lib/jacob-${id}/src`));
    regular(root, `artifacts/${id}/package.json`);
    if (fs.existsSync(path.join(root, `artifacts/${id}/public`))) files(path.join(root, `artifacts/${id}/public`));
  }
  for (const p of ["scripts/jacob/module-ids.json", "artifacts/guardian-qs/index.html",
    "artifacts/guardian-qs/brown-federal-demo/index.html", "artifacts/guardian-qs/brown-federal-workspace/index.html",
    "lib/brand-tokens/assets/jacob/manifest.json"]) regular(root, p);
  return d;
}
function outputFiles(root) {
  return files(root).filter(p => !["jacob-desktop-build.json", "pi-web-build.json", ".hub-base-path"].includes(p))
    .map(p => ({ path: p, sha256: hash(regular(root, p)) }))
    .sort((a, b) => Buffer.compare(Buffer.from(a.path), Buffer.from(b.path)));
}
function writeBuildRecord(root, provenance, flags) {
  const d = checkSource(root), out = path.join(root, d.output);
  // Each public resource must be carried, byte-for-byte, under its module base.
  for (const id of IDS) {
    const pub = path.join(root, `artifacts/${id}/public`);
    if (!fs.existsSync(pub)) continue;
    for (const p of files(pub))
      if (!regular(root, `${d.output}/${id}/${p}`).equals(regular(pub, p)))
        throw Error(`Missing or altered delivered module asset: ${id}/${p}`);
  }
  for (const p of ["index.html", "brown-federal-demo/index.html", "brown-federal-workspace/index.html",
    "jacob-icons/jacob-32.png", "jacob-icons/jacob-180.png", "owner-access-build.json"]) regular(out, p);
  const record = { schema: "gp.jacob.desktop-build.v1", ...d, frontendCount: 1,
    inputSha256: provenance.inputSha256, auth: flags, outputFiles: outputFiles(out),
    compatibility: "candidate", nativeAcceptance: "NOT_VERIFIED", signing: "NOT_PERFORMED" };
  fs.writeFileSync(path.join(out, "jacob-desktop-build.json"), JSON.stringify(record, null, 2) + "\n");
  return record;
}
module.exports = { delivery, aliases, verifyAlias, checkSource, regular, files, outputFiles, writeBuildRecord };
if (require.main === module) {
  try {
    const root = path.resolve(process.argv[2] || path.join(__dirname, "../.."));
    checkSource(root);
    console.log("JACOB_SINGLE_FRONTEND_SOURCE_PRESENT 11 (source presence only; not build or native acceptance)");
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
