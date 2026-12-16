#!/usr/bin/env node
/**
 * Reversible source relocation, not a deployment or data migration.
 * Actual page bytes move into reusable workspace libraries. The previous source
 * paths become compatibility symlinks, never divergent copies of those pages.
 */
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { MODULE_IDS } from "./module-ids.mjs";
export { MODULE_IDS } from "./module-ids.mjs";
const exists = async p => Boolean(await fs.lstat(p).catch(() => null));
async function sourceTree(root) {
  const rows = [];
  async function walk(dir, prefix = "") {
    for (const entry of (await fs.readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full, rel);
      else if (entry.isSymbolicLink()) rows.push([rel, "symlink", await fs.readlink(full)]);
      else {
        const bytes = await fs.readFile(full);
        rows.push([rel, bytes.length, createHash("sha256").update(bytes).digest("hex")]);
      }
    }
  }
  await walk(root);
  return { files: rows.length, checksum: createHash("sha256").update(JSON.stringify(rows)).digest("hex") };
}
export async function consolidateModule(root, id, apply = false) {
  if (!MODULE_IDS.includes(id)) throw new Error(`Unknown module: ${id}`);
  const artifact = path.join(root, "artifacts", id);
  const source = path.join(artifact, "src");
  const library = path.join(root, "lib", `jacob-${id}`);
  const target = path.join(library, "src");
  const original = JSON.parse(await fs.readFile(path.join(artifact, "package.json"), "utf8"));
  const stat = await fs.lstat(source);
  if (stat.isSymbolicLink()) {
    if (await fs.realpath(source) !== await fs.realpath(target)) throw new Error(`Unexpected source symlink: ${id}`);
    const manifest = JSON.parse(await fs.readFile(path.join(library, "package.json"), "utf8"));
    if (manifest.jacobModule?.sourceArtifact !== id) throw new Error(`Unrecognized canonical module: ${id}`);
    return { id, canonicalSource: `lib/jacob-${id}/src`, compatibilitySource: `artifacts/${id}/src`, state: "canonical", ...await sourceTree(target) };
  }
  if (!stat.isDirectory()) throw new Error(`Not a source directory: ${id}`);
  if (await exists(library)) throw new Error(`Refusing to overwrite ${library}`);
  const before = await sourceTree(source);
  const result = { id, canonicalSource: `lib/jacob-${id}/src`, compatibilitySource: `artifacts/${id}/src`, state: apply ? "canonical" : "planned", ...before };
  if (!apply) return result;

  await fs.mkdir(library, { recursive: true });
  const dependencies = { ...original.devDependencies, ...original.dependencies };
  delete dependencies.react;
  delete dependencies["react-dom"];
  const manifest = {
    name: `@workspace/jacob-${id}`, version: "0.1.0", private: true, type: "module",
    jacobModule: { sourceArtifact: id, sourceAuthority: "canonical", compatibility: "source-only; not native release acceptance" },
    exports: {
      "./app": { types: "./contract.ts", default: "./entry.tsx" },
      ...(original.exports ?? {}),
    },
    peerDependencies: { react: "^19.0.0", "react-dom": "^19.0.0" },
    devDependencies: {
      react: original.dependencies?.react ?? original.devDependencies?.react ?? "catalog:",
      "react-dom": original.dependencies?.["react-dom"] ?? original.devDependencies?.["react-dom"] ?? "catalog:",
    },
    dependencies: { ...dependencies, "@workspace/jacob-shell": "workspace:*" },
  };
  await fs.writeFile(path.join(library, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  await fs.writeFile(path.join(library, "contract.ts"),
    'import type { ComponentType } from "react";\ndeclare const App: ComponentType;\nexport default App;\n');
  await fs.writeFile(path.join(library, "tsconfig.json"), JSON.stringify({
    extends: "../../tsconfig.base.json", include: ["contract.ts"],
    compilerOptions: { composite: true, declaration: true, declarationMap: true, emitDeclarationOnly: true, outDir: "dist/types", rootDir: "." },
  }, null, 2) + "\n");
  const main = await fs.readFile(path.join(source, "main.tsx"), "utf8");
  const fromSource = specifier => {
    if (!specifier.startsWith(".")) return specifier;
    const relative = path.posix.normalize(`src/${specifier}`);
    return relative.startsWith(".") ? relative : `./${relative}`;
  };
  const styles = [...main.matchAll(/(?:^|\n)\s*import\s+["']([^"']+)["'];?/g)]
    .map(([, p]) => fromSource(p));
  // Preserve existing analytics initialization, not a new tracking integration.
  const analyticsImport = main.match(/import\s+\{\s*initPostHog\s*\}\s+from\s+["']([^"']+)["'];?/);
  let entry = styles.map(p => `import ${JSON.stringify(p)};`).join("\n") + "\n";
  if (analyticsImport) {
    const p = fromSource(analyticsImport[1]);
    entry += `import { initPostHog } from ${JSON.stringify(p)};\ninitPostHog();\n`;
  }
  const providers = [];
  const locale = styles.find(p => /\/i18n(?:\.tsx?)?$/.test(p));
  if (locale) {
    entry += `import { I18nextProvider } from "react-i18next";\nimport i18n from ${JSON.stringify(locale)};\n`;
    providers.push({ name: "I18nextProvider", props: " i18n={i18n}", order: -1 });
  }
  for (const name of ["AppearanceProvider", "ErrorBoundary"]) {
    const declared = main.match(new RegExp(`import\\s+\\{\\s*${name}\\s*\\}\\s+from\\s+["']([^"']+)["']`));
    const order = main.indexOf(`<${name}`);
    if (!declared || order < 0) continue;
    entry += `import { ${name} } from ${JSON.stringify(fromSource(declared[1]))};\n`;
    providers.push({ name, props: "", order });
  }
  if (providers.length) {
    let body = "<App />";
    for (const p of providers.sort((a, b) => b.order - a.order)) body = `<${p.name}${p.props}>${body}</${p.name}>`;
    entry += `import App from "./src/App";\nexport default function JacobFeature() { return (${body}); }\n`;
  } else {
    entry += 'export { default } from "./src/App";\n';
  }
  await fs.writeFile(path.join(library, "entry.tsx"), entry);
  // Preserve sibling resources referenced relatively by the unchanged source.
  for (const entry of await fs.readdir(artifact)) {
    if (entry !== "public") continue;
    if (["src", "node_modules", "dist", "build", "package.json", "tsconfig.json", ".replit-artifact"].includes(entry)) continue;
    await fs.symlink(path.relative(library, path.join(artifact, entry)), path.join(library, entry));
  }
  await fs.rename(source, target);
  await fs.symlink(path.relative(artifact, target), source);
  const after = await sourceTree(target);
  if (before.checksum !== after.checksum || before.files !== after.files) throw new Error(`Source transfer mismatch: ${id}`);
  return result;
}
async function main() {
  const apply = process.argv.includes("--apply");
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const modules = [];
  for (const id of MODULE_IDS) modules.push(await consolidateModule(root, id, apply));
  const report = {
    schema: "jacob.source-consolidation.v1", mode: apply ? "applied" : "plan",
    evidence: "unsigned source-transfer checksums only",
    nativeSigning: "NOT_PERFORMED", deployment: "NOT_PERFORMED",
    modules,
  };
  if (apply) {
    await fs.mkdir(path.join(root, "docs/qualification"), { recursive: true });
    await fs.writeFile(path.join(root, "docs/qualification/jacob-module-source-map.json"), JSON.stringify(report, null, 2) + "\n");
  }
  console.log(JSON.stringify(report, null, 2));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
