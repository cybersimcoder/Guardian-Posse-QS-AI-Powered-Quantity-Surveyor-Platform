#!/usr/bin/env node
import { readdirSync, readFileSync } from "node:fs";
import { resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const hub = readFileSync(resolve(root, "artifacts/guardian-qs/src/App.tsx"), "utf8");
const legacy = readFileSync(resolve(root, "artifacts/kojie-tools/src/App.tsx"), "utf8");
const destinations = {
  "/sovereign-pi-demo": "SovereignPiDemo",
  "/pentest-pi": "HubPentestPi",
  "/pentest-hub": "PentestHub",
  "/pi-enclave": "HubPiEnclave",
  "/pi-calculator-bridge": "HubPiCalculatorBridge",
  "/pcap-analyzer": "PcapAnalyzer",
};
const errors = [];
for (const [path, component] of Object.entries(destinations)) {
  if (!hub.includes(`<Route path="${path}" component={${component}}`)) errors.push(`Missing Hub route ${path}`);
  if (path !== "/sovereign-pi-demo" && !legacy.includes(`path="${path}"`)) errors.push(`Missing legacy compatibility ${path}`);
}
const stale = /(?:\/kojie-tools\/(?:pentest-pi|pentest-hub|pi-enclave|pi-calculator-bridge)|\/(?:guardian-qs|kojie-tools)\/sovereign-pi-demo)(?=["'`?/#\s<}]|$)/g;
function scan(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (/^(node_modules|dist|public|__tests__|test|tests|\.git)$/.test(entry.name)) continue;
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) scan(path);
    else if (/\.(tsx?|mjs|jsx?|sh|py)$/.test(entry.name) &&
      !/(?:\.test\.|\.smoke\.|^test-|^check-hub-pi-navigation|^hubPiLegacy\.ts$)/.test(entry.name)) {
      const text = readFileSync(path, "utf8");
      for (const match of text.matchAll(stale)) {
        errors.push(`${relative(root, path)}:${text.slice(0, match.index).split("\n").length}: ${match[0]}`);
      }
    }
  }
}
for (const dir of ["artifacts", "lib", "scripts"]) scan(resolve(root, dir));
const catalogue = JSON.parse(readFileSync(resolve(root, "artifacts/guardian-qs/src/data/governance-chain-catalogue.json"), "utf8"));
for (const entry of catalogue.entries) {
  stale.lastIndex = 0;
  if (stale.test(entry.path)) errors.push(`Stale catalogue destination: ${entry.path}`);
}
if (errors.length) {
  console.error(errors.join("\n")); process.exitCode = 1;
} else console.info("Hub Pi routes, legacy compatibility and active pointers verified; historical aliases excluded.");
