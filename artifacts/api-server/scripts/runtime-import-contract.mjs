import { isBuiltin } from "node:module";

/** Static externals must survive a production-only deploy, not just a dev install. */
export function assertRuntimeImportContract(metafile, manifest) {
  const dependencies = new Set(Object.keys(manifest.dependencies ?? {}));
  const missing = new Set();
  for (const output of Object.values(metafile.outputs)) {
    for (const entry of output.imports ?? []) {
      if (!entry.external || isBuiltin(entry.path)) continue;
      // Optional requires are guarded by their libraries; all ESM imports are mandatory.
      if (!["import-statement", "dynamic-import"].includes(entry.kind)) continue;
      const parts = entry.path.split("/");
      const name = entry.path.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
      if (!dependencies.has(name)) missing.add(entry.path);
    }
  }
  if (missing.size) throw new Error(
    `Production imports are not declared runtime dependencies: ${[...missing].sort().join(", ")}`,
  );
}
