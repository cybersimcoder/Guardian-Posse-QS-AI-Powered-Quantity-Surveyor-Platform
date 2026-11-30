import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { sha256File } from "./file-digest.mjs";
import { MODULE_IDS } from "../jacob/module-ids.mjs";

const SCHEMA = "gp.pi-web-build.v1";
const MARKER = "pi-web-build.json";
const BASES = { "guardian-qs": "/", "guardianposse-grid": "/guardianposse-grid/" };
const IGNORED = new Set(["node_modules", ".git", ".cache"]);

function appRoot(root, app) {
  if (!Object.hasOwn(BASES, app)) throw new Error("Unsupported Pi frontend");
  return path.join(root, "artifacts", app);
}

// Sorted path + bounded exact-byte digests. Never use timestamps for identity.
// Missing inputs and symlinks fail closed rather than disappearing from scope.
function treeDigest(root, inputs, excluded = new Set()) {
  const files = [];
  function visit(relative) {
    if (excluded.has(relative)) return;
    const absolute = path.join(root, relative);
    const stat = fs.lstatSync(absolute);
    if (stat.isSymbolicLink()) throw new Error("Symlink in Pi frontend build inputs");
    if (stat.isFile()) {
      files.push(relative.split(path.sep).join("/"));
    } else if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(absolute).sort()) {
        if (!IGNORED.has(entry) && !entry.endsWith(".tsbuildinfo")) visit(path.join(relative, entry));
      }
    } else throw new Error("Unsupported Pi frontend build input");
  }
  for (const input of inputs) visit(input);
  const digest = crypto.createHash("sha256");
  for (const file of files.sort()) {
    digest.update(file).update("\0").update(sha256File(path.join(root, file))).update("\0");
  }
  return digest.digest("hex");
}

export function frontendInputDigest(root, app) {
  appRoot(root, app);
  const appPath = path.join("artifacts", app);
  const inputs = [
    ...["src", "public", "scripts", "index.html", "package.json", "vite.config.ts", "tsconfig.json"]
      .map(file => path.join(appPath, file)),
    "lib", "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "tsconfig.base.json",
    "scripts/lib/pi-web-build-provenance.mjs", "scripts/lib/file-digest.mjs",
    "scripts/jacob",
  ];
  const excluded = new Set();
  for (const id of MODULE_IDS) {
    const canonical = path.join("lib", `jacob-${id}`);
    if (!fs.existsSync(path.join(root, canonical, "package.json"))) continue;
    const original = path.join("artifacts", id);
    const sourceAlias = path.join(original, "src");
    if (fs.readlinkSync(path.join(root, sourceAlias)) !== path.relative(original, path.join(canonical, "src"))) {
      throw new Error("Unexpected Jacob compatibility source alias");
    }
    // Canonical source is hashed through lib. Validate this exact compatibility
    // alias instead of following arbitrary source links.
    excluded.add(sourceAlias);
    const publicAlias = path.join(canonical, "public");
    if (fs.existsSync(path.join(root, publicAlias))) {
      const target = path.join(original, "public");
      if (fs.readlinkSync(path.join(root, publicAlias)) !== path.relative(canonical, target)) {
        throw new Error("Unexpected Jacob public asset alias");
      }
      excluded.add(publicAlias);
      inputs.push(target);
    }
  }
  if (app === "guardian-qs") {
    // This existing, fixed repository alias supplies QS's shared public assets.
    // Validate the literal link and hash the actual target; never skip its bytes
    // or follow arbitrary links supplied by another input.
    const alias = path.join(appPath, "public/kojie-tools");
    if (fs.readlinkSync(path.join(root, alias)) !== "../../kojie-tools/public") {
      throw new Error("Unexpected QS shared public asset alias");
    }
    excluded.add(alias);
    // QS compiles these pages directly via its Vite alias and builds both
    // white-label HTML entrypoints, not only its root document.
    inputs.push(
      "artifacts/kojie-tools/public", "artifacts/kojie-tools/src",
      "artifacts/kojie-tools/package.json", "artifacts/kojie-tools/tsconfig.json",
      path.join(appPath, "brown-federal-demo/index.html"),
      path.join(appPath, "brown-federal-workspace/index.html"),
    );
  }
  return treeDigest(root, inputs, excluded);
}

function outputDigest(root, app) {
  const output = path.join(appRoot(root, app), "dist/public");
  if (!fs.statSync(path.join(output, "index.html")).isFile()) throw new Error("Missing frontend entrypoint");
  return treeDigest(output, ["."], new Set([MARKER]));
}

/** Called before compilation, never retroactively on an existing dist. */
export function beginFrontendBuild(root, app, basePath) {
  const directory = appRoot(root, app);
  fs.rmSync(path.join(directory, "dist/public", MARKER), { force: true });
  fs.rmSync(path.join(directory, "dist/public", `${MARKER}.tmp`), { force: true });
  return { schema: SCHEMA, app, basePath, inputSha256: frontendInputDigest(root, app) };
}

/** Called only after Vite and any post-build metadata writers have succeeded. */
export function finishFrontendBuild(root, initial) {
  if (initial.schema !== SCHEMA || initial.inputSha256 !== frontendInputDigest(root, initial.app)) {
    throw new Error("Frontend inputs changed during build; no Pi provenance issued");
  }
  const record = { ...initial, outputSha256: outputDigest(root, initial.app) };
  const file = path.join(appRoot(root, initial.app), "dist/public", MARKER);
  fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(record, null, 2)}\n`);
  fs.renameSync(`${file}.tmp`, file);
}

/** Returns a checksum identity, not a publisher signature or release approval. */
export function verifiedFrontendIdentity(root, app) {
  const file = path.join(appRoot(root, app), "dist/public", MARKER);
  const record = JSON.parse(fs.readFileSync(file, "utf8"));
  if (record.schema !== SCHEMA || record.app !== app || record.basePath !== BASES[app]
    || record.inputSha256 !== frontendInputDigest(root, app)
    || record.outputSha256 !== outputDigest(root, app)) {
    throw new Error("Missing, altered or stale Pi frontend build provenance");
  }
  return crypto.createHash("sha256").update(JSON.stringify([
    record.schema, record.app, record.basePath, record.inputSha256, record.outputSha256,
  ])).digest("hex");
}
