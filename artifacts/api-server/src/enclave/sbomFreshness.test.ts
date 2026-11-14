import { describe, it, expect } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkSbomFreshness } from "./monitor.js";
import { buildSourceSbom } from "./sbom.js";

describe("SBOM content-bound freshness", () => {
  function fixture(run: (root: string, file: string) => void) {
    const root = mkdtempSync(path.join(tmpdir(), "gp-sbom-freshness-"));
    try {
      writeFileSync(path.join(root, "package.json"), "{}");
      writeFileSync(path.join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
      mkdirSync(path.join(root, "artifacts", "fixture"), { recursive: true });
      writeFileSync(path.join(root, "artifacts", "fixture", "package.json"),
        JSON.stringify({ name: "@workspace/fixture", version: "1.0.0" }));
      run(root, path.join(root, "sbom.json"));
    } finally { rmSync(root, { recursive: true, force: true }); }
  }
  it("passes a fresh input-bound source inventory and labels its limited scope", () => fixture((root, file) => {
    writeFileSync(file, JSON.stringify(buildSourceSbom(root)));
    const result = checkSbomFreshness(30, file, root);
    expect(result.status).toBe("pass");
    expect(result.detail).toContain("not an image SBOM");
  }));
  it("does not freshen an old document when it is copied or touched", () => fixture((root, file) => {
    writeFileSync(file, JSON.stringify(buildSourceSbom(root, new Date(Date.now() - 40 * 86_400_000))));
    utimesSync(file, new Date(), new Date());
    expect(checkSbomFreshness(30, file, root).status).toBe("fail");
  }));
  it("rejects source or lock changes despite a fresh document", () => fixture((root, file) => {
    writeFileSync(file, JSON.stringify(buildSourceSbom(root)));
    writeFileSync(path.join(root, "pnpm-lock.yaml"), "changed\n");
    expect(checkSbomFreshness(30, file, root).status).toBe("fail");
  }));
  it("fails malformed and future-dated evidence, rather than skipping", () => fixture((root, file) => {
    writeFileSync(file, "{broken");
    expect(checkSbomFreshness(30, file, root).status).toBe("fail");
    writeFileSync(file, JSON.stringify(buildSourceSbom(root, new Date(Date.now() + 86_400_000))));
    expect(checkSbomFreshness(30, file, root).status).toBe("fail");
  }));
  it("detects installed dependency drift even when source lock bytes do not change", () => fixture((root, file) => {
    const workspace = path.join(root, "artifacts", "fixture");
    writeFileSync(path.join(workspace, "package.json"), JSON.stringify({
      name: "@workspace/fixture", version: "1.0.0", dependencies: { "fixture-dep": "*" },
    }));
    const modules = path.join(workspace, "node_modules", "fixture-dep");
    mkdirSync(modules, { recursive: true });
    writeFileSync(path.join(modules, "package.json"), JSON.stringify({ name: "fixture-dep", version: "1.0.0" }));
    writeFileSync(file, JSON.stringify(buildSourceSbom(root)));
    expect(checkSbomFreshness(30, file, root).status).toBe("pass");
    writeFileSync(path.join(modules, "package.json"), JSON.stringify({ name: "fixture-dep", version: "1.1.0" }));
    expect(checkSbomFreshness(30, file, root).status).toBe("fail");
  }));
});
