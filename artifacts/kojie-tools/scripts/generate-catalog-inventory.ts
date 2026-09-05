import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { buildCatalogInventory } from "../src/lib/catalogInventory";

const outputPath = resolve(import.meta.dirname, "../public/kojie-tools-calculator-inventory.json");
const manifest = `${JSON.stringify(buildCatalogInventory(), null, 2)}\n`;

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, manifest, "utf8");
console.log(`Wrote ${outputPath}`);