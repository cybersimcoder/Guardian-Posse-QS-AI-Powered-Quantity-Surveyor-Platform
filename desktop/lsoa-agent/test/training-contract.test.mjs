import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src-main/training.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("../src-main/main.ts", import.meta.url), "utf8");
const preload = readFileSync(new URL("../src-main/preload.ts", import.meta.url), "utf8");
const renderer = readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
const script = readFileSync(new URL("../../../scripts/offline/prepare-discipline-model.sh", import.meta.url), "utf8");
const packaging = readFileSync(new URL("../electron-builder.yml", import.meta.url), "utf8");

test("Mac training is a narrow IPC workflow, not a terminal executor", () => {
  assert.match(source, /process\.platform !== "darwin" \|\| process\.arch !== "arm64"/);
  assert.match(source, /phase: "running"/);
  assert.match(source, /spawn\("\/bin\/bash", \[script, \.\.\.args\], \{ shell: false, detached: true/);
  assert.match(source, /await hashCorpus\(selected\.corpus\)/);
  assert.match(source, /await hashAsset\(selected\.model\)/);
  assert.match(source, /receipt\.preparationId !== plan\.preparation\.id \|\| receipt\.state !== "TRAINED"/);
  assert.match(source, /stopTrainingOnExit/);
  assert.match(main, /stopTrainingOnExit\(\)\.finally\(\(\) => app\.quit\(\)\)/);
  assert.match(preload, /training:start/);
  assert.doesNotMatch(preload, /shell\.openExternal|exec\(|spawn\(/);
  assert.match(renderer, /The signed receipt must be imported and reviewed in Guardian Hub/);
});

test("training package includes a fixed local worker and pipes the plan ticket", () => {
  assert.match(packaging, /training\/scripts\/offline\/prepare-discipline-model\.sh/);
  assert.match(packaging, /training\/scripts\/offline\/mlx-lora-finetune\.sh/);
  assert.match(packaging, /training\/artifacts\/api-server\/src\/data\/sovereign-package-manifest\.json/);
  assert.match(script, /umask 077/);
  assert.match(script, /--plan-ticket-stdin\)/);
  assert.match(source, /"--plan-ticket-stdin"/);
  assert.match(source, /child\.stdin\?\.end\(`\$\{r\.planTicket\}\\n`\)/);
  assert.doesNotMatch(source, /"--plan-ticket", r\.planTicket/);
});