#!/usr/bin/env node
/** Produces a portable Node monitor, not an installed service or signed native release. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

export async function buildMonitor(output, sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")) {
  output = path.resolve(output);
  if (fs.existsSync(output)) throw Error("Monitor output already exists; refusing overwrite");
  const require = createRequire(path.join(sourceRoot, "artifacts/api-server/package.json"));
  const esbuild = require("esbuild");
  fs.mkdirSync(output, { mode: 0o700 });
  await esbuild.build({
    entryPoints: {
      "hub-governance-monitor": path.join(sourceRoot, "scripts/offline/hub-governance-monitor.mjs"),
      "monitor-core": path.join(sourceRoot, "scripts/offline/hub-governance-monitor-core.mjs"),
      "snapshot-verifier": path.join(sourceRoot, "artifacts/guardian-qs/src/lib/hub-governance-assurance.ts"),
    },
    outdir: output, outExtension: { ".js": ".mjs" },
    platform: "node", target: "node22", format: "esm", bundle: true,
    sourcemap: false, legalComments: "none", logLevel: "silent",
  });
  const files = fs.readdirSync(output).sort().map(name => {
    const bytes = fs.readFileSync(path.join(output, name));
    fs.chmodSync(path.join(output, name), 0o600);
    return { path: name, bytes: bytes.length, sha256: crypto.createHash("sha256").update(bytes).digest("hex") };
  });
  const manifest = {
    schema: "gp.hub.governance-monitor-build.v1", status: "UNSIGNED_REVIEW_BUILD",
    requiredRuntime: "Node.js 22 or later on macOS; no runtime packages required",
    automatedScope: "authenticated GETs, schema/scope verification, SHA-256, chain checks, monitor-only receipts",
    systemChanges: "human-approval-required", serviceInstallation: "NOT_RUN",
    credentialProvisioning: "NOT_RUN; reads existing explicitly selected Keychain items only",
    nativeAcceptance: "NOT_VERIFIED", signature: "NOT_PROVIDED", productionReady: false, files,
  };
  fs.writeFileSync(path.join(output, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  return { output, files: files.length, nativeAcceptance: "NOT_VERIFIED", productionReady: false };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw Error("Usage: <new-private-output-directory>");
  console.log(JSON.stringify(await buildMonitor(process.argv[2]), null, 2));
}