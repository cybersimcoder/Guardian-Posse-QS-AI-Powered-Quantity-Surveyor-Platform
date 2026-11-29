#!/usr/bin/env node
/**
 * Publish footprint report and guarded workspace archive tool.
 *
 * The report is intentionally independent of the deployment service. It
 * measures the workspace using the same safe exclusions committed in
 * .replitignore, so a before/after report can be reviewed without publishing.
 *
 * Examples:
 *   node scripts/publish-footprint.mjs --output tmp/publish-footprint.json
 *   node scripts/publish-footprint.mjs --compare tmp/before.json
 *   node scripts/publish-footprint.mjs --compress screenshots --output tmp/screenshots.tar.gz
 *
 * Compression is reversible and never deletes source files. Only explicit
 * workspace-local data roots are accepted; runtime, evidence, release, and
 * dependency paths fail closed.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

export const REPORT_SCHEMA_VERSION = 1;

const WORKSPACE = fs.realpathSync(process.cwd());
const GENERATED_PATHS = [
  "desktop/lsoa-agent/release/mac-arm64",
  "desktop/lsoa-agent/release/linux-unpacked",
  "desktop/lsoa-agent/release/linux-arm64-unpacked",
  "desktop/lsoa-agent/release/win-unpacked",
  "desktop/*/resources/web",
  "desktop/*/dist",
];
export const PUBLISH_IGNORE_RULES = [
  "**/[dD][aA][rR][pP][aA]/**",
  "**/*[dD][aA][rR][pP][aA]*",
  "**/*[nN][eE][uU][rR][pP][aA][cC]*",
  "/.agents/memory/",
  "/testbed/nucleus-harness/out/",
  "/patent-filing/",
  "/native/atombeam-codec-harness/freertos/sow/",
  "**/retained/**",
  "**/source-copies/**",
  "/source-manifest.json",
  "/gpcybersecurity-relay-implementation-plan.md",
  "/research/",
  "/scripts/spiderclaw-pi/dist/",
  "/releases/gp-control-center-component-packages-1.0.0.zip*",
  "/releases/standalone-products/verified-legal-ai-1.0.0-*",
  "/releases/component-packages/gpos-stack-1.0.0-*",
  "/artifacts/guardianposse-grid/public/field-toolkit/Guardian-Posse-Operator-Manual.html",
  ".git",
  ".cache",
  ".local",
  "attached_assets",
  "node_modules",
  ".pythonlibs",
  ".venv",
  "/generated-artifacts/",
  "/.agents/outputs/",
  "desktop/lsoa-agent/release/mac-arm64",
  "desktop/lsoa-agent/release/linux-unpacked",
  "desktop/lsoa-agent/release/linux-arm64-unpacked",
  "desktop/lsoa-agent/release/win-unpacked",
  "desktop/*/resources/web",
  "desktop/*/dist",
  "**/coverage",
  "**/.turbo",
  "**/.vite",
  "**/.next",
  "**/.nuxt",
  "**/__pycache__",
  "**/*.log",
  ".pi-bundle-cache.tar.gz",
  ".pi-bundle-cache.tar.gz.tmp",
  ".pi-bundle-cache.tar.gz.web-sha256",
];
const LOCAL_ONLY_DIRS = new Set([
  ".git",
  ".cache",
  ".local",
  "node_modules",
  ".pnpm-store",
  ".pythonlibs",
  ".venv",
  "coverage",
  ".turbo",
  ".vite",
  ".next",
  ".nuxt",
  "__pycache__",
]);
const APPROVED_ARCHIVE_ROOTS = [
  "screenshots",
  ".agents/outputs",
];
const ARCHIVE_OUTPUT_ROOT = "tmp/workspace-archives";
const PROTECTED_PREFIXES = [
  "artifacts/api-server/dist",
  "artifacts/api-server/src",
  "deploy",
  "desktop",
  "docs",
  "formal",
  "lib",
  "native",
  "patent-filing",
  "scripts",
  "security",
  "src",
  "testbed",
  "learning",
  "exports",
  "downloads",
];
const PROTECTED_NAMES = new Set([
  ".env",
  ".env.example",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  ".replit",
  ".replitignore",
]);

