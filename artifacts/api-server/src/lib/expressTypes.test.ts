import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "../../../..");
const api = createRequire(path.join(root, "artifacts/api-server/package.json"));
const desktop = createRequire(path.join(root, "desktop/field-toolkit/package.json"));
const expected = api("@types/express/package.json").version;
const legacyManifest = desktop.resolve("@types/express/package.json");
const legacyDirectory = path.dirname(legacyManifest);
const hoistedDirectory = path.join(root, "node_modules/.pnpm/node_modules/@types/express");
const options = { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler };

function legacyHoist(file: string) {
  const relative = path.relative(hoistedDirectory, file);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))
    ? path.join(legacyDirectory, relative) : file;
}

const host: ts.ModuleResolutionHost = {
  fileExists: file => ts.sys.fileExists(legacyHoist(file)),
  readFile: file => ts.sys.readFile(legacyHoist(file)),
  directoryExists: directory => ts.sys.directoryExists(legacyHoist(directory)),
  realpath: file => fs.realpathSync(legacyHoist(file)),
};

describe("API Express type resolution under a legacy hoist", () => {
  it("exercises the Express 4 ambient fallback without changing installed files", () => {
    const importer = path.join(root, "node_modules/.pnpm/synthetic-middleware/node_modules/middleware/index.d.ts");
    const resolved = ts.resolveModuleName("express", importer, options, host).resolvedModule;
    expect(desktop("@types/express/package.json").version).toMatch(/^4\./);
    expect(resolved?.packageId?.version).toBe(desktop("@types/express/package.json").version);
  });

  it.each(["@clerk/express", "express-rate-limit"])("%s binds to the API's Express 5 types", consumer => {
    const resolved = ts.resolveModuleName("express", api.resolve(consumer), options, host).resolvedModule;
    expect(expected).toMatch(/^5\./);
    expect(resolved?.packageId?.version).toBe(expected);
    expect(fs.realpathSync(resolved!.resolvedFileName)).toBe(
      fs.realpathSync(api.resolve("@types/express/index.d.ts")),
    );
  });

  it("keeps the desktop application's Express 4 types independent", () => {
    const importer = path.join(root, "desktop/field-toolkit/src/synthetic-types.ts");
    const resolved = ts.resolveModuleName("express", importer, options, host).resolvedModule;
    expect(resolved?.packageId?.version).toBe(desktop("@types/express/package.json").version);
  });
});
