import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  beginFrontendBuild, finishFrontendBuild, verifiedFrontendIdentity,
} from "../../../../scripts/lib/pi-web-build-provenance.mjs";

const temporary: string[] = [];
afterEach(() => { for (const root of temporary.splice(0)) fs.rmSync(root, { recursive: true, force: true }); });

function fixture(app = "guardian-qs", base = "/") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pi-web-provenance-"));
  temporary.push(root);
  const appPath = `artifacts/${app}`;
  const write = (file: string, value = "fixture") => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), value);
  };
  for (const file of [
    ...["src/page.tsx", "public/reference.txt", "scripts/build-production.mjs", "index.html",
      "package.json", "vite.config.ts", "tsconfig.json"].map(file => `${appPath}/${file}`),
    "lib/shared/src/index.ts", "lib/shared/dist/index.js", "lib/shared/package.json",
    "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "tsconfig.base.json",
    "scripts/lib/pi-web-build-provenance.mjs", "scripts/lib/file-digest.mjs",
    "scripts/jacob/module-ids.mjs",
  ]) write(file);
  if (app === "guardian-qs") {
    write("artifacts/kojie-tools/public/shared.txt", "shared public asset");
    write("artifacts/kojie-tools/src/Calculator.tsx", "borrowed calculator page");
    write("artifacts/kojie-tools/package.json", "{}");
    write("artifacts/kojie-tools/tsconfig.json", "{}");
    write(`${appPath}/brown-federal-demo/index.html`, "demo document");
    write(`${appPath}/brown-federal-workspace/index.html`, "workspace document");
    fs.symlinkSync("../../kojie-tools/public", path.join(root, appPath, "public/kojie-tools"));
  }
  const output = `${appPath}/dist/public`;
  const marker = path.join(root, output, "pi-web-build.json");
  const build = () => {
    const initial = beginFrontendBuild(root, app, base);
    write(`${output}/index.html`, "<script src='assets/main.js'></script>");
    write(`${output}/assets/main.js`, "console.info('compiled')");
    finishFrontendBuild(root, initial);
  };
  build();
  return { root, app, output, appPath, marker, write, build };
}

