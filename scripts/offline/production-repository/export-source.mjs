#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const ROOT_FILES = new Set([
  "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "tsconfig.json",
  "tsconfig.base.json", ".npmrc", ".pnpmfile.cjs", ".gitignore",
  ".dockerignore", "LICENSE", "LICENSE.md",
]);
const PROCEDURES = new Set([
  ".agents/skills/sovereign-installation/SKILL.md",
  ".agents/skills/sovereign-installation/references/native-build-regression-propagation.md",
]);
const ROOTS = new Set([
  "artifacts", "lib", "native", "desktop", "demos", "scripts", "formal",
  "deploy", "integrations", "testbed", "security",
]);
const EXTRA = [
  "docs/defense/ai-escape-reconciliation.md",
  "docs/defense/qualification-manifest.json",
  "docs/offline-edition/production-source-provenance.json",
  "scripts/offline/production-repository/export-source.mjs",
  "scripts/offline/production-repository/export-source.test.mjs",
  "scripts/offline/production-repository/README.md",
  "scripts/offline/production-repository/source-gates.workflow.yml",
  "scripts/offline/production-repository/verify-source.mjs",
  "scripts/offline/production-repository/verify-source.test.mjs",
  "scripts/offline/production-repository/test-core.sh",
  "scripts/offline/production-repository/build-inventory.mjs",
  "scripts/offline/production-repository/build-inventory.test.mjs",
  "scripts/pi-telemetry/test-pi-local-evidence-refresh.mjs",
];
const TEXT = /\.(?:[cm]?[jt]sx?|json|ya?ml|sh|ps1|py|css|scss|html|toml|sql|md|svg|ttl|c|cc|cpp|h|hpp|txt|cmake|thy|smt2|sig|pub|rs|s|ld|readme)$/i;
const DENIED_PART = /^(?:node_modules|dist|build|coverage|tmp|downloads|attached_assets|exports|backups|credentials|\.git|\.agents|\.local|\.nucleus|\.guardian-posse|\.spiderclaw)$/i;
const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");

export function eligible(file) {
  if (typeof file !== "string" || file.startsWith("/") || file.includes("\\") ||
      file.split("/").some(part => !part || part === "." || part === "..")) return false;
  if (PROCEDURES.has(file)) return true;
  if (file.split("/").some(part => DENIED_PART.test(part))) return false;
  if (/(?:^|\/)(?:\.env(?:\..*)?|hub-info\.env|profile\.md)$|\.(?:pem|key|p12|pfx|sqlite|db|dump|bak|zip|tgz|gz|pdf|docx?|xlsx?|pptx?)$/i.test(file)) return false;
  if (EXTRA.includes(file)) return true;
  if (/^docs\/offline-edition\//.test(file)) {
    return !file.includes("/generated/") && /\.(?:md|json)$/i.test(file);
  }
  if (ROOT_FILES.has(file)) return true;
  if (!ROOTS.has(file.split("/")[0])) return false;
  if (/\/(?:CMakeLists\.txt|Makefile|Dockerfile|package\.json)$/.test(file)) return true;
  if (TEXT.test(file)) return true;
  return /^artifacts\/[^/]+\/(?:src\/assets|public)\//.test(file) &&
    /\.(?:png|jpe?g|webp|ico|woff2?|ttf)$/i.test(file);
}

