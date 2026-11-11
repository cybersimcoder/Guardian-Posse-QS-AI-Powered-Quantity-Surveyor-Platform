import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const destination = path.join(root, "dist/governance");
fs.mkdirSync(destination, { recursive: true });
fs.copyFileSync(path.join(root, "governance/inside-outside-contract.json"),
  path.join(destination, "inside-outside-contract.json"));
fs.copyFileSync(path.resolve(root, "../../docs/offline-edition/LSOA_INSIDE_OUTSIDE_GOVERNANCE_HANDOFF.md"),
  path.join(destination, "LSOA_INSIDE_OUTSIDE_GOVERNANCE_HANDOFF.md"));
