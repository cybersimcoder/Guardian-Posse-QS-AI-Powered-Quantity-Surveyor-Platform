#!/usr/bin/env node
/**
 * Read-only bundle census. It deliberately uses lstat and never descends into
 * symlinks, so a repository checkout cannot make a census read outside itself.
 *
 * Examples:
 *   node scripts/bundle-census.mjs > bundle-census.json
 *   node scripts/bundle-census.mjs --root artifacts/api-server/dist --root deploy/airgap/dist
 *   node scripts/bundle-census.mjs --compare previous-census.json
 */
import fs from "node:fs";
import path from "node:path";

export const CATEGORIES = [
  "artifact",
  "runtime",
  "dependency",
  "static-data",
  "target-specific-payload",
];

const EXCLUDED_DIRECTORIES = new Set([
  ".git", ".cache", ".turbo", ".vite", ".next", ".nuxt", ".pnpm-store",
  "coverage", "tmp", "temp", "__pycache__",
]);
const STATIC_EXTENSIONS = new Set([
  ".json", ".csv", ".tsv", ".xml", ".yaml", ".yml", ".db", ".sqlite",
  ".pdf", ".txt", ".md", ".map",
]);
const RUNTIME_EXTENSIONS = new Set([".js", ".mjs", ".cjs", ".sh", ".py", ".ps1", ".exe", ".dll", ".so", ".dylib"]);
const TARGET_MARKER = /(?:^|[-_.])(arm64|aarch64|amd64|x86_64|x64|ia32|linux|darwin|win32|windows|raspberry|pi[0-9]?)(?:[-_.]|$)/i;

