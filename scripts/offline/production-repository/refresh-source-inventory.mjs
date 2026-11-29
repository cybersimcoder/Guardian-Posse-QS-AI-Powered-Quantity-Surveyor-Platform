#!/usr/bin/env node
// Regenerate unsigned candidate inventory only. Never signs or promotes a release.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { eligible, unsafeContent } from "./export-source.mjs";

export function refreshSourceInventory(directory) {
  const root = fs.realpathSync(directory);
  const git = args => execFileSync("git", args, { cwd: root, maxBuffer: 16 * 1024 * 1024 }).toString();
  if (fs.realpathSync(git(["rev-parse", "--show-toplevel"]).trim()) !== root)
    throw Error("CHECKOUT_ROOT_REQUIRED");
  const manifestPath = path.join(root, "source-manifest.json");
  if (!fs.lstatSync(manifestPath).isFile() || fs.lstatSync(manifestPath).isSymbolicLink())
    throw Error("UNSAFE_MANIFEST");
  const previous = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (previous.schema !== "gp.sovereign.production-source.v1" ||
      previous.status !== "SOURCE_CANDIDATE_NOT_PRODUCTION_QUALIFIED" ||
      previous.gates?.productionReady !== false) throw Error("CANDIDATE_INVENTORY_REQUIRED");
  const rows = git(["ls-files", "--stage", "-z"]).split("\0").filter(Boolean);
  const files = [];
  for (const row of rows) {
    const match = /^(\d+) ([a-f0-9]{40}) ([0-3])\t(.+)$/.exec(row);
    if (!match || match[3] !== "0") throw Error("UNMERGED_OR_UNSUPPORTED_INDEX");
    const [, mode, , , relative] = match;
    if (!eligible(relative)) continue;
    if (!["100644", "100755"].includes(mode)) throw Error(`UNSAFE_SOURCE_METADATA:${relative}`);
    const file = path.join(root, relative);
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || fs.realpathSync(file) !== file ||
        ((stat.mode & 0o111) !== 0) !== (mode === "100755"))
      throw Error(`UNSAFE_SOURCE_METADATA:${relative}`);
    const bytes = fs.readFileSync(file);
    if (unsafeContent(bytes)) throw Error(`CONTENT_REVIEW_REQUIRED:${relative}`);
    files.push({ path: relative, mode, bytes: bytes.length,
      sha256: crypto.createHash("sha256").update(bytes).digest("hex") });
  }
  files.sort((a, b) => a.path.localeCompare(b.path));
  const manifest = {
    ...previous,
    workspaceCommit: git(["rev-parse", "HEAD"]).trim(),
    binding: "tracked-eligible-worktree-source-bytes-not-a-release-signature-or-clean-checkout-attestation",
    inventorySha256: crypto.createHash("sha256").update(JSON.stringify(files)).digest("hex"),
    files,
    legacyBoundary: "Tracked paths outside this source policy remain outside qualification; this inventory does not claim complete repository or runtime acceptance.",
    changeScope: "Private Jacob Hub source review, desktop dashboard controls and retired-content safeguards; not installed or production-qualified",
    gates: { ...previous.gates, sourceTests: "NOT_RECORDED", build: "NOT_RECORDED",
      secretScan: "HEURISTIC_ONLY", productionReady: false },
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  return { files: files.length, inventorySha256: manifest.inventorySha256, productionReady: false };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw Error("Usage: node refresh-source-inventory.mjs CHECKOUT_ROOT");
  console.log(JSON.stringify(refreshSourceInventory(process.argv[2])));
}
