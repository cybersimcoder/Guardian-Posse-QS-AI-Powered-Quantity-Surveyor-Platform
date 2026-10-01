import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const sourceEntry = require.resolve("@workspace/cyber-overwatch");
if (basename(sourceEntry) !== "index.cjs") {
  throw new Error(`Expected the canonical cyber-overwatch index.cjs entry, received ${basename(sourceEntry)}.`);
}

const dist = resolve(here, "../dist");
const stagedEntry = resolve(dist, "cyber-overwatch.cjs");
const metadataPath = resolve(dist, "cyber-overwatch.sha256.json");
await mkdir(dist, { recursive: true });
await copyFile(sourceEntry, stagedEntry);
const bytes = await readFile(stagedEntry);
const metadata = {
  schemaVersion: "lsoa-cyber-overwatch-staged/v1",
  package: "@workspace/cyber-overwatch",
  sourceEntry: "index.cjs",
  stagedEntry: "cyber-overwatch.cjs",
  checksumAlgorithm: "sha256",
  sha256: createHash("sha256").update(bytes).digest("hex"),
};
await writeFile(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`, "utf8");