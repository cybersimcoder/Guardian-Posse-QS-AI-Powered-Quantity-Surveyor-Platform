import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire, builtinModules } from "node:module";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const require = createRequire(path.join(repo, "artifacts/api-server/package.json"));
const { build } = require("esbuild");
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const outputBase = path.join(repo, "generated-artifacts/ubuntu-pilot");

export async function buildPilot(output = path.join(outputBase, "release")) {
  output = path.resolve(output);
  if (!output.startsWith(outputBase + path.sep)) throw new Error("Build output must stay in generated-artifacts/ubuntu-pilot");
  // No recursive cleanup: never overwrite an existing candidate or host state.
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.mkdirSync(output);
  try {
    const result = await build({
      absWorkingDir: repo,
      entryPoints: ["artifacts/api-server/src/enclave/server.ts"],
      outfile: path.join(output, "server.mjs"),
      bundle: true,
      platform: "node",
      target: "node22",
      format: "esm",
      metafile: true,
      external: ["pg-native"],
      banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
      define: { "process.env.NODE_ENV": '"production"' },
      logLevel: "warning",
    });
    const builtins = new Set(builtinModules.flatMap(name => [name, `node:${name}`]));
    const runtimeImports = [...new Set(Object.values(result.metafile.outputs)
      .flatMap(file => file.imports.filter(item => item.external).map(item => item.path)))].sort();
    if (runtimeImports.some(name => !builtins.has(name) && name !== "pg-native")) {
      throw new Error("Unbundled runtime dependency: " + runtimeImports.filter(name => !builtins.has(name)).join(", "));
    }
    const trackedInputs = Object.keys(result.metafile.inputs).sort();
    const packages = new Map();
    for (const input of trackedInputs.filter(name => name.includes("node_modules/"))) {
      let dir = path.dirname(path.resolve(repo, input));
      let pkg;
      // Some dependencies have nested package.json files containing only
      // {"type":"commonjs"}. Keep walking to the actual named package boundary.
      while (dir.startsWith(repo + path.sep)) {
        const pkgFile = path.join(dir, "package.json");
        if (fs.existsSync(pkgFile)) {
          const candidate = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
          if (candidate.name && candidate.version) { pkg = candidate; break; }
        }
        dir = path.dirname(dir);
      }
      if (!pkg) throw new Error(`Cannot identify bundled dependency: ${input}`);
      const id = `${pkg.name}@${pkg.version}`;
      if (!packages.has(id)) {
        const notices = fs.readdirSync(dir).filter(name => /^(license|licence|copying|notice)([.-]|$)/i.test(name) && fs.statSync(path.join(dir, name)).isFile()).sort();
        packages.set(id, {
          name: pkg.name, version: pkg.version, license: pkg.license ?? "NOASSERTION",
          notices: notices.map(name => ({ name, text: fs.readFileSync(path.join(dir, name), "utf8") })),
        });
      }
    }
    const dependencies = [...packages.values()].sort((a, b) => `${a.name}@${a.version}`.localeCompare(`${b.name}@${b.version}`));
    fs.writeFileSync(path.join(output, "dependencies.json"), JSON.stringify({
      scope: "Static bundled dependency inventory, not an OS/runtime SBOM or vulnerability assessment",
      optionalExcluded: ["pg-native (not required by the pure-JavaScript pg driver)"],
      runtimeImports, packages: dependencies.map(({ notices, ...pkg }) => pkg),
    }, null, 2) + "\n");
    fs.writeFileSync(path.join(output, "THIRD-PARTY-NOTICES.txt"), dependencies.map(pkg =>
      `${pkg.name}@${pkg.version} (${JSON.stringify(pkg.license)})\n${pkg.notices.map(notice => `${notice.name}\n${notice.text}`).join("\n") || "No notice file found; review license before redistribution."}`
    ).join("\n\n----------------------------------------\n\n"));
    for (const name of ["runtime.mjs", "guardian-posse-ubuntu-pilot.service", "pilot.env.example"]) {
      fs.copyFileSync(path.join(here, name), path.join(output, name));
    }
    fs.copyFileSync(path.join(repo, "docs/azure-cui/ubuntu-pilot-runbook.md"), path.join(output, "RUNBOOK.md"));
    const sourceInputs = [...new Set([...trackedInputs,
      "pnpm-lock.yaml", "pnpm-workspace.yaml", "package.json", "artifacts/api-server/package.json",
      "scripts/ubuntu-pilot/build.mjs", "scripts/ubuntu-pilot/runtime.mjs",
      "scripts/ubuntu-pilot/test-pilot.mjs",
      "scripts/ubuntu-pilot/guardian-posse-ubuntu-pilot.service", "scripts/ubuntu-pilot/pilot.env.example",
      "docs/azure-cui/ubuntu-pilot-runbook.md",
    ])].sort().map(name => ({ path: name, sha256: sha(fs.readFileSync(path.resolve(repo, name))) }));
    const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
    const files = fs.readdirSync(output).sort().map(name => ({ path: name, sha256: sha(fs.readFileSync(path.join(output, name))) }));
    const manifest = {
      schema: "gp-ubuntu-pilot-v1", status: "UNSIGNED_SYNTHETIC_PILOT_NOT_CUI_QUALIFIED",
      source: { commit: git("rev-parse", "HEAD"), trackedChanges: Boolean(git("status", "--porcelain", "--untracked-files=no")),
        inputDigest: sha(JSON.stringify(sourceInputs)), inputs: sourceInputs },
      build: { node: process.version, esbuild: require("esbuild/package.json").version,
        architecture: "JavaScript only; no bundled Node executable or native modules",
        target: "Ubuntu 24.04 LTS / Node 22 or 24 / dedicated loopback PostgreSQL" },
      limitations: ["No Azure/Vercel state exported", "No installed-host qualification", "No release signature",
        "No database schema provisioning or migration", "No FIPS/CMVP or CMMC/ATO assertion", "Not the full multi-app Hub installation"],
      files,
    };
    fs.writeFileSync(path.join(output, "release.json"), JSON.stringify(manifest, null, 2) + "\n");
    execFileSync(process.execPath, [path.join(output, "runtime.mjs"), "--verify"], { stdio: "inherit" });
    return { output, manifest };
  } catch (error) {
    // Retain failed staging for diagnosis, never emit a successful archive.
    fs.writeFileSync(path.join(output, "BUILD_FAILED"), "Candidate incomplete; do not install.\n");
    throw error;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { output } = await buildPilot();
    const archive = path.join(outputBase, "guardian-posse-ubuntu-pilot.tar.gz");
    if (fs.existsSync(archive)) throw new Error("Archive already exists; preserve it or select a clean generated output directory");
    const tar = execFileSync("tar", ["--sort=name", "--mtime=@0", "--owner=0", "--group=0",
      "--numeric-owner", "--mode=u+rwX,go+rX,go-w", "-czf", "-", "-C", output, "."],
      { maxBuffer: 64 * 1024 * 1024 });
    fs.writeFileSync(archive, tar, { flag: "wx" });
    fs.writeFileSync(archive + ".sha256", `${sha(tar)}  ${path.basename(archive)}\n`, { flag: "wx" });
    console.info(`Created ${path.relative(repo, archive)} (${tar.length} bytes). UNSIGNED pilot only.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
