"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const FILES = [
  "artifacts/api-server/src/services/scoutPriorities.ts",
  "artifacts/api-server/src/services/sovereignDogfoodingGate.ts",
  "artifacts/api-server/src/services/governedTrainingBridge.ts",
  "artifacts/api-server/src/services/legalVerifyGovernedEvents.ts",
  "artifacts/api-server/src/services/aiEscapeRunStore.ts",
  "artifacts/api-server/src/routes/log-agg.ts",
  "artifacts/api-server/src/routes/governed-training.ts"
];
const sha = text => crypto.createHash("sha256").update(text).digest("hex");
const normalize = text => text.trim();
function extract(text, file) {
  const pattern = /CREATE OR REPLACE FUNCTION ([a-z_]+)\(([^)]*)\)\s*([\s\S]*?)AS\s+(\$[a-z_]*\$)([\s\S]*?)\4(\s+LANGUAGE\s+plpgsql)?/gi;
  const out = [];
  for (const m of text.matchAll(pattern)) {
    const header = /^\s*RETURNS\s+(VOID|TRIGGER)\s*(LANGUAGE\s+plpgsql)?\s*$/i.exec(m[3]);
    if (!header || !(header[2] || m[6]) || /\\|\$\{/.test(m[0]))
      throw Error("Reference SQL needs explicit review");
    const args = m[2].trim() ? m[2].split(",").map(s => {
      const a = /^\s*([a-z_]+)\s+TEXT\s*$/i.exec(s);
      if (!a) throw Error("Reference arguments need explicit review");
      return a[1];
    }) : [];
    out.push({ label: m[1], schema: "public", language: "plpgsql", kind: "f",
      argumentNames: args, argumentTypes: args.map(() => 25),
      returnType: header[1].toLowerCase() === "trigger" ? 2279 : 2278,
      bodyDigest: sha(normalize(m[5])), source: file, sourceDigest: sha(text) });
  }
  if (!out.length) throw Error("Reference functions missing");
  return out;
}
function buildReferences() {
  const root = path.resolve(__dirname, "../..");
  const refs = FILES.flatMap(file => extract(fs.readFileSync(path.join(root, file), "utf8"), file));
  if (new Set(refs.map(r => r.label)).size !== refs.length) throw Error("Ambiguous reference names");
  return refs.sort((a, b) => a.label.localeCompare(b.label));
}
module.exports = { buildReferences, extract, normalize };