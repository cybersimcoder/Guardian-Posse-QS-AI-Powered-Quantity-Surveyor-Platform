import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const stage = path.resolve(process.argv[2] || "");
assert(stage.includes("document-product"), "Explicit document candidate directory required");
for (const kind of ["start", "prepare", "maintenance"]) {
  const meta = JSON.parse(fs.readFileSync(path.join(stage, "share", `${kind}-inputs.json`), "utf8"));
  const inputs = Object.keys(meta.inputs);
  const appInputs = inputs.filter(p => /(?:^|\/)src\//.test(p) && !p.includes("node_modules"));
  for (const input of appInputs) assert(
    input.startsWith("src/white-label-pilot/") ||
    ["src/lib/cloudSession.ts", "src/lib/offlineIdentityMode.ts"].includes(input) ||
    input.includes("lib/api-zod/src/documents/"),
    `Unrelated source entered minimal package: ${input}`,
  );
  for (const input of inputs) assert(!/(?:fixtures|\.test\.|routes\/index|src\/index\.ts|@workspace\/db)/.test(input),
    `Forbidden entry or fixture in package: ${input}`);
  if (kind === "start") assert(!inputs.some(p => /(?:prepare|maintenance|backup)\.ts$/.test(p)),
    "Web server must not include operator maintenance authority");
}
const files = fs.readdirSync(path.join(stage, "public"));
assert(files.includes("documents.html") && files.includes("white-label-documents.build"));
assert(!files.includes("workspace.html") && !files.includes("index.html"));
assert(!files.includes("downloads") && !files.includes("api"));
const front = fs.readdirSync(path.join(stage, "public", "assets")).filter(p => p.endsWith(".js"));
assert(front.length > 0);
for (const file of front) {
  const source = fs.readFileSync(path.join(stage, "public", "assets", file), "utf8");
  assert(!/white-label-pilot\/evidence|pi-fleet|\/api\/crm|\/api\/stripe|nucleus-verigate/.test(source),
    `Unrelated frontend entered package: ${file}`);
}
process.stdout.write("Document-only backend and frontend inventories passed.\n");
