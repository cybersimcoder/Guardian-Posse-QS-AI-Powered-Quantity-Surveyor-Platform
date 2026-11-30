import fs from "node:fs/promises";
import path from "node:path";
import { MODULE_IDS } from "./consolidate-modules.mjs";

const root = path.resolve(import.meta.dirname, "../..");
let removed = 0;
for (const id of MODULE_IDS) {
  const library = path.join(root, "lib", `jacob-${id}`);
  const artifact = path.join(root, "artifacts", id);
  for (const entry of await fs.readdir(library, { withFileTypes: true })) {
    if (!entry.isSymbolicLink() || entry.name === "public") continue;
    const alias = path.join(library, entry.name);
    if (await fs.readlink(alias) !== path.relative(library, path.join(artifact, entry.name))) {
      throw new Error(`Refusing to remove an unrecognized resource alias in ${id}`);
    }
    // Only remove generated links. Their original files remain unchanged.
    await fs.unlink(alias);
    removed++;
  }
}
console.log(JSON.stringify({ removedUnneededGeneratedAliases: removed, originalResourcesDeleted: 0 }));
