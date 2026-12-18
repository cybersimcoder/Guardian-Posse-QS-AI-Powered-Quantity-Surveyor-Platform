import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("OS sealed key mismatch recovery is human-confirmed, non-destructive, and delegated to avoid deadlock", () => {
  const skillNative = fs.readFileSync(path.join(root, "src-main/skill-native.ts"), "utf8");
  const mainTs = fs.readFileSync(path.join(root, "src-main/main.ts"), "utf8");
  const preloadTs = fs.readFileSync(path.join(root, "src-main/preload.ts"), "utf8");
  const indexHtml = fs.readFileSync(path.join(root, "src-renderer/index.html"), "utf8");
  const appJs = fs.readFileSync(path.join(root, "src-renderer/app.js"), "utf8");

  assert.match(skillNative, /DELEGATED[\s\S]*"agent:skill-key:reseal"/);
  assert.match(skillNative, /OS_SEALED_KEY_MISMATCH/);
  assert.match(skillNative, /Back up & re-seal key/);
  assert.match(skillNative, /skill-key\.os-sealed\.bak-\$\{Date\.now\(\)\}/);
  assert.match(skillNative, /fs\.rename\(file,\s*path\.join\(directory,\s*backupName\)\)/);
  assert.match(skillNative, /ledger\.jsonl.*head\.json/);

  assert.match(mainTs, /ipc\.handle\("agent:skill-key:reseal"/);
  assert.match(mainTs, /readModelConfigForStatus/);
  assert.match(preloadTs, /resealSkillKey:\s*\(\)\s*=>\s*ipcRenderer\.invoke\("agent:skill-key:reseal"\)/);
  assert.match(indexHtml, /id="hub-reseal-key"[^>]*hidden/);
  assert.match(indexHtml, /id="local-model-reseal-key"[^>]*hidden/);
  assert.match(appJs, /OS_SEALED_KEY_MISMATCH\|safeStorage\\\.decryptString/);
  assert.match(appJs, /Governed action ledger integrity failed/);
  assert.match(appJs, /lsoaAgent\.resealSkillKey\(\)/);
  assert.match(appJs, /selectLocalModel[\s\S]{0,600}updateResealKeyButton\(errText\)/);
  assert.match(appJs, /async function connectHub\(\)[\s\S]{0,900}updateResealKeyButton\(errText\)/);
  assert.match(appJs, /status\.hubLastError \|\| lastSealedKeyMismatchError/);
});
