import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, "../src-renderer");
const target = resolve(here, "../dist/renderer");
const regulationsSource = resolve(here, "../regulations");
const regulationsTarget = resolve(here, "../dist/regulations");

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(source, target, { recursive: true });
await rm(regulationsTarget, { recursive: true, force: true });
await mkdir(regulationsTarget, { recursive: true });
await cp(regulationsSource, regulationsTarget, { recursive: true });