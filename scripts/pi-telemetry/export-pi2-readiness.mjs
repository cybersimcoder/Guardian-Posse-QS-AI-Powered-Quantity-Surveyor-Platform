#!/usr/bin/env node
// Export only the cooked, credential-free AGENT heredoc; never evaluate the installer.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const ts = require("typescript");

export function extractReadinessAgent(source) {
  const start = source.indexOf('} else if (target === "pentest-pi")');
  const end = source.indexOf('} else if (target === ', start + 1);
  if (start < 0 || end < 0) throw new Error("Pentest installer boundary missing");
  const ast = ts.createSourceFile("kojie-hub.ts", source, ts.ScriptTarget.Latest, true);
  const templates = [];
  function visit(node) {
    if (ts.isTemplateExpression(node) && node.pos >= start && node.end < end &&
        node.head.text.includes("Pen Testing Pi Node Installer")) templates.push(node);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  if (templates.length !== 1) throw new Error("Expected one installer template");
  const node = templates[0];
  const cooked = node.head.text + node.templateSpans.map(span =>
    "__BUILD_INPUT_NOT_EXPORTED__" + span.literal.text).join("");
  const match = cooked.match(/<<'AGENT'\n([\s\S]*?)\nAGENT\n/);
  if (!match || match[1].includes("__BUILD_INPUT_NOT_EXPORTED__"))
    throw new Error("Agent missing or contains installer interpolation");
  const agent = match[1] + "\n";
  if (!agent.includes("active_execution_blocked_readiness_only") ||
      !agent.includes("--readiness-self-test"))
    throw new Error("Readiness containment profile missing");
  return agent;
}

export function exportCandidate(out) {
  const source = fs.readFileSync("artifacts/api-server/src/routes/kojie-hub.ts", "utf8");
  const agent = extractReadinessAgent(source);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "agent.js"), agent);
  fs.copyFileSync("scripts/pi-telemetry/apply-pi2-readiness.py", path.join(out, "apply-pi2-readiness.py"));
  const hashFile = name => crypto.createHash("sha256")
    .update(fs.readFileSync(path.join(out, name))).digest("hex");
  const notes = fs.readFileSync("docs/security/pi2-readiness-repair.md", "utf8")
    .replaceAll("EXACT_AGENT_HASH", hashFile("agent.js"))
    .replaceAll("EXACT_HELPER_HASH", hashFile("apply-pi2-readiness.py"));
  fs.writeFileSync(path.join(out, "README.md"), notes);
  const hashes = Object.fromEntries(["agent.js", "apply-pi2-readiness.py", "README.md"].map(name =>
    [name, crypto.createHash("sha256").update(fs.readFileSync(path.join(out, name))).digest("hex")]));
  const manifest = {
    schema: "gp.pi2-readiness-candidate.v1", profile: "readiness-only",
    status: "EXPORTED_SOURCE_CANDIDATE_NOT_HARDWARE_ACCEPTED",
    signature: "NOT_PROVIDED", hashes,
    limitations: ["Hashes are not release signatures.", "No active pentest admission.",
      "No automatic installation, service restart or network qualification."],
  };
  fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  return manifest;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  console.log(JSON.stringify(exportCandidate(process.argv[2] ??
    "generated-artifacts/pi2-readiness-candidate"), null, 2));
}
