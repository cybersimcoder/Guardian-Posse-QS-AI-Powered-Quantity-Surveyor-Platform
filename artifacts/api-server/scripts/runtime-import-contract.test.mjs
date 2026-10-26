import { test } from "node:test";
import assert from "node:assert/strict";
import { assertRuntimeImportContract } from "./runtime-import-contract.mjs";
const meta = (...imports) => ({ outputs: { "chunk.mjs": { imports } } });
const external = (path, kind = "import-statement") => ({ path, kind, external: true });
test("rejects an ESM dependency declared only as a development dependency", () => {
  assert.throws(() => assertRuntimeImportContract(meta(external("jsdom")), {
    devDependencies: { jsdom: "*" },
  }), /jsdom/);
});
test("accepts runtime packages, scoped subpaths, builtins and bundled imports", () => {
  assert.doesNotThrow(() => assertRuntimeImportContract(meta(
    external("jsdom"), external("@clerk/express/internal"), external("node:fs"),
    external("path"), { path: "./chunk.mjs", external: false },
  ), { dependencies: { jsdom: "*", "@clerk/express": "*" } }));
});
test("rejects missing dynamic imports but not guarded optional CommonJS requires", () => {
  assert.throws(() => assertRuntimeImportContract(meta(external("jsdom", "dynamic-import")), {}), /jsdom/);
  assert.doesNotThrow(() => assertRuntimeImportContract(meta(external("pg-native", "require-call")), {}));
});