describe("exact-content Pi frontend build verification", () => {
  it.each([["guardian-qs", "/"], ["guardianposse-grid", "/guardianposse-grid/"]])(
    "accepts a completed build at the exact %s Pi base", (app, base) => {
      const f = fixture(app, base);
      expect(verifiedFrontendIdentity(f.root, app)).toMatch(/^[a-f0-9]{64}$/);
    });

  it("tolerates identical-byte checkout and arbitrary source/output timestamps", () => {
    const f = fixture();
    const identity = verifiedFrontendIdentity(f.root, f.app);
    const source = path.join(f.root, f.appPath, "src/page.tsx");
    fs.writeFileSync(source, fs.readFileSync(source));
    fs.utimesSync(source, new Date("2040-01-01"), new Date("2040-01-01"));
    fs.utimesSync(path.join(f.root, f.output, "index.html"), new Date(0), new Date(0));
    expect(verifiedFrontendIdentity(f.root, f.app)).toBe(identity);
  });

  it.each(["src/page.tsx", "public/reference.txt", "vite.config.ts", "scripts/build-production.mjs"])(
    "rejects changed %s even with its original timestamp", file => {
      const f = fixture();
      const absolute = path.join(f.root, f.appPath, file);
      const before = fs.statSync(absolute);
      fs.appendFileSync(absolute, "changed");
      fs.utimesSync(absolute, before.atime, before.mtime);
      expect(() => verifiedFrontendIdentity(f.root, f.app)).toThrow(/stale/);
    });

  it.each(["lib/shared/src/index.ts", "lib/shared/dist/index.js", "pnpm-lock.yaml"])(
    "binds shared dependency and lockfile bytes: %s", file => {
      const f = fixture();
      f.write(file, "changed");
      expect(() => verifiedFrontendIdentity(f.root, f.app)).toThrow(/stale/);
    });

  it("rejects added and removed source files", () => {
    const f = fixture();
    f.write(`${f.appPath}/src/new.ts`, "new source");
    expect(() => verifiedFrontendIdentity(f.root, f.app)).toThrow(/stale/);
    fs.unlinkSync(path.join(f.root, f.appPath, "src/new.ts"));
    fs.unlinkSync(path.join(f.root, f.appPath, "src/page.tsx"));
    expect(() => verifiedFrontendIdentity(f.root, f.app)).toThrow(/stale/);
  });

  it.each(["assets/main.js", "index.html"])("rejects altered or missing output %s", file => {
    const f = fixture();
    f.write(`${f.output}/${file}`, "tampered output");
    expect(() => verifiedFrontendIdentity(f.root, f.app)).toThrow(/stale/);
    fs.unlinkSync(path.join(f.root, f.output, file));
    expect(() => verifiedFrontendIdentity(f.root, f.app)).toThrow();
  });

  it("rejects missing/malformed markers and wrong base paths", () => {
    const f = fixture();
    const bytes = fs.readFileSync(f.marker, "utf8");
    fs.unlinkSync(f.marker);
    expect(() => verifiedFrontendIdentity(f.root, f.app)).toThrow();
    fs.writeFileSync(f.marker, "{");
    expect(() => verifiedFrontendIdentity(f.root, f.app)).toThrow();
    fs.writeFileSync(f.marker, JSON.stringify({ ...JSON.parse(bytes), basePath: "/wrong/" }));
    expect(() => verifiedFrontendIdentity(f.root, f.app)).toThrow(/stale/);
  });

  it("clears old approval before a build and refuses inputs that change during compilation", () => {
    const f = fixture();
    const initial = beginFrontendBuild(f.root, f.app, "/");
    expect(fs.existsSync(f.marker)).toBe(false);
    f.write(`${f.appPath}/src/page.tsx`, "mid-build drift");
    expect(() => finishFrontendBuild(f.root, initial)).toThrow(/changed during build/);
    expect(fs.existsSync(f.marker)).toBe(false);
  });

  it("changes the cache identity when a valid new output generation is built", () => {
    const f = fixture();
    const oldIdentity = verifiedFrontendIdentity(f.root, f.app);
    const initial = beginFrontendBuild(f.root, f.app, "/");
    f.write(`${f.output}/assets/main.js`, "new build");
    finishFrontendBuild(f.root, initial);
    expect(verifiedFrontendIdentity(f.root, f.app)).not.toBe(oldIdentity);
  });

  it("rejects symlinked build inputs and outputs", () => {
    const f = fixture();
    fs.symlinkSync(path.join(f.root, "package.json"), path.join(f.root, f.appPath, "src/link"));
    expect(() => verifiedFrontendIdentity(f.root, f.app)).toThrow(/Symlink/);
    fs.unlinkSync(path.join(f.root, f.appPath, "src/link"));
    fs.symlinkSync(path.join(f.root, "package.json"), path.join(f.root, f.output, "link"));
    expect(() => verifiedFrontendIdentity(f.root, f.app)).toThrow(/Symlink/);
  });

  it("binds the existing QS shared-asset alias and its exact target bytes", () => {
    const f = fixture();
    f.write("artifacts/kojie-tools/public/shared.txt", "changed asset");
    expect(() => verifiedFrontendIdentity(f.root, f.app)).toThrow(/stale/);
    fs.unlinkSync(path.join(f.root, f.appPath, "public/kojie-tools"));
    fs.symlinkSync("../../wrong/public", path.join(f.root, f.appPath, "public/kojie-tools"));
    expect(() => verifiedFrontendIdentity(f.root, f.app)).toThrow(/Unexpected QS/);
  });

  it.each([
    "artifacts/kojie-tools/src/Calculator.tsx",
    "artifacts/guardian-qs/brown-federal-demo/index.html",
    "artifacts/guardian-qs/brown-federal-workspace/index.html",
  ])("rejects the old cache identity after a directly compiled QS input changes: %s", file => {
    const f = fixture();
    const cachedIdentity = verifiedFrontendIdentity(f.root, f.app);
    const absolute = path.join(f.root, file);
    const before = fs.statSync(absolute);
    fs.appendFileSync(absolute, "changed");
    fs.utimesSync(absolute, before.atime, before.mtime);
    // This is the same verification used by the route before cache reuse:
    // no valid current identity means the old cached archive cannot qualify.
    let currentIdentity: string | undefined;
    try { currentIdentity = verifiedFrontendIdentity(f.root, f.app); } catch { /* fail closed */ }
    expect(currentIdentity).toBeUndefined();
    expect(currentIdentity === cachedIdentity).toBe(false);
  });

  it("the bundle checks content identity before cache reuse and after archive construction", () => {
    const route = fs.readFileSync(new URL("../routes/kojie-hub.ts", import.meta.url), "utf8");
    expect(route).toContain('cachedFrontendIdentity === frontendIdentity');
    expect(route).toContain('_piWebBuildIdentity() !== frontendIdentity');
    expect(route).not.toContain('built < fs.statSync');
  });
});
