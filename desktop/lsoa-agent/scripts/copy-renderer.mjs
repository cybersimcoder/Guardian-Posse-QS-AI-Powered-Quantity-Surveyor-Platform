import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, "../src-renderer");
const target = resolve(here, "../dist/renderer");
const regulationsSource = resolve(here, "../regulations");
const regulationsTarget = resolve(here, "../dist/regulations");
const trainingTarget = resolve(here, "../dist/training");
const repoRoot = resolve(here, "../../..");

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(source, target, { recursive: true });
await rm(regulationsTarget, { recursive: true, force: true });
await mkdir(regulationsTarget, { recursive: true });
await cp(regulationsSource, regulationsTarget, { recursive: true });
await rm(trainingTarget, { recursive: true, force: true });
await mkdir(trainingTarget, { recursive: true });
for (const file of [
  "scripts/offline/prepare-discipline-model.sh",
  "scripts/offline/mlx-lora-finetune.sh",
  "scripts/offline/seed-regulations.ts",
  "artifacts/api-server/src/data/sovereign-package-manifest.json",
]) {
  const sourceFile = resolve(repoRoot, file);
  const destination = resolve(trainingTarget, file);
  await mkdir(dirname(destination), { recursive: true });
  await cp(sourceFile, destination);
}