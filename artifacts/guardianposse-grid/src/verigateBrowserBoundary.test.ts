// @vitest-environment node
import { isBuiltin } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { expect, it } from "vitest";

it("bundles the complete VeriGate browser entry without Node-only dependencies", async () => {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    plugins: [{
      name: "reject-node-builtins-in-browser",
      enforce: "pre",
      resolveId(source) {
        if (isBuiltin(source)) {
          throw new Error(`Node-only dependency in VeriGate browser entry: ${source}`);
        }
      },
    }],
    build: {
      write: false,
      minify: false,
      lib: {
        entry: fileURLToPath(new URL("../../../lib/verigate-edge/src/index.ts", import.meta.url)),
        formats: ["es"],
      },
    },
  });
  const outputs = Array.isArray(result) ? result : [result];
  expect(outputs.flatMap(output => "output" in output ? output.output : []).length).toBeGreaterThan(0);
}, 30_000);
