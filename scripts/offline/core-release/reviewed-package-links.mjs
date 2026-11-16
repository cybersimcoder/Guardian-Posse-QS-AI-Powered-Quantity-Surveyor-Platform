import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { directory, hash, insist, read, relative, within } from "./production-dependency-inputs.mjs";

export function inspectPackageLink(root, name, hub) {
  relative(name); relative(hub);
  const full = path.join(root, name), before = fs.lstatSync(full);
  const match = /(?:^|\/)node_modules\/((?:@[a-z0-9._-]+\/)?[a-z0-9._-]+)$/.exec(name);
  insist(name.startsWith(hub + "/") && match && before.isSymbolicLink() &&
    before.uid === process.getuid(), "ONLY_REVIEWED_HUB_PACKAGE_LINKS_ALLOWED");
  directory(path.dirname(full));
  const target = fs.readlinkSync(full);
  insist(target.length > 0 && target.length < 1024 && !path.isAbsolute(target) &&
    !/[\\\x00-\x1f\x7f]/.test(target), "UNSAFE_PACKAGE_LINK_TEXT");
  const resolved = path.resolve(path.dirname(full), target);
  insist(target === path.relative(path.dirname(full), resolved) &&
    within(path.join(root, hub), resolved) && resolved !== path.join(root, hub) &&
    !path.relative(path.join(root, hub), resolved).split(path.sep).includes("node_modules"),
  "PACKAGE_LINK_ESCAPE_OR_STORE_TARGET");
  directory(resolved);
  insist(fs.statSync(resolved).uid === process.getuid(), "PACKAGE_LINK_TARGET_OWNER");
  const manifestPath = path.join(resolved, "package.json");
  const manifest = read(manifestPath, 2 * 1024 ** 2);
  insist(fs.lstatSync(manifestPath).nlink === 1 &&
    JSON.parse(manifest.bytes).name === match[1], "PACKAGE_LINK_IDENTITY_MISMATCH");
  const after = fs.lstatSync(full);
  insist(after.isSymbolicLink() && after.ino === before.ino && after.dev === before.dev &&
    after.mtimeMs === before.mtimeMs && after.ctimeMs === before.ctimeMs &&
    fs.readlinkSync(full) === target, "PACKAGE_LINK_DRIFT");
  return {
    row: { path: name, target, sha256: hash(Buffer.from(target)),
      packageName: match[1], targetManifestSha256: manifest.sha256 },
    manifestBytes: manifest.bytes.length,
  };
}

export function verifyPackageLinks(root, found, expected, files) {
  insist(Array.isArray(expected) && expected.length <= 100000, "REVIEWED_PACKAGE_LINKS_REQUIRED");
  const rows = expected.map(row => {
    insist(row && Object.keys(row).sort().join(",") ===
      "packageName,path,sha256,target,targetManifestSha256", "INVALID_REVIEWED_PACKAGE_LINK");
    return { path: row.path, target: row.target, sha256: row.sha256,
      packageName: row.packageName, targetManifestSha256: row.targetManifestSha256 };
  });
  found.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  insist(isDeepStrictEqual(found, rows), "EXACT_REVIEWED_PACKAGE_LINKS_MISMATCH");
  const manifests = new Map(files.map(file => [file.path, file.sha256]));
  for (const link of found) {
    const target = path.resolve(path.dirname(path.join(root, link.path)), link.target, "package.json");
    insist(manifests.get(path.relative(root, target)) === link.targetManifestSha256,
      "PACKAGE_TARGET_NOT_IN_FILE_INVENTORY");
  }
}
