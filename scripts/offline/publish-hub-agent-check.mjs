import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const source = fileURLToPath(new URL("./hub-agent-check.mjs", import.meta.url));
const target = fileURLToPath(new URL("../../artifacts/guardianposse-grid/public/field-toolkit/hub-agent-check.mjs", import.meta.url));
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.copyFileSync(source, target);
console.log("Published the read-only Hub agent checker from its maintained source.");