const CATEGORY_ORDER = [
  "runtime-critical",
  "artifact-source",
  "generated-output",
  "release-staging",
  "dependency-store",
  "local-cache",
  "evidence-and-reporting",
  "documentation",
  "other",
];
const FILE_CLASS_ORDER = [
  "source",
  "runtime",
  "static-asset",
  "structured-data",
  "document",
  "archive",
  "dependency",
  "other",
];
const SOURCE_EXTENSIONS = new Set([
  ".c",
  ".cc",
  ".cpp",
  ".css",
  ".h",
  ".hpp",
  ".html",
  ".java",
  ".js",
  ".jsx",
  ".mjs",
  ".mts",
  ".py",
  ".ps1",
  ".rs",
  ".sh",
  ".sql",
  ".ts",
  ".tsx",
  ".vue",
]);
const RUNTIME_EXTENSIONS = new Set([
  ".bin",
  ".cjs",
  ".dll",
  ".dylib",
  ".exe",
  ".mjs",
  ".ps1",
  ".sh",
  ".so",
]);
const STATIC_EXTENSIONS = new Set([
  ".gif",
  ".ico",
  ".jpeg",
  ".jpg",
  ".mp3",
  ".mp4",
  ".png",
  ".svg",
  ".ttf",
  ".wav",
  ".webp",
  ".woff",
  ".woff2",
]);
const STRUCTURED_EXTENSIONS = new Set([
  ".csv",
  ".db",
  ".json",
  ".sqlite",
  ".toml",
  ".tsv",
  ".xml",
  ".yaml",
  ".yml",
]);
const DOCUMENT_EXTENSIONS = new Set([
  ".doc",
  ".docx",
  ".md",
  ".pdf",
  ".ppt",
  ".pptx",
  ".txt",
  ".xlsx",
]);
const ARCHIVE_EXTENSIONS = new Set([
  ".7z",
  ".gz",
  ".rar",
  ".tar",
  ".tgz",
  ".zip",
]);

function relativePath(file, workspace = WORKSPACE) {
  return path.relative(workspace, file).split(path.sep).join("/");
}

function isInside(candidate, parent = WORKSPACE) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

function globToRegExp(glob) {
  const normalized = glob.replace(/\\/g, "/");
  let expression = "";
  for (let index = 0; index < normalized.length; index += 1) {
    const character = normalized[index];
    if (character === "*") {
      if (normalized[index + 1] === "*") {
        if (normalized[index + 2] === "/") {
          expression += "(?:.*/)?";
          index += 2;
        } else {
          expression += ".*";
          index += 1;
        }
      } else {
        expression += "[^/]*";
      }
    } else {
      expression += /[.+?^${}()|[\]\\]/.test(character) ? `\\${character}` : character;
    }
  }
  return new RegExp(`^${expression}(?:/|$)`);
}

function publishIgnoreReason(relative) {
  const normalized = relative.replace(/\\/g, "/");
  const segments = normalized.split("/");
  if (normalized.endsWith(".log")) return "**/*.log";
  for (const rule of PUBLISH_IGNORE_RULES) {
    if (rule.startsWith("/")) {
      const anchored = rule.replace(/^\/|\/$/g, "");
      if (normalized === anchored || normalized.startsWith(`${anchored}/`)) return rule;
      continue;
    }
    if (rule.includes("*")) {
      if (globToRegExp(rule).test(normalized)) return rule;
    } else if (segments.includes(rule) || normalized === rule) {
      return rule;
    }
  }
  return null;
}

