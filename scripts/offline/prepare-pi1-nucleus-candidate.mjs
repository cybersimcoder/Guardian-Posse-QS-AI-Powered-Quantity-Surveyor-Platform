#!/usr/bin/env node
// Build-host preparation only. Never imports the field entrypoint or touches a target.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire, isBuiltin } from "node:module";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const sdk = path.join(root, "lib/nucleus-sdk");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const check = (ok, reason) => { if (!ok) throw Error(reason); };
const inside = (parent, file) => file.startsWith(parent + path.sep);
const buildEnvKeys = new Set([
  "GP_PI1_CANDIDATE_ISOLATED", "HOME", "TMPDIR", "PATH", "LANG", "LC_ALL", "TZ",
  ...(process.platform === "darwin" ? ["__CF_USER_TEXT_ENCODING"] : []),
]);

export function regular(file, max = 8 * 1024 * 1024) {
  const st = fs.lstatSync(file);
  check(st.isFile() && !st.isSymbolicLink() && st.size <= max, "UNSAFE_INPUT_FILE");
  const bytes = fs.readFileSync(file);
  const after = fs.lstatSync(file);
  check(st.dev === after.dev && st.ino === after.ino && st.size === after.size &&
    st.mtimeMs === after.mtimeMs && st.ctimeMs === after.ctimeMs, "INPUT_CHANGED");
  return bytes;
}

function filesIn(directory) {
  check(!fs.lstatSync(directory).isSymbolicLink(), "SYMLINK_DIRECTORY_REFUSED");
  return fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
    .flatMap(entry => {
      check(!entry.isSymbolicLink(), "SYMLINK_INPUT_REFUSED");
      const file = path.join(directory, entry.name);
      return entry.isDirectory() ? filesIn(file) : [file];
    });
}

function inventory(base, files) {
  return files.sort().map(file => {
    const bytes = regular(file);
    return { path: path.relative(base, file).split(path.sep).join("/"), bytes: bytes.length, sha256: hash(bytes) };
  });
}

