import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const digest = bytes => createHash("sha256").update(bytes).digest("hex");
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(key =>
    `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}
export function createBuildPlan(outputDirectory) {
  if (!path.isAbsolute(outputDirectory) || path.resolve(outputDirectory) !== outputDirectory)
    throw Error("PRIVATE_ABSOLUTE_OUTPUT_REQUIRED");
  const require = createRequire(path.join(root, "artifacts/api-server/package.json"));
  const esbuild = JSON.parse(fs.readFileSync(require.resolve("esbuild/package.json"), "utf8"));
  const codecSourceSha256 = digest(fs.readFileSync(path.join(root, "artifacts/api-server/src/lib/embeddedCodec.ts")));
  const settings = { bundle: true, splitting: true, platform: "node", target: "node22", format: "esm",
    packages: "external", entryNames: "governor", chunkNames: "chunks/[name]-[hash]",
    outExtension: ".mjs", esbuild: esbuild.version };
  const buildSettingsDigest = digest(canonical(settings));
  return {
    outputDirectory, codecSourceSha256, buildSettingsDigest, settings,
    command: process.execPath, cwd: path.join(root, "artifacts/api-server"),
    args: [
      require.resolve("esbuild/bin/esbuild"), "src/hosted/vercel.ts", "--bundle",
      "--platform=node", "--target=node22", "--format=esm", "--packages=external", "--splitting",
      "--entry-names=governor", "--chunk-names=chunks/[name]-[hash]", "--out-extension:.js=.mjs",
      `--define:__GP_CODEC_SOURCE_SHA256__=${JSON.stringify(codecSourceSha256)}`,
      `--define:__GP_CODEC_BUILD_SETTINGS_DIGEST__=${JSON.stringify(buildSettingsDigest)}`,
      '--banner:js=import { createRequire as __gpCreateRequire } from "node:module"; const require = __gpCreateRequire(import.meta.url);',
      `--outdir=${outputDirectory}`,
      `--metafile=${path.join(outputDirectory, "build-meta.json")}`,
    ],
  };
}
const runtimePath = name => name === "governor.mjs" || /^chunks\/[A-Za-z0-9_-]+\.mjs$/.test(name);
/** Inspect compiler metadata only. Never import/evaluate emitted modules. */
export function reviewOutputGraph(meta, outputDirectory, cwd) {
  const outputs = new Map(Object.entries(meta.outputs ?? {}).map(([name, record]) =>
    [path.resolve(cwd, name), record]));
  const entry = path.join(outputDirectory, "governor.mjs");
  if (!outputs.has(entry) || outputs.size > 32) throw Error("RUNTIME_OUTPUT_GRAPH_INVALID");
  for (const [file, record] of outputs) {
    if (!runtimePath(path.relative(outputDirectory, file).split(path.sep).join("/")))
      throw Error("RUNTIME_OUTPUT_PATH_UNSAFE");
    for (const item of record.imports ?? []) {
      if (!item.external && !outputs.has(path.resolve(cwd, item.path)))
        throw Error("RUNTIME_IMPORT_NOT_IN_PACKAGE");
    }
  }
  const visited = new Set();
  const pureInputs = new Set(["src/hosted/vercel.ts", "src/hosted/origin-policy.ts",
    "src/hosted/codec-artifact-binding.ts"]);
  function visit(file) {
    if (visited.has(file)) return;
    visited.add(file);
    const record = outputs.get(file);
    if (Object.keys(record.inputs ?? {}).some(name => !pureInputs.has(name)))
      throw Error("EAGER_APPLICATION_INPUT");
    for (const item of record.imports ?? []) {
      if (item.kind === "dynamic-import") continue;
      if (item.external) {
        if (!["node:fs", "node:path", "node:url", "node:crypto", "node:module"].includes(item.path))
          throw Error("EAGER_EXTERNAL_DEPENDENCY");
      } else visit(path.resolve(cwd, item.path));
    }
  }
  visit(entry);
  return { files: [...outputs.keys()].map(file => path.relative(outputDirectory, file)
    .split(path.sep).join("/")).sort(),
    eagerModules: [...visited].map(file => path.relative(outputDirectory, file)).sort() };
}
function inventoryFiles(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === "build-meta.json") continue;
    if (entry.name === "chunks" && entry.isDirectory()) {
      for (const child of fs.readdirSync(path.join(directory, "chunks"), { withFileTypes: true })) {
        if (!child.isFile() || !runtimePath(`chunks/${child.name}`)) throw Error("BUILD_OUTPUT_UNSAFE");
        files.push(`chunks/${child.name}`);
      }
    } else {
      if (!entry.isFile() || entry.name !== "governor.mjs") throw Error("BUILD_OUTPUT_UNSAFE");
      files.push(entry.name);
    }
  }
  return files.sort();
}
function verifyPrivateParent(directory) {
  let ancestor = path.parse(directory).root;
  for (const segment of directory.slice(ancestor.length).split(path.sep).filter(Boolean)) {
    ancestor = path.join(ancestor, segment);
    const stat = fs.lstatSync(ancestor);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error("OUTPUT_PARENT_UNSAFE");
  }
  if (fs.statSync(directory).mode & 0o077) throw Error("OUTPUT_PARENT_NOT_PRIVATE");
}
export function buildGovernor(outputDirectory, runner = spawnSync) {
  if (Number(process.versions.node.split(".")[0]) !== 22) throw Error("NODE_22_REQUIRED");
  const plan = createBuildPlan(outputDirectory);
  verifyPrivateParent(path.dirname(outputDirectory));
  if (fs.existsSync(outputDirectory)) throw Error("OUTPUT_MUST_BE_NEW");
  fs.mkdirSync(outputDirectory, { mode: 0o700 });
  const result = runner(plan.command, plan.args, {
    cwd: plan.cwd, shell: false, stdio: "inherit", timeout: 120_000,
  });
  if (result.error || result.signal || result.status !== 0) throw Error("GOVERNOR_BUILD_FAILED");
  // Reject source drift between planning and compiler completion.
  if (createBuildPlan(outputDirectory).codecSourceSha256 !== plan.codecSourceSha256)
    throw Error("CODEC_SOURCE_CHANGED");
  const bundlePath = path.join(outputDirectory, "governor.mjs");
  const metaPath = path.join(outputDirectory, "build-meta.json");
  for (const file of [bundlePath, metaPath]) {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink()) throw Error("BUILD_OUTPUT_UNSAFE");
  }
  const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
  if (["src/app.ts", "src/index.ts", "src/routes/index.ts", "src/routes/auth.ts"]
    .some(file => Object.hasOwn(meta.inputs ?? {}, file))) throw Error("LEGACY_STARTUP_GRAPH_IN_BUNDLE");
  const graph = reviewOutputGraph(meta, outputDirectory, plan.cwd);
  if (JSON.stringify(inventoryFiles(outputDirectory)) !== JSON.stringify(graph.files))
    throw Error("RUNTIME_INVENTORY_MISMATCH");
  let total = 0;
  const files = graph.files.map(name => {
    const file = path.join(outputDirectory, name), stat = fs.lstatSync(file);
    total += stat.size;
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size === 0 || total > 16 * 1024 * 1024)
      throw Error("BUILD_OUTPUT_UNSAFE");
    return { path: name, sha256: digest(fs.readFileSync(file)) };
  });
  const manifest = {
    schema: "gp.hosted-codec-artifact-binding.v2", generator: "gp-governor-build-v2",
    nodeMajor: 22, codecSourceSha256: plan.codecSourceSha256,
    bundleSha256: digest(fs.readFileSync(bundlePath)), buildSettingsDigest: plan.buildSettingsDigest,
    files,
  };
  const bytes = Buffer.from(canonical(manifest) + "\n");
  if (bytes.length > 16_384) throw Error("MANIFEST_TOO_LARGE");
  fs.writeFileSync(path.join(outputDirectory, "codec-binding.json"), bytes, { flag: "wx", mode: 0o600 });
  return {
    status: "HOSTED_BUNDLE_BUILT_NOT_ACTIVATED", manifestDigest: digest(bytes),
    bundleSha256: manifest.bundleSha256, runtimeFiles: files.length, eagerModules: graph.eagerModules,
    productionReady: false, artifactPinAdopted: false,
  };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3) throw Error("USAGE_BUILD_GOVERNOR_NEW_PRIVATE_DIRECTORY");
    console.log(JSON.stringify(buildGovernor(process.argv[2])));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
