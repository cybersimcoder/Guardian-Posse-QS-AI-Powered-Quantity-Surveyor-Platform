import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("setup-local-dependencies.sh is bundled in electron-builder, syntax-valid, and supports --dry-run", () => {
  const scriptPath = path.join(root, "scripts/setup-local-dependencies.sh");
  const builderYml = fs.readFileSync(path.join(root, "electron-builder.yml"), "utf8");
  const mainTs = fs.readFileSync(path.join(root, "src-main/main.ts"), "utf8");
  const preloadTs = fs.readFileSync(path.join(root, "src-main/preload.ts"), "utf8");
  const indexHtml = fs.readFileSync(path.join(root, "src-renderer/index.html"), "utf8");
  const appJs = fs.readFileSync(path.join(root, "src-renderer/app.js"), "utf8");

  assert.ok(fs.existsSync(scriptPath));
  assert.match(builderYml, /from:\s*"scripts\/setup-local-dependencies\.sh"/);
  assert.match(mainTs, /ipc\.handle\("agent:deps:setup"/);
  assert.match(preloadTs, /setupLocalDependencies:\s*\(\)\s*=>\s*ipcRenderer\.invoke\("agent:deps:setup"\)/);
  assert.match(indexHtml, /id="local-model-setup"[^>]*hidden/);
  assert.match(appJs, /lsoaAgent\.setupLocalDependencies\(\)/);

  execFileSync("bash", ["-n", scriptPath], { stdio: "pipe" });
  const dryOut = execFileSync("bash", [scriptPath, "--dry-run"], { encoding: "utf8" });
  assert.match(dryOut, /Default model\s*:\s*qwen2\.5:7b/);
  assert.match(dryOut, /\(dry-run\)/);
});
