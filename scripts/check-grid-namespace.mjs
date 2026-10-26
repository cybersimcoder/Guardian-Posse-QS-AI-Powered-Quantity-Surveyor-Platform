#!/usr/bin/env node
// Guard the active product namespace without rewriting historical evidence.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

const legacy = ["atombeam", "grid"].join("-");
const canonical = "guardianposse-grid";
const grid = `artifacts/${canonical}`;
const manifest = `${grid}/.replit-artifact/artifact.toml`;
const fieldRepair = `${grid}/public/field-toolkit/grid-local-auth-repair.cjs`;
const fieldRepairHash = "39664428b98d0b4390ca454e6a3ffa7a10b0872a93fed8af996a008ec8c60aa5";
const historicalPatent = `${grid}/src/lib/patent.ts`;
const omittedDirectories = new Set(["node_modules", "dist", ".git", "public", "out", "target"]);
const textExtension = /\.(?:[cm]?[jt]sx?|json|ya?ml|toml|sh|md|txt|html|css|py)$/;

export function checkGridNamespace(root) {
  const errors = [];
  const file = relative => path.join(root, relative);
  if (fs.existsSync(file(`artifacts/${legacy}`))) errors.push("Legacy product directory still exists.");
  const packagePath = file(`${grid}/package.json`);
  if (!fs.existsSync(packagePath) ||
      JSON.parse(fs.readFileSync(packagePath, "utf8")).name !== `@workspace/${canonical}`) {
    errors.push("Canonical Grid package is missing or misnamed.");
  }
  const lock = file("pnpm-lock.yaml");
  if (!fs.existsSync(lock) ||
      !fs.readFileSync(lock, "utf8").includes(`  artifacts/${canonical}:`)) {
    errors.push("Canonical Grid lockfile importer is missing.");
  }
  function inspect(relative) {
    if (relative === historicalPatent) return; // Retained legal text, not executable wiring.
    const absolute = file(relative);
    const stat = fs.lstatSync(absolute);
    if (stat.isSymbolicLink()) return;
    if (stat.isDirectory()) {
      if (omittedDirectories.has(path.basename(relative))) return;
      for (const name of fs.readdirSync(absolute)) inspect(`${relative}/${name}`);
      return;
    }
    if (!textExtension.test(relative) && relative !== ".replit" && relative !== "Dockerfile.web") return;
    const content = fs.readFileSync(absolute, "utf8");
    const lines = content.split(/\r?\n/);
    for (let index = 0; index < lines.length; index++) {
      if (!lines[index].includes(legacy)) continue;
      // Platform record IDs are immutable; commands and paths are not.
      if (relative === manifest && lines[index].trim() === `id = "artifacts/${legacy}"`) continue;
      errors.push(`${relative}:${index + 1}: legacy Grid namespace in active configuration/source.`);
    }
  }
  for (const directory of ["artifacts", "scripts", "lib", "native", ".github"]) {
    if (fs.existsSync(file(directory))) inspect(directory);
  }
  for (const config of [".replit", "Dockerfile.web", "nginx.conf.template", "pnpm-lock.yaml", "package.json"]) {
    if (fs.existsSync(file(config))) inspect(config);
  }
  // This narrowly scoped Mac handoff is deliberately outside current product wiring.
  if (fs.existsSync(file(fieldRepair))) {
    const digest = createHash("sha256").update(fs.readFileSync(file(fieldRepair))).digest("hex");
    if (digest !== fieldRepairHash) errors.push("Previously delivered Mac repair bytes changed.");
  }
  return errors;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const errors = checkGridNamespace(process.cwd());
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  } else console.log("Grid namespace check passed: canonical package, paths and commands; historical records preserved.");
}
