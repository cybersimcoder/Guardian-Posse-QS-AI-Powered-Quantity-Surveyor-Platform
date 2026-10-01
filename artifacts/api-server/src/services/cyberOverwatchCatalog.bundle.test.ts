import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { expect, it } from "vitest";
import cyberOverwatch from "@workspace/cyber-overwatch";

it("bundles the shared implementation and resolves catalog outside the workspace", async () => {
  const dir = await mkdtemp(join(tmpdir(), "overwatch-api-bundle-"));
  try {
    const output = join(dir, "catalog.mjs");
    const result = await build({
      entryPoints: [fileURLToPath(new URL("./cyberOverwatchCatalog.ts", import.meta.url))],
      outfile: output,
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node20",
      metafile: true,
      // Same native-builtin require bridge as the production ESM API build.
      banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
    });
    expect(Object.keys(result.metafile!.inputs).some(path => path.endsWith("lib/cyber-overwatch/index.cjs"))).toBe(true);
    expect(Object.values(result.metafile!.outputs).flatMap(output => output.imports)
      .some(entry => entry.external && entry.path.includes("@workspace/cyber-overwatch"))).toBe(false);
    // A fresh Node process in /tmp cannot use the workspace's module resolver.
    // It only reads static metadata; no host observation is executed.
    const script = `const api = await import(${JSON.stringify(pathToFileURL(output).href)});
      const catalog = api.getCatalog();
      if (catalog.checksum !== ${JSON.stringify(cyberOverwatch.CATALOG.checksum)}) throw Error("Catalog drift");
      if (api.getResponseReadiness().status !== "NOT_READY") throw Error("Unsafe readiness");
      process.stdout.write("isolated-catalog-ok");`;
    expect(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      cwd: dir, encoding: "utf8", timeout: 10_000,
    })).toBe("isolated-catalog-ok");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});