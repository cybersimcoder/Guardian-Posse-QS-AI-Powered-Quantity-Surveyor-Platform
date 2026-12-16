/**
 * Build a selected-source, no-dependency offline packet. Does not execute its
 * components, providers or installers. Refuses to replace any output directory.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
if (process.argv.length !== 3) throw Error("usage: node build-transfer-exercise.mjs NEW_OUTPUT_DIRECTORY");
const output = path.resolve(process.argv[2]);
if (fs.realpathSync(path.dirname(output)) !== path.dirname(output)) throw Error("symlink_parent_refused");
fs.mkdirSync(output, { mode: 0o700 }); // EEXIST is a stop condition, never overwrite.
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const directory = "scripts/qualification/verigate-fixtures";
const additions = [
  "scripts/qualification/build-transfer-exercise.mjs",
  "scripts/qualification/test-transfer-exercise.mjs",
  ...["TRANSFER-README.md", "transfer-exercise.mjs", "transfer-model.mjs",
    "transfer-run.sh", "transfer-verifier.mjs"].map(n => `${directory}/${n}`),
];
const git = args => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
let cachedMaster = null;
try { cachedMaster = git(["rev-parse", "--verify", "--quiet", "refs/remotes/origin/master"]); }
catch { /* A shallow/detached CI checkout need not have a local master ref. */ }
const files = [
  "package.json", "lib/nucleus-sdk/package.json",
  ...["codec", "fastCodec", "codebookBuilder"].map(n => `lib/nucleus-sdk/src/${n}.ts`),
  ...["guard.mjs", "controls.mjs", "catalog.mjs", "report.mjs", "sdk-observations.mjs",
    "fixtures.json", "transfer-exercise.mjs", "transfer-model.mjs",
    "transfer-verifier.mjs", "transfer-run.sh"].map(n => `${directory}/${n}`),
];
const copies = files.map(name => [name, name]);
copies.push(["lib/nucleus-sdk/src/nc2Binary.ts", `${directory}/transfer-vendor/nc2Binary.ts`],
  ["scripts/offline/gp-rtos-bridge-contract.mjs", `${directory}/transfer-vendor/bridge-contract.mjs`]);
const inventory = [];
for (const [source, destination] of copies) {
  const src = path.join(root, source), dst = path.join(output, destination);
  if (!fs.lstatSync(src).isFile() || fs.lstatSync(src).isSymbolicLink()) throw Error("unsafe_source");
  const bytes = fs.readFileSync(src);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, bytes, { flag: "wx", mode: 0o600 });
  inventory.push({ path: destination, originalPath: source, sha256: sha(bytes), bytes: bytes.length });
}
const native = path.join(root, "native/gp-rtos-harness/build/gp_rtos_service");
const binary = fs.existsSync(native) ? fs.readFileSync(native) : null;
const loader = binary?.toString("latin1").match(/\/nix\/store\/[^\0\n]+\/ld-linux-x86-64\.so\.2/)?.[0];
const manifest = {
  schema: "gp.transferable.selected-source.v1", files: inventory,
  codecSha256: sha(fs.readFileSync(path.join(root, "lib/nucleus-sdk/src/nc2Binary.ts"))),
  source: {
    repository: "cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform",
    branch: git(["branch", "--show-current"]) || null,
    commit: git(["rev-parse", "HEAD"]),
    cachedMaster,
    exerciseOverlay: git(["status", "--porcelain", "--untracked-files=all", "--",
      ...new Set([...copies.map(([source]) => source), ...additions])])
      ? "WORKTREE_OVERLAY_EXACT_HASHES_LISTED" : "COMMITTED_SOURCE_FILES_EXACT_HASHES_LISTED",
    remoteContactedByBuilder: false, guardModified: false, noExternalDependenciesInstalled: true,
  },
  inspection: {
    nativeBinaryPresent: !!binary, nativeBinarySha256: binary ? sha(binary) : "0".repeat(64),
    nativeLoaderPresent: !!loader && fs.existsSync(loader), nativeSourceLinkage: "NOT_ESTABLISHED",
    isabelle: "NOT_INSPECTED_BY_BUILDER; sandbox inspection found no configured executable",
  },
};
fs.writeFileSync(path.join(output, directory, "transfer-manifest.json"), JSON.stringify(manifest, null, 2) + "\n", { flag: "wx" });
fs.writeFileSync(path.join(output, "run.sh"), '#!/bin/sh\nset -eu\nHERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)\nexec sh "$HERE/scripts/qualification/verigate-fixtures/transfer-run.sh" "$@"\n', { flag: "wx" });
fs.copyFileSync(path.join(root, directory, "TRANSFER-README.md"), path.join(output, "README.md"), fs.constants.COPYFILE_EXCL);
fs.writeFileSync(path.join(output, "SOURCE_IDENTITY.json"), JSON.stringify(manifest.source, null, 2) + "\n", { flag: "wx" });
let patch = "";
for (const name of additions) {
  const content = fs.readFileSync(path.join(root, name), "utf8");
  if (!content.endsWith("\n")) throw Error("source_needs_final_newline");
  const lines = content.slice(0, -1).split("\n");
  patch += `diff --git a/${name} b/${name}\nnew file mode 100644\n--- /dev/null\n+++ b/${name}\n@@ -0,0 +1,${lines.length} @@\n`;
  patch += lines.map(line => `+${line}\n`).join("");
}
fs.writeFileSync(path.join(output, "LOCAL_CHANGES.patch"), patch, { flag: "wx" });
fs.writeFileSync(path.join(output, "INDEX.md"), [
  "# Reviewer index",
  "- README.md: gap map, numbered procedure, acceptance interpretation, CM checklist and recovery.",
  "- SOURCE_IDENTITY.json: canonical baseline and uncommitted local overlay identity.",
  "- scripts/qualification/verigate-fixtures/transfer-manifest.json: source/runtime pins.",
  "- LOCAL_CHANGES.patch: seven local additions for review only; nothing applies it automatically.",
  "- scripts/qualification/verigate-fixtures/results-*/report.json and SUMMARY.txt: retained run evidence.",
  "- SHA256SUMS: full delivered-file inventory, generated when the packet is sealed.",
  "- run.sh: one offline command; does not install or activate services.",
  "",
  "All native/proof/device/production-ack qualification remains BLOCKED.",
  "The archive checksum is integrity metadata, not an independently trusted signature.",
  "",
].join("\n"), { flag: "wx" });
console.log(JSON.stringify({ packet: output, selectedFiles: inventory.length, sourceCommit: manifest.source.commit,
  dependencies: "Node 22.15+ with permission model/module hooks/type stripping; supplied by operator, not installed",
  nativeRuntimeReady: false, productionReady: false }));