export function unsafeContent(bytes) {
  const text = bytes.toString("utf8");
  return /-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----(?:\s|\\n)+[A-Za-z0-9+/=]{40}/.test(text) ||
    /\b(?:gh[pousr]_[A-Za-z0-9_]{30,}|github_pat_[A-Za-z0-9_]{40,}|AKIA[A-Z0-9]{16}|sk_live_[A-Za-z0-9]{20,})\b/.test(text) ||
    /^(?:\/\/[^\s=]+\/:)?(?:_authToken|_password)\s*=\s*(?!\$\{)\S+/im.test(text);
}

export function exportSource(root, destination, extra = EXTRA, { includeWorkflow = false } = {}) {
  const resolvedRoot = fs.realpathSync(root);
  const target = path.resolve(destination);
  if (target === resolvedRoot || fs.existsSync(target)) throw Error("DESTINATION_MUST_BE_NEW");
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: resolvedRoot, encoding: "utf8" }).trim();
  const entries = execFileSync("git", ["ls-files", "--stage", "-z"], {
    cwd: resolvedRoot, maxBuffer: 16 * 1024 * 1024,
  })
    .toString().split("\0").filter(Boolean).map(line => {
      const match = /^(\d+) ([a-f0-9]{40}) ([0-3])\t(.+)$/.exec(line);
      if (!match || match[3] !== "0") throw Error("UNMERGED_OR_UNSUPPORTED_INDEX");
      return { path: match[4], mode: match[1] };
    });
  const selected = new Map(entries.filter(entry => eligible(entry.path)).map(entry => [entry.path, entry]));
  for (const file of extra) {
    if (!eligible(file)) throw Error("UNSAFE_EXTRA_PATH");
    selected.set(file, { path: file, mode: "100644" });
  }
  const inspected = [];
  for (const entry of [...selected.values()].sort((a, b) => a.path.localeCompare(b.path))) {
    const source = path.join(resolvedRoot, entry.path);
    const stat = fs.lstatSync(source);
    if (!stat.isFile() || !["100644", "100755"].includes(entry.mode) ||
        fs.realpathSync(source) !== source) throw Error("UNSAFE_SOURCE_METADATA");
    const bytes = fs.readFileSync(source);
    if (unsafeContent(bytes)) throw Error(`CONTENT_REVIEW_REQUIRED:${entry.path}`);
    inspected.push({ ...entry, bytes, sha256: sha256(bytes) });
  }
  // Complete preflight before creating any destination. No source is executed.
  const overrides = [
    { path: "README.md", source: "scripts/offline/production-repository/README.md" },
    ...(includeWorkflow ? [{
      path: ".github/workflows/production-source.yml",
      source: "scripts/offline/production-repository/source-gates.workflow.yml",
    }] : []),
  ];
  for (const item of overrides) {
    const bytes = fs.readFileSync(path.join(resolvedRoot, item.source));
    if (unsafeContent(bytes)) throw Error("UNSAFE_REPOSITORY_METADATA");
    inspected.push({ path: item.path, mode: "100644", bytes, sha256: sha256(bytes) });
  }
  fs.mkdirSync(target, { recursive: true, mode: 0o700 });
  const inventory = [];
  try {
    for (const entry of inspected) {
      const output = path.join(target, entry.path);
      fs.mkdirSync(path.dirname(output), { recursive: true, mode: 0o700 });
      fs.writeFileSync(output, entry.bytes, { flag: "wx", mode: entry.mode === "100755" ? 0o755 : 0o644 });
      inventory.push({ path: entry.path, mode: entry.mode, bytes: entry.bytes.length, sha256: entry.sha256 });
    }
    const manifest = {
      schema: "gp.sovereign.production-source.v1",
      status: "SOURCE_CANDIDATE_NOT_PRODUCTION_QUALIFIED",
      workspaceCommit: head,
      binding: "exported-bytes-not-claim-of-identical-workspace-commit",
      inventorySha256: sha256(Buffer.from(JSON.stringify(inventory))),
      files: inventory,
      exclusions: ["Git history", "customer uploads", "private agent memory", "host state",
        "environment/key files", "compiled installers", "historical release receipts"],
      automation: {
        status: includeWorkflow ? "WORKFLOW_INCLUDED_EXECUTION_NOT_VERIFIED" : "REVIEW_ONLY_NOT_ENABLED",
        template: "scripts/offline/production-repository/source-gates.workflow.yml",
        ...(includeWorkflow ? { workflow: ".github/workflows/production-source.yml" } : {}),
        activationRequires: "Reviewed GitHub workflow write permission",
      },
      gates: { sourceTests: "NOT_RECORDED", build: "NOT_RECORDED", secretScan: "HEURISTIC_ONLY",
        releaseSignatures: "NOT_VERIFIED", nativeMac: "NOT_VERIFIED", pi1: "NOT_VERIFIED",
        retainedPcmAcceptance: "NOT_VERIFIED", productionReady: false },
    };
    fs.writeFileSync(path.join(target, "source-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
    return { destination: target, status: manifest.status, files: inventory.length,
      bytes: inventory.reduce((sum, entry) => sum + entry.bytes, 0), inventorySha256: manifest.inventorySha256 };
  } catch (error) {
    // Retain a failed stage for inspection; never erase an operator's directory.
    throw error;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length < 3 || process.argv.length > 4 ||
      (process.argv[3] && process.argv[3] !== "--include-workflow")) {
    throw Error("Usage: node export-source.mjs NEW_DESTINATION [--include-workflow]");
  }
  console.log(JSON.stringify(exportSource(ROOT, process.argv[2], EXTRA,
    { includeWorkflow: process.argv[3] === "--include-workflow" }), null, 2));
}