function categoryFor(relative, stat) {
  const segments = relative.split("/");
  const basename = segments.at(-1) ?? "";
  if (segments.includes("node_modules") || segments.includes(".pnpm-store") || segments.includes(".pythonlibs") || segments.includes(".venv")) {
    return "dependency-store";
  }
  if (segments.some((segment) => LOCAL_ONLY_DIRS.has(segment))) return "local-cache";
  if (segments.includes("release") || (segments.includes("resources") && segments.includes("web"))) {
    return "release-staging";
  }
  if (relative.startsWith("artifacts/api-server/dist/") || relative === "artifacts/api-server/dist") {
    return "runtime-critical";
  }
  if (relative.startsWith("scripts/spiderclaw-pi/dist/") || relative === "scripts/spiderclaw-pi/dist") {
    return "runtime-critical";
  }
  if (segments.includes("dist") || segments.includes("build")) return "generated-output";
  if (segments.includes("patent-filing") || segments.includes("formal") || segments.includes("security") || segments.includes("proof")) {
    return "evidence-and-reporting";
  }
  if (segments.includes("docs") || basename.toLowerCase().endsWith(".md")) return "documentation";
  if (segments.includes("artifacts") || segments.includes("lib") || segments.includes("scripts") || segments.includes("desktop")) {
    return stat.mode & 0o111 ? "runtime-critical" : "artifact-source";
  }
  if (stat.mode & 0o111) return "runtime-critical";
  return "other";
}

function fileClassFor(relative, stat) {
  const basename = path.basename(relative).toLowerCase();
  const extension = path.extname(basename);
  if (relative.includes("node_modules") || relative.includes(".pnpm-store") || relative.includes(".pythonlibs")) return "dependency";
  if (ARCHIVE_EXTENSIONS.has(extension) || basename.endsWith(".tar.gz")) return "archive";
  if (DOCUMENT_EXTENSIONS.has(extension)) return "document";
  if (STRUCTURED_EXTENSIONS.has(extension)) return "structured-data";
  if (STATIC_EXTENSIONS.has(extension)) return "static-asset";
  if (SOURCE_EXTENSIONS.has(extension)) return "source";
  if (RUNTIME_EXTENSIONS.has(extension) || stat.mode & 0o111) return "runtime";
  return "other";
}

function emptyTotals() {
  return { bytes: 0, files: 0 };
}

function emptyBy(keys) {
  return Object.fromEntries(keys.map((key) => [key, emptyTotals()]));
}

function newAggregate() {
  return {
    bytes: 0,
    files: 0,
    byCategory: emptyBy(CATEGORY_ORDER),
    byFileClass: emptyBy(FILE_CLASS_ORDER),
  };
}

function addFile(aggregate, relative, stat, category = categoryFor(relative, stat)) {
  const fileClass = fileClassFor(relative, stat);
  aggregate.bytes += stat.size;
  aggregate.files += 1;
  aggregate.byCategory[category].bytes += stat.size;
  aggregate.byCategory[category].files += 1;
  aggregate.byFileClass[fileClass].bytes += stat.size;
  aggregate.byFileClass[fileClass].files += 1;
}

function addExcluded(aggregate, relative, stat, reason) {
  const category = reason.includes("release") || reason.includes("resources/web") || reason.includes("/dist")
    ? "release-staging"
    : reason.includes("node_modules") || reason.includes(".pythonlibs")
      ? "dependency-store"
      : "local-cache";
  addFile(aggregate, relative, stat, category);
}