export function noticeFiles(directory, metadata) {
  const names = fs.readdirSync(directory);
  const licenses = names.filter(n => /^(?:licen[cs]e|copying)(?:[.-].*)?$/i.test(n))
    .filter(n => fs.lstatSync(path.join(directory, n)).isFile());
  if (licenses.length) return licenses.sort();
  // Some old npm releases carry the complete grant only in their README.
  // Preserve those original bytes; do not manufacture a license from its name.
  if (metadata.license === "MIT") {
    for (const name of names.filter(n => /^readme(?:\.md|\.txt)?$/i.test(n))) {
      const text = regular(path.join(directory, name), 1024 * 1024).toString("utf8");
      if (/Permission is hereby granted, free of charge/i.test(text) &&
          /copyright notice and this permission notice/i.test(text) &&
          /THE SOFTWARE IS PROVIDED ['"]AS IS['"]/i.test(text)) return [name];
    }
  }
  throw Error("DEPENDENCY_LICENSE_REQUIRED");
}

function write(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const fd = fs.openSync(file, "wx", 0o600);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
const json = value => JSON.stringify(value, null, 2) + "\n";

export function reserveOutput(repository, requested) {
  const parent = path.join(repository, "generated-artifacts");
  const output = path.resolve(repository, requested);
  check(path.dirname(output) === parent &&
    /^pi1-nucleus-encoder-[A-Za-z0-9_-]{1,80}$/.test(path.basename(output)), "NEW_GENERATED_STAGE_REQUIRED");
  check(fs.realpathSync(parent) === parent && fs.lstatSync(parent).isDirectory(), "UNSAFE_STAGE_PARENT");
  fs.mkdirSync(output, { mode: 0o700 }); // Occupied stages, including symlinks, are never reused.
  return output;
}

function revision() {
  const result = spawnSync("git", ["--no-optional-locks", "rev-parse", "HEAD"], {
    cwd: root, encoding: "utf8", timeout: 10000, stdio: ["ignore", "pipe", "pipe"],
  });
  check(result.status === 0 && /^[a-f0-9]{40}$/.test(result.stdout.trim()), "SOURCE_REVISION_UNAVAILABLE");
  return result.stdout.trim();
}

function externalsAreBuiltins(metafile, extra = []) {
  for (const output of Object.values(metafile.outputs))
    for (const item of output.imports)
      check(item.external && (isBuiltin(item.path) || extra.includes(item.path)), "UNPACKAGED_RUNTIME_DEPENDENCY");
}

export async function prepare({ expectedSource, output }) {
  check(/^[a-f0-9]{40}$/.test(expectedSource ?? "") && revision() === expectedSource, "SOURCE_PIN_MISMATCH");
  check(process.env.GP_PI1_CANDIDATE_ISOLATED === "1" &&
    Object.keys(process.env).every(key => buildEnvKeys.has(key)), "BUILD_ENVIRONMENT_NOT_ISOLATED");
  const sourceFiles = [...filesIn(path.join(sdk, "src")).filter(p => p.endsWith(".ts")),
    ...["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "lib/nucleus-sdk/package.json",
      "lib/nucleus-sdk/tsconfig.json", "scripts/offline/prepare-pi1-nucleus-candidate.mjs",
      "scripts/offline/prepare-pi1-nucleus-candidate.test.mjs",
      "scripts/offline/verify-pi1-nucleus-candidate.mjs", "scripts/offline/PI1_NUCLEUS_ENCODER_REPAIR.md"]
      .map(p => path.join(root, p))];
  const sourceInputs = inventory(root, sourceFiles);
  const destination = reserveOutput(root, output);
  const temporary = fs.mkdtempSync(path.join(root, "generated-artifacts/.pi1-encoder-build-"));
  fs.chmodSync(temporary, 0o700);
  try {
    const require = createRequire(path.join(root, "package.json"));
    const apiRequire = createRequire(path.join(root, "artifacts/api-server/package.json"));
    const sdkRequire = createRequire(path.join(sdk, "package.json"));
    const esbuild = apiRequire("esbuild");
    const tsc = require.resolve("typescript/bin/tsc");
    const compiled = path.join(temporary, "compiled");
    const result = spawnSync(process.execPath, [tsc, "-p", path.join(sdk, "tsconfig.json"),
      "--outDir", compiled, "--declaration", "false", "--declarationMap", "false", "--sourceMap", "false"], {
      cwd: sdk, encoding: "utf8", timeout: 120000, maxBuffer: 2 * 1024 * 1024,
      env: { PATH: path.dirname(process.execPath) + ":/usr/bin:/bin", HOME: temporary,
        TMPDIR: temporary, LANG: "C", LC_ALL: "C", TZ: "UTC" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    check(result.status === 0 && !result.error && !result.signal, "SDK_COMPILATION_FAILED");

    // Analyze imports without executing them. Keep SDK modules separate so the
    // Path C runtime hash still binds the delivered nc2Binary.js bytes.
    const analysis = await esbuild.build({
      absWorkingDir: root, entryPoints: [path.join(compiled, "bin/nucleus-field.js")],
      bundle: true, packages: "external", platform: "node", format: "esm", target: "node22",
      write: false, metafile: true, logLevel: "silent",
    });
    externalsAreBuiltins(analysis.metafile, ["express"]);
    for (const name of Object.keys(analysis.metafile.inputs)) {
      const file = path.resolve(root, name);
      check(inside(compiled, file) && file.endsWith(".js") && !file.endsWith(".test.js"), "UNEXPECTED_SDK_INPUT");
      write(path.join(destination, "runtime", path.relative(compiled, file)), regular(file));
    }
    const expressEntry = fs.realpathSync(sdkRequire.resolve("express"));
    const vendor = await esbuild.build({
      absWorkingDir: root, entryPoints: [expressEntry], bundle: true, platform: "node",
      format: "cjs", target: "node22", outfile: "express.cjs", write: false,
      metafile: true, legalComments: "inline", logLevel: "silent",
    });
    externalsAreBuiltins(vendor.metafile);
    check(vendor.outputFiles.length === 1, "UNEXPECTED_VENDOR_OUTPUT");
    write(path.join(destination, "runtime/node_modules/express/index.cjs"), vendor.outputFiles[0].contents);
    const expressManifest = sdkRequire("express/package.json");
    write(path.join(destination, "runtime/node_modules/express/package.json"), json({
      name: "express", version: expressManifest.version, type: "commonjs", main: "index.cjs",
      description: "Build-host bundled Express and exact resolved runtime dependencies; see dependency-inventory.json",
    }));
    write(path.join(destination, "runtime/package.json"), json({ type: "module", private: true }));

    const dependencyFiles = [];
    const packages = new Map();
    for (const name of Object.keys(vendor.metafile.inputs)) {
      const file = fs.realpathSync(path.resolve(root, name));
      check(inside(path.join(root, "node_modules"), file), "DEPENDENCY_OUTSIDE_WORKSPACE_STORE");
      dependencyFiles.push(file);
      let directory = path.dirname(file);
      while (!fs.existsSync(path.join(directory, "package.json"))) {
        const parent = path.dirname(directory);
        check(parent !== directory && inside(root, parent), "DEPENDENDENCY_MANIFEST_UNAVAILABLE");
        directory = parent;
      }
      if (packages.has(directory)) continue;
      const packageFile = path.join(directory, "package.json");
      const m = JSON.parse(regular(packageFile).toString("utf8"));
      check(typeof m.name === "string" && typeof m.version === "string", "DEPENDENCY_METADATA_REQUIRED");
      const licenses = noticeFiles(directory, m);
      const notices = [];
      for (const name of licenses.sort()) {
        const file = path.join(directory, name), bytes = regular(file, 1024 * 1024);
        const relative = `licenses/${hash(Buffer.from(m.name + "@" + m.version)).slice(0, 24)}/${name}`;
        write(path.join(destination, relative), bytes);
        notices.push(relative);
        dependencyFiles.push(file);
      }
      dependencyFiles.push(packageFile);
      packages.set(directory, { name: m.name, version: m.version,
        packageJsonSha256: hash(regular(packageFile)), notices });
    }
    const dependencyInputs = inventory(root, [...new Set(dependencyFiles)]);
    write(path.join(destination, "dependency-inventory.json"), json({
      packages: [...packages.values()].sort((a, b) => (a.name + a.version).localeCompare(b.name + b.version)),
      inputs: dependencyInputs,
      limitation: "Resolved build-host bytes, not publisher signatures, vulnerability clearance or native acceptance.",
    }));
    write(path.join(destination, "verify-candidate.mjs"), regular(path.join(here, "verify-pi1-nucleus-candidate.mjs")));
    write(path.join(destination, "README.md"), regular(path.join(here, "PI1_NUCLEUS_ENCODER_REPAIR.md")));

    check(revision() === expectedSource &&
      JSON.stringify(inventory(root, sourceFiles)) === JSON.stringify(sourceInputs) &&
      JSON.stringify(inventory(root, [...new Set(dependencyFiles)])) === JSON.stringify(dependencyInputs),
    "BUILD_INPUTS_CHANGED");
    const entries = inventory(destination, filesIn(destination));
    for (const entry of entries) {
      const bytes = regular(path.join(destination, entry.path));
      check(!/-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/.test(bytes.toString("utf8")),
        "PRIVATE_KEY_MATERIAL_REFUSED");
    }
    const manifest = {
      schema: "gp.pi1-nucleus.repair-candidate.v1", status: "UNSIGNED_NOT_APPROVED_FOR_INSTALLATION",
      target: { role: "existing-pi1-encoder", platform: "linux", arch: "arm64" },
      source: { commit: expectedSource, inputs: sourceInputs,
        binding: "Exact listed worktree bytes; commit is provenance, not a clean-worktree or source-approval claim." },
      tools: { node: process.versions.node, typescript: require("typescript/package.json").version, esbuild: esbuild.version },
      runtimeEntry: "runtime/bin/nucleus-field.js",
      nc2Runtime: { path: "runtime/nc2Binary.js", sha256: hash(regular(path.join(destination, "runtime/nc2Binary.js"))) },
      boundaries: { installationAuthorized: false, signatureVerified: false, physicalAcceptance: false,
        serviceChanges: false, credentialGeneration: false, releaseContentReview: "NOT_PERFORMED",
        signing: "Submit exact candidate to the existing independent release authority; this tool never signs." },
      files: entries,
    };
    // Last file: failure leaves a visibly incomplete, non-promotable stage.
    write(path.join(destination, "candidate.json"), json(manifest));
    const summary = { status: manifest.status, sourceCommit: expectedSource,
      manifestSha256: hash(regular(path.join(destination, "candidate.json"))),
      nc2RuntimeSha256: manifest.nc2Runtime.sha256, files: entries.length, packages: packages.size,
      physicalAcceptance: false, signatureVerified: false };
    return { directory: destination, ...summary };
  } finally {
    // Compiler output only; failed candidate stages are deliberately preserved.
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    check(args.length === 4 && args[0] === "--expected-source" && args[2] === "--output",
      "Usage: prepare-pi1-nucleus-candidate.mjs --expected-source COMMIT --output generated-artifacts/pi1-nucleus-encoder-NAME");
    if (process.env.GP_PI1_CANDIDATE_ISOLATED !== "1") {
      const parent = path.join(root, "generated-artifacts");
      fs.mkdirSync(parent, { recursive: true });
      check(fs.realpathSync(parent) === parent && fs.lstatSync(parent).isDirectory(), "UNSAFE_STAGE_PARENT");
      const home = fs.mkdtempSync(path.join(parent, ".pi1-candidate-home-"));
      fs.chmodSync(home, 0o700);
      try {
        // Isolate the entire compiler process, including esbuild's native child.
        // No database URLs, Node hooks, user npm configuration or signing keys.
        const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...args], {
          cwd: root, encoding: "utf8", timeout: 180000, maxBuffer: 2 * 1024 * 1024,
          env: { GP_PI1_CANDIDATE_ISOLATED: "1", HOME: home, TMPDIR: home,
            PATH: process.env.PATH || path.dirname(process.execPath) + ":/usr/bin:/bin",
            LANG: "C", LC_ALL: "C", TZ: "UTC" },
          stdio: ["ignore", "pipe", "pipe"],
        });
        process.stdout.write(child.stdout || "");
        process.stderr.write(child.stderr || "");
        check(!child.error && !child.signal && Number.isInteger(child.status), "ISOLATED_BUILD_CHILD_FAILED");
        process.exitCode = child.status;
      } finally { fs.rmSync(home, { recursive: true, force: true }); }
    } else {
      console.log(json(await prepare({ expectedSource: args[1], output: args[3] })));
    }
  } catch (error) {
    console.error(`CANDIDATE_PREPARATION_FAILED: ${error.message}`);
    process.exitCode = 1;
  }
}
