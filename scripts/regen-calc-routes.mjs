#!/usr/bin/env node
  // Re-extracts route table from artifacts/kojie-tools/src/App.tsx and rewrites:
  //   - artifacts/kojie-tools/src/pages-barrel/index.ts
  //   - artifacts/guardian-qs/src/routes/calcRoutes.tsx
  // Run from monorepo root: node scripts/regen-calc-routes.mjs
  import fs from 'node:fs';
  const src = fs.readFileSync('artifacts/kojie-tools/src/App.tsx', 'utf8');
  const comp = new Map();
  for (const m of src.matchAll(/import\s+(\w+)\s+from\s+["']@\/pages\/([^"']+)["']/g)) comp.set(m[1], m[2]);
  const routes = [...src.matchAll(/<Route\s+path="([^"]+)"\s+component=\{(\w+)\}\s*\/>/g)]
    .map(m => ({ path: m[1], component: m[2] }))
    .filter(r => comp.has(r.component));
  const entries = [...comp.entries()].sort();
  // Root-mounted Hub operator pages have a separate entry point. Retain them
  // when refreshing calculator exports; do not invent /calc operational links.
  const piPages = ["PentestPi", "PentestHub", "PiEnclave", "PiCalculatorBridge", "PcapAnalyzer"];
  if (process.argv.includes("--check-pi-pages")) {
    for (const name of piPages) {
      if (!comp.has(name) || !src.includes(`path="/${{
        PentestPi: "pentest-pi", PentestHub: "pentest-hub", PiEnclave: "pi-enclave",
        PiCalculatorBridge: "pi-calculator-bridge", PcapAnalyzer: "pcap-analyzer",
      }[name]}" component={${name}}`)) throw new Error(`Missing legacy operational route: ${name}`);
      if (!fs.readFileSync("artifacts/kojie-tools/src/pi-pages.ts", "utf8")
        .includes(`export { default as ${name} } from "./pages/${comp.get(name)}";`)) {
        throw new Error(`Operational export drift: ${name}`);
      }
    }
    console.log("Hub Pi operational exports match their legacy implementations");
    process.exit(0);
  }
  fs.writeFileSync("artifacts/kojie-tools/src/pi-pages.ts",
    '// Stable operational entry point; also maintained by regen-calc-routes.mjs.\n' +
    piPages.map(name => `export { default as ${name} } from "./pages/${comp.get(name)}";`).join("\n") + "\n");
  fs.writeFileSync("artifacts/kojie-tools/src/pi-pages.d.ts",
    'import type { ComponentType } from "react";\n' +
    piPages.map(name => `export const ${name}: ComponentType<any>;`).join("\n") + "\n");
  fs.writeFileSync('artifacts/kojie-tools/src/pages-barrel/index.ts',
    '// AUTO-GENERATED. Run scripts/regen-calc-routes.mjs to refresh.\n\n' +
    entries.map(([c, f]) => `export { default as ${c} } from "../pages/${f}";`).join('\n') + '\n');
  // Also emit a .d.ts stub so consumers (guardian-qs) typecheck against
  // ComponentType<any> instead of diving into kojie page source files (which
  // use kojie-internal @/* paths that don't resolve under the consumer's
  // tsconfig). Runtime resolution still uses the .ts file via package.json
  // exports "default". kojie-tools' own typecheck still validates the real
  // page source within its own tsconfig.
  fs.writeFileSync('artifacts/kojie-tools/src/pages-barrel/index.d.ts',
    '// AUTO-GENERATED. Run scripts/regen-calc-routes.mjs to refresh.\n' +
    'import type { ComponentType } from "react";\n\n' +
    entries.map(([c]) => `export const ${c}: ComponentType<any>;`).join('\n') + '\n');
  const used = [...new Set(routes.map(r => r.component))].sort();
  // Wrap all mirrored routes in a nested wouter <Router base="/calc"> so that
  // navigation calls from inside kojie-tools page components (which use
  // root-relative paths like navigate("/dcgl-calculator")) compose to
  // "/calc/dcgl-calculator" automatically. Route paths inside this Router are
  // therefore relative (no /calc prefix).
  fs.writeFileSync('artifacts/guardian-qs/src/routes/calcRoutes.tsx',
    '// AUTO-GENERATED. Run scripts/regen-calc-routes.mjs to refresh.\n\n' +
    'import { Route, Router as WouterRouter } from "wouter";\n' +
    'import {\n' + used.map(c => `  ${c},`).join('\n') + '\n} from "@workspace/kojie-tools/pages";\n\n' +
    `export const CALC_ROUTE_COUNT = ${routes.length};\n\n` +
    'export function CalcRoutes() {\n  return (\n    <WouterRouter base="/calc">\n' +
    routes.map(r => `      <Route path="${r.path}" component={${r.component}} />`).join('\n') +
    '\n    </WouterRouter>\n  );\n}\n');
  console.log(`Regenerated: ${entries.length} exports, ${routes.length} routes`);
  