function walk(root, callback, { includeIgnored = false, excluded = null, workspace = WORKSPACE } = {}) {
  let rootStat;
  try {
    rootStat = fs.lstatSync(root);
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  if (rootStat.isSymbolicLink()) return;
  if (rootStat.isFile()) {
    const relative = relativePath(root, workspace);
    const reason = publishIgnoreReason(relative);
    if (!reason || includeIgnored) {
      callback(root, relative, rootStat, reason);
    } else if (excluded) {
      addExcluded(excluded, relative, rootStat, reason);
    }
    return;
  }
  if (!rootStat.isDirectory()) return;

  for (const name of fs.readdirSync(root).sort()) {
    const child = path.join(root, name);
    const relative = relativePath(child, workspace);
    const reason = publishIgnoreReason(relative);
    let stat;
    try {
      stat = fs.lstatSync(child);
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    if (stat.isSymbolicLink()) continue;
    if (stat.isDirectory() && reason) {
      if (includeIgnored) {
        walk(child, callback, { includeIgnored, excluded, workspace });
      } else if (excluded) {
        const directoryAggregate = sizeTree(child);
        excluded.bytes += directoryAggregate.bytes;
        excluded.files += directoryAggregate.files;
        excluded.byCategory[reason.includes("release") || reason.includes("resources/web") ? "release-staging" : "local-cache"].bytes += directoryAggregate.bytes;
        excluded.byCategory[reason.includes("release") || reason.includes("resources/web") ? "release-staging" : "local-cache"].files += directoryAggregate.files;
        excluded.byFileClass.other.bytes += directoryAggregate.bytes;
        excluded.byFileClass.other.files += directoryAggregate.files;
      }
      continue;
    }
    if (stat.isDirectory()) {
      walk(child, callback, { includeIgnored, excluded, workspace });
    } else if (stat.isFile()) {
      if (!reason || includeIgnored) callback(child, relative, stat, reason);
      else if (excluded) addExcluded(excluded, relative, stat, reason);
    }
  }
}

function sizeTree(directory) {
  const result = { bytes: 0, files: 0 };
  const visit = (current) => {
    for (const name of fs.readdirSync(current)) {
      const child = path.join(current, name);
      const stat = fs.lstatSync(child);
      if (stat.isSymbolicLink()) continue;
      if (stat.isDirectory()) visit(child);
      else if (stat.isFile()) {
        result.bytes += stat.size;
        result.files += 1;
      }
    }
  };
  visit(directory);
  return result;
}

function artifactFor(relative) {
  const segments = relative.split("/");
  if (segments[0] === "artifacts" && segments[1]) return `artifacts/${segments[1]}`;
  if (segments[0] === "desktop" && segments[1]) return `desktop/${segments[1]}`;
  if (segments[0] === "scripts" && segments[1]) return `scripts/${segments[1]}`;
  if (segments[0] === "lib" && segments[1]) return `lib/${segments[1]}`;
  return segments[0] || ".";
}

function scanWorkspace({ workspace = WORKSPACE } = {}) {
  const workspacePath = fs.realpathSync(workspace);
  const ignoreFile = path.join(workspacePath, ".replitignore");
  const fileRules = fs.existsSync(ignoreFile)
    ? fs.readFileSync(ignoreFile, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
    : null;
  const sortedFileRules = fileRules ? [...fileRules].sort() : null;
  const sortedPolicyRules = [...PUBLISH_IGNORE_RULES].sort();
  if (sortedFileRules && JSON.stringify(sortedFileRules) !== JSON.stringify(sortedPolicyRules)) {
    throw new Error(".replitignore is out of sync with the publish footprint policy");
  }
  const payload = newAggregate();
  const excluded = newAggregate();
  const byArtifact = new Map();
  const largest = [];

  walk(workspacePath, (absolute, relative, stat, reason) => {
    if (reason) return;
    addFile(payload, relative, stat);
    const artifact = artifactFor(relative);
    const aggregate = byArtifact.get(artifact) ?? newAggregate();
    addFile(aggregate, relative, stat);
    byArtifact.set(artifact, aggregate);
    largest.push({
      path: relative,
      artifact,
      category: categoryFor(relative, stat),
      fileClass: fileClassFor(relative, stat),
      bytes: stat.size,
    });
  }, { excluded, workspace: workspacePath });

  const byArtifactObject = Object.fromEntries([...byArtifact.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => [key, value]));
  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    policy: {
      publishIgnoreRules: PUBLISH_IGNORE_RULES,
      ignoreFileVerified: fileRules !== null,
      generatedPaths: GENERATED_PATHS,
      protectedPaths: PROTECTED_PREFIXES,
      compressionRoots: APPROVED_ARCHIVE_ROOTS,
    },
    publishPayload: payload,
    excludedFromPublish: excluded,
    byArtifact: byArtifactObject,
    largestContributors: largest
      .sort((left, right) => right.bytes - left.bytes || left.path.localeCompare(right.path))
      .slice(0, 50),
  };
}

function compareReports(before, after) {
  const delta = (left, right) => ({
    before: left?.bytes ?? 0,
    after: right?.bytes ?? 0,
    delta: (right?.bytes ?? 0) - (left?.bytes ?? 0),
  });
  const categories = Object.fromEntries(CATEGORY_ORDER.map((key) => [
    key,
    delta(before.publishPayload.byCategory[key], after.publishPayload.byCategory[key]),
  ]));
  const artifacts = [...new Set([
    ...Object.keys(before.byArtifact),
    ...Object.keys(after.byArtifact),
  ])].sort().map((key) => ({
    artifact: key,
    ...delta(before.byArtifact[key], after.byArtifact[key]),
  }));
  return {
    publishBytes: delta(before.publishPayload, after.publishPayload),
    excludedBytes: delta(before.excludedFromPublish, after.excludedFromPublish),
    categories,
    artifacts,
  };
}

function assertArchiveSource(source, workspace = WORKSPACE) {
  const absolute = path.resolve(workspace, source);
  if (!isInside(absolute, workspace)) throw new Error(`Archive source escapes workspace: ${source}`);
  const normalized = relativePath(absolute, workspace);
  if (!APPROVED_ARCHIVE_ROOTS.some((root) => normalized === root || normalized.startsWith(`${root}/`))) {
    throw new Error(`Archive source is not an approved data root: ${normalized}. Approved roots: ${APPROVED_ARCHIVE_ROOTS.join(", ")}`);
  }
  if (PROTECTED_NAMES.has(path.basename(normalized)) || PROTECTED_PREFIXES.some((prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`))) {
    throw new Error(`Archive source is protected: ${normalized}`);
  }
  if (publishIgnoreReason(normalized)) {
    throw new Error(`Archive source is excluded from publish and cannot be archived by this tool: ${normalized}`);
  }
  assertNoSymlinkComponents(absolute, workspace);
  const stat = fs.lstatSync(absolute);
  if (stat.isSymbolicLink()) throw new Error(`Archive source cannot be a symlink: ${normalized}`);
  return { absolute, normalized };
}

function archivePath(output, workspace = WORKSPACE) {
  const absolute = path.resolve(workspace, output);
  if (!isInside(absolute, workspace)) throw new Error(`Archive output escapes workspace: ${output}`);
  const normalized = relativePath(absolute, workspace);
  if (normalized !== ARCHIVE_OUTPUT_ROOT && !normalized.startsWith(`${ARCHIVE_OUTPUT_ROOT}/`)) {
    throw new Error(`Archive output must be under ${ARCHIVE_OUTPUT_ROOT}: ${normalized}`);
  }
  if (path.basename(absolute) === "publish-footprint.json") throw new Error("Refusing to overwrite the footprint report");
  if (lstatIfPresent(absolute)) throw new Error(`Refusing to overwrite existing archive: ${normalized}`);
  if (lstatIfPresent(`${absolute}.manifest.json`)) {
    throw new Error(`Refusing to overwrite existing archive manifest: ${normalized}.manifest.json`);
  }
  assertNoSymlinkComponents(path.dirname(absolute), workspace, { allowMissingTail: true });
  return absolute;
}

function lstatIfPresent(candidate) {
  try {
    return fs.lstatSync(candidate);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function assertNoSymlinkComponents(candidate, workspace, { allowMissingTail = false } = {}) {
  const relative = path.relative(workspace, candidate);
  let current = workspace;
  for (const segment of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    if (!fs.existsSync(current)) {
      if (allowMissingTail) return;
      throw new Error(`Archive path does not exist: ${relativePath(current, workspace)}`);
    }
    if (fs.lstatSync(current).isSymbolicLink()) {
      throw new Error(`Archive path contains a symlink: ${relativePath(current, workspace)}`);
    }
  }
}

function sha256(file) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(file));
  return hash.digest("hex");
}

function treeSha256(directory) {
  const hash = crypto.createHash("sha256");
  const files = [];
  const visit = (current) => {
    for (const name of fs.readdirSync(current).sort()) {
      const child = path.join(current, name);
      const stat = fs.lstatSync(child);
      if (stat.isSymbolicLink()) throw new Error(`Archive source contains a symlink: ${child}`);
      if (stat.isDirectory()) visit(child);
      else if (stat.isFile()) files.push(child);
    }
  };
  visit(directory);
  for (const file of files) {
    hash.update(`${path.relative(directory, file).split(path.sep).join("/")}\0`);
    hash.update(fs.readFileSync(file));
  }
  return hash.digest("hex");
}

function compressSource(source, output, { workspace = WORKSPACE } = {}) {
  const input = assertArchiveSource(source, workspace);
  const archive = archivePath(output, workspace);
  const sourceStat = fs.lstatSync(input.absolute);
  const sourceSize = sourceStat.isDirectory()
    ? sizeTree(input.absolute).bytes
    : sourceStat.size;
  // Hashing before tar validates every nested entry and fails on symlinks
  // before an archive file can be created.
  const sourceHash = sourceStat.isFile() ? sha256(input.absolute) : treeSha256(input.absolute);
  fs.mkdirSync(path.dirname(archive), { recursive: true });
  assertNoSymlinkComponents(path.dirname(archive), workspace);
  const nonce = crypto.randomUUID();
  const temporaryArchive = path.join(path.dirname(archive), `.${path.basename(archive)}.${nonce}.tmp`);
  const temporaryManifest = `${temporaryArchive}.manifest.json`;
  const result = spawnSync("tar", ["-czf", temporaryArchive, "-C", workspace, input.normalized], {
    encoding: "utf8",
  });
  if (result.error || result.status !== 0) {
    fs.rmSync(temporaryArchive, { force: true });
    throw new Error(`tar failed: ${result.error?.message ?? result.stderr ?? `exit ${result.status}`}`);
  }
  const manifest = {
    schemaVersion: 1,
    source: input.normalized,
    archive: relativePath(archive),
    originalBytes: sourceSize,
    compressedBytes: fs.statSync(temporaryArchive).size,
    sourceSha256: sourceHash,
    archiveSha256: sha256(temporaryArchive),
    createdAt: new Date().toISOString(),
    restore: `tar -xzf ${relativePath(archive)} -C .`,
    sourceRetained: true,
  };
  const manifestPath = `${archive}.manifest.json`;
  let archivePublished = false;
  try {
    fs.writeFileSync(temporaryManifest, `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
    fs.linkSync(temporaryArchive, archive);
    archivePublished = true;
    fs.linkSync(temporaryManifest, manifestPath);
  } catch (error) {
    if (archivePublished) fs.rmSync(archive, { force: true });
    throw new Error(`Could not publish archive atomically: ${error.message}`);
  } finally {
    fs.rmSync(temporaryArchive, { force: true });
    fs.rmSync(temporaryManifest, { force: true });
  }
  return manifest;
}

function parseArguments(args) {
  const options = { roots: [], output: null, compare: null, compress: null, help: false };
  for (let index = 0; index < args.length; index += 1) {
    const option = args[index];
    if (option === "--root") options.roots.push(args[++index] ?? "");
    else if (option === "--output") options.output = args[++index] ?? "";
    else if (option === "--compare") options.compare = args[++index] ?? "";
    else if (option === "--compress") options.compress = args[++index] ?? "";
    else if (option === "--help") options.help = true;
    else throw new Error(`Unknown option: ${option}`);
  }
  return options;
}

export { compareReports, compressSource, scanWorkspace };

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const options = parseArguments(process.argv.slice(2));
    if (options.help) {
      process.stdout.write([
        "Usage:",
        "  node scripts/publish-footprint.mjs [--output FILE] [--compare REPORT.json]",
        "  node scripts/publish-footprint.mjs --compress ROOT --output ARCHIVE.tar.gz",
        "",
        "Compression is limited to screenshots and .agents/outputs and never deletes source.",
        "",
      ].join("\n"));
    } else if (options.compress) {
      if (!options.output) throw new Error("--compress requires --output ARCHIVE.tar.gz");
      process.stdout.write(`${JSON.stringify(compressSource(options.compress, options.output), null, 2)}\n`);
    } else {
      const report = scanWorkspace();
      if (options.compare) {
        const before = JSON.parse(fs.readFileSync(path.resolve(WORKSPACE, options.compare), "utf8"));
        report.comparison = compareReports(before, report);
      }
      const json = `${JSON.stringify(report, null, 2)}\n`;
      if (options.output) {
        const output = path.resolve(WORKSPACE, options.output);
        if (!isInside(output)) throw new Error(`Report output escapes workspace: ${options.output}`);
        fs.mkdirSync(path.dirname(output), { recursive: true });
        fs.writeFileSync(output, json);
      } else {
        process.stdout.write(json);
      }
    }
  } catch (error) {
    process.stderr.write(`publish footprint failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}