function inside(workspace, candidate) {
  const relative = path.relative(workspace, candidate);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

function displayPath(workspace, file) {
  return path.relative(workspace, file).split(path.sep).join("/");
}

function lexical(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function categoryFor(relativePath, stat) {
  const segments = relativePath.split("/");
  const basename = segments.at(-1);
  if (segments.includes("node_modules") || segments.includes("vendor")) return "dependency";
  if (TARGET_MARKER.test(relativePath)) return "target-specific-payload";
  if (segments.some((segment) => ["assets", "static", "public", "data", "models"].includes(segment))
      || STATIC_EXTENSIONS.has(path.extname(basename).toLowerCase())) return "static-data";
  if (RUNTIME_EXTENSIONS.has(path.extname(basename).toLowerCase()) || (stat.mode & 0o111) !== 0) return "runtime";
  return "artifact";
}

function emptyCategories() {
  return Object.fromEntries(CATEGORIES.map((category) => [category, { bytes: 0, files: 0 }]));
}

function defaultRoots(workspace) {
  const roots = [];
  const artifacts = path.join(workspace, "artifacts");
  try {
    for (const name of fs.readdirSync(artifacts).sort()) {
      const dist = path.join(artifacts, name, "dist");
      if (fs.existsSync(dist)) roots.push(displayPath(workspace, dist));
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  for (const root of ["deploy/airgap/dist", "scripts/spiderclaw-pi/dist"]) {
    if (fs.existsSync(path.join(workspace, root))) roots.push(root);
  }
  return roots;
}

/**
 * Collects regular files below roots. Roots must be workspace-relative. Missing
 * roots are represented as empty targets to make before/after reports stable.
 */
export function census({ workspace = process.cwd(), roots } = {}) {
  const workspacePath = fs.realpathSync(workspace);
  const requestedRoots = (roots?.length ? roots : defaultRoots(workspacePath))
    .map((root) => root.split(path.sep).join("/"))
    .sort();
  const targets = [];
  const contributors = [];

  for (const root of requestedRoots) {
    const absoluteRoot = path.resolve(workspacePath, root);
    if (!inside(workspacePath, absoluteRoot)) {
      throw new Error(`Root escapes workspace: ${root}`);
    }
    const target = { path: displayPath(workspacePath, absoluteRoot), bytes: 0, files: 0, categories: emptyCategories() };
    let rootStat;
    try {
      rootStat = fs.lstatSync(absoluteRoot);
    } catch (error) {
      if (error.code === "ENOENT") {
        targets.push(target);
        continue;
      }
      throw error;
    }
    if (rootStat.isSymbolicLink()) {
      targets.push(target);
      continue;
    }
    const visit = (directory) => {
      for (const name of fs.readdirSync(directory).sort()) {
        if (EXCLUDED_DIRECTORIES.has(name)) continue;
        const file = path.join(directory, name);
        const stat = fs.lstatSync(file);
        if (stat.isSymbolicLink()) continue;
        if (stat.isDirectory()) {
          visit(file);
        } else if (stat.isFile()) {
          const relative = displayPath(workspacePath, file);
          const category = categoryFor(relative, stat);
          target.bytes += stat.size;
          target.files += 1;
          target.categories[category].bytes += stat.size;
          target.categories[category].files += 1;
          contributors.push({ path: relative, target: target.path, category, bytes: stat.size });
        }
      }
    };
    if (rootStat.isDirectory()) visit(absoluteRoot);
    else if (rootStat.isFile()) {
      const relative = displayPath(workspacePath, absoluteRoot);
      const category = categoryFor(relative, rootStat);
      target.bytes = rootStat.size;
      target.files = 1;
      target.categories[category] = { bytes: rootStat.size, files: 1 };
      contributors.push({ path: relative, target: target.path, category, bytes: rootStat.size });
    }
    targets.push(target);
  }

  const categories = emptyCategories();
  for (const target of targets) {
    for (const category of CATEGORIES) {
      categories[category].bytes += target.categories[category].bytes;
      categories[category].files += target.categories[category].files;
    }
  }
  const totalBytes = CATEGORIES.reduce((total, category) => total + categories[category].bytes, 0);
  return {
    schemaVersion: 1,
    roots: requestedRoots,
    total: { bytes: totalBytes, files: targets.reduce((total, target) => total + target.files, 0) },
    categories,
    targets,
    largestContributors: contributors
      .sort((a, b) => b.bytes - a.bytes || lexical(a.path, b.path))
      .slice(0, 20),
  };
}

export function compareCensus(before, after) {
  const byPath = new Map(before.targets.map((target) => [target.path, target]));
  const afterPaths = new Set(after.targets.map((target) => target.path));
  const paths = [...new Set([...byPath.keys(), ...afterPaths])].sort(lexical);
  const zero = () => ({ bytes: 0, files: 0 });
  return {
    total: { before: before.total.bytes, after: after.total.bytes, delta: after.total.bytes - before.total.bytes },
    categories: Object.fromEntries(CATEGORIES.map((category) => [
      category,
      { before: before.categories?.[category]?.bytes ?? 0, after: after.categories[category].bytes,
        delta: after.categories[category].bytes - (before.categories?.[category]?.bytes ?? 0) },
    ])),
    targets: paths.map((targetPath) => {
      const prior = byPath.get(targetPath) ?? { bytes: 0, files: 0, categories: Object.fromEntries(CATEGORIES.map((key) => [key, zero()])) };
      const current = after.targets.find((target) => target.path === targetPath) ?? { bytes: 0, files: 0, categories: Object.fromEntries(CATEGORIES.map((key) => [key, zero()])) };
      return { path: targetPath, before: prior.bytes, after: current.bytes, delta: current.bytes - prior.bytes };
    }),
  };
}

function parseArguments(args) {
  const roots = [];
  let compare;
  let output;
  for (let index = 0; index < args.length; index += 1) {
    const option = args[index];
    if (option === "--root") roots.push(args[++index] ?? "");
    else if (option === "--compare") compare = args[++index] ?? "";
    else if (option === "--output") output = args[++index] ?? "";
    else if (option === "--help") return { help: true };
    else throw new Error(`Unknown option: ${option}`);
  }
  return { roots, compare, output };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const options = parseArguments(process.argv.slice(2));
    if (options.help) {
      process.stdout.write("Usage: node scripts/bundle-census.mjs [--root PATH]... [--compare PREVIOUS.json] [--output FILE]\n");
    } else {
      const report = census({ roots: options.roots });
      if (options.compare) report.comparison = compareCensus(JSON.parse(fs.readFileSync(options.compare, "utf8")), report);
      const json = `${JSON.stringify(report, null, 2)}\n`;
      if (options.output) fs.writeFileSync(options.output, json);
      else process.stdout.write(json);
    }
  } catch (error) {
    process.stderr.write(`bundle census failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}