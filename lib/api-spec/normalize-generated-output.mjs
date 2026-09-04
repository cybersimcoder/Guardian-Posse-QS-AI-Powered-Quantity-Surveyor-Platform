import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(packageDir, "..", "..");
const generatedFiles = [
  "lib/api-client-react/src/generated/api.schemas.ts",
  "lib/api-client-react/src/generated/api.ts",
  "lib/api-zod/src/generated/api.ts",
];

await Promise.all(generatedFiles.map(async (relativePath) => {
  const filePath = path.resolve(workspaceRoot, relativePath);
  const source = await readFile(filePath, "utf8");
  await writeFile(filePath, `${source.trimEnd()}\n`);
}));