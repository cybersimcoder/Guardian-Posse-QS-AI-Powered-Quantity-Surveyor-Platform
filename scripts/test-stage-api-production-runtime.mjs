import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, realpathSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const script = readFileSync(new URL("./stage-api-production-runtime.sh", import.meta.url), "utf8");
for (const mode of ["local", "self", "source-self", "escape", "broken", "absolute", "missing-jsdom"]) {
  test(`production staging handles ${mode} dependency links before replacing the runtime`, () => {
    const root = mkdtempSync(path.join(tmpdir(), "stage-api-test-"));
    try {
      mkdirSync(path.join(root, "scripts"));
      mkdirSync(path.join(root, "artifacts/api-server"), { recursive: true });
      // This fixture isolates dependency-tree replacement. Real OCR has its own suite.
      mkdirSync(path.join(root, "artifacts/api-server/node_modules/vitest"), { recursive: true });
      writeFileSync(path.join(root, "artifacts/api-server/node_modules/vitest/vitest.mjs"), "");
      writeFileSync(path.join(root, "scripts/stage-api-production-runtime.sh"), script);
      mkdirSync(path.join(root, "bin"));
      // Tool provisioning is not under test here; real extraction tests stay enabled in staging.
      for (const name of ["pdftotext", "pdfinfo", "pdftoppm", "tesseract"]) {
        writeFileSync(path.join(root, "bin", name), "#!/bin/sh\nprintf 'eng\\n'\n", { mode: 0o700 });
      }
      writeFileSync(path.join(root, "outside.js"), "build-only");
      writeFileSync(path.join(root, "bin/pnpm"), `#!/usr/bin/env node
const fs=require("node:fs"),path=require("node:path");
const stage=process.argv.at(-1),modules=path.join(stage,"node_modules");
for(const name of ["express","pg","jsdom","exceljs","@e965/xlsx","@google/genai","sharp"]) {
 if(name==="jsdom" && ${JSON.stringify(mode)}==="missing-jsdom")continue;
 fs.mkdirSync(path.join(modules,name),{recursive:true});
}
fs.writeFileSync(path.join(modules,"local.js"),"runtime");
const target=${JSON.stringify(mode)}==="self" ? ".." : ${JSON.stringify(mode)}==="escape" ? path.relative(modules,${JSON.stringify(path.join(root, "outside.js"))}) : ${JSON.stringify(mode)}==="broken" ? "missing" : ${JSON.stringify(mode)}==="absolute" ? path.join(modules,"local.js") : "local.js";
fs.symlinkSync(target,path.join(modules,"reference"));
if(${JSON.stringify(mode)}==="source-self"){
 const dir=path.join(modules,".pnpm/node_modules/@workspace");fs.mkdirSync(dir,{recursive:true});
 fs.symlinkSync(path.relative(dir,${JSON.stringify(path.join(root, "artifacts/api-server"))}),path.join(dir,"api-server"));
}
`, { mode: 0o700 });
      const destination = path.join(root, "destination");
      mkdirSync(path.join(destination, "node_modules"), { recursive: true });
      writeFileSync(path.join(destination, "node_modules/previous"), "retain on failure");
      const result = spawnSync("bash", ["scripts/stage-api-production-runtime.sh"], {
        cwd: root, encoding: "utf8",
        env: { ...process.env, PATH: `${path.join(root, "bin")}:${process.env.PATH}`, API_RUNTIME_PACKAGE_DIR: destination },
      });
      const succeeds = mode === "local" || mode === "self" || mode === "source-self";
      assert.equal(result.status === 0, succeeds, result.stderr);
      assert.equal(existsSync(path.join(destination, "node_modules/previous")), !succeeds);
      if (mode === "source-self") {
        assert.equal(realpathSync(path.join(destination, "node_modules/.pnpm/node_modules/@workspace/api-server")), destination);
      }
      if (!succeeds) assert.match(result.stderr, /escapes|broken symlink|absolute symlink|missing staged runtime dependency: jsdom/);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
}
