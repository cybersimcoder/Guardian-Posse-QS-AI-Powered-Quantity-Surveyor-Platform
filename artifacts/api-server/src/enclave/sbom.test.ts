import { describe, it, expect } from "vitest";
import path from "node:path";
import { buildSourceSbom } from "./sbom.js";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

const REPO_ROOT = path.resolve(process.cwd(), "../..");

describe("buildSourceSbom", () => {
  it("resolves each workspace's installed dependency version instead of a root-only range", () => {
    const root = mkdtempSync(path.join(tmpdir(), "gp-source-sbom-"));
    try {
      writeFileSync(path.join(root, "package.json"), "{}");
      writeFileSync(path.join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
      for (const [workspace, version] of [["one", "1.0.0"], ["two", "2.0.0"]]) {
        const dir = path.join(root, "artifacts", workspace);
        mkdirSync(path.join(dir, "node_modules", "fixture-dep"), { recursive: true });
        writeFileSync(path.join(dir, "package.json"), JSON.stringify({
          name: `@workspace/${workspace}`, version: "0.0.0", dependencies: { "fixture-dep": "*" },
        }));
        writeFileSync(path.join(dir, "node_modules", "fixture-dep", "package.json"),
          JSON.stringify({ name: "fixture-dep", version }));
      }
      const sbom = buildSourceSbom(root);
      expect(sbom.packages.filter(p => p.name === "fixture-dep").map(p => p.versionInfo).sort())
        .toEqual(["1.0.0", "2.0.0"]);
      expect(sbom.creationInfo.comment).toMatch(/SOURCE_INPUT_SHA256=[a-f0-9]{64}/);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
  it("produces a valid SPDX 2.3 document with provenance and real packages", () => {
    const sbom = buildSourceSbom(REPO_ROOT, new Date("2026-06-05T00:00:00.000Z"));
    expect(sbom.spdxVersion).toBe("SPDX-2.3");
    expect(sbom.SPDXID).toBe("SPDXRef-DOCUMENT");
    expect(sbom.packages.length).toBeGreaterThan(0);
    // Honesty: the SBOM must label itself as a source/dependency SBOM.
    expect(sbom.creationInfo.comment).toMatch(/SOURCE \/ dependency SBOM/);
    expect(sbom.creationInfo.comment).toMatch(/NOT the built-image SBOM/);
  });

  it("includes the api-server workspace package", () => {
    const sbom = buildSourceSbom(REPO_ROOT, new Date("2026-06-05T00:00:00.000Z"));
    const names = sbom.packages.map((p) => p.name);
    expect(names).toContain("@workspace/api-server");
  });

  it("emits well-formed packages (id, name, version, no file analysis)", () => {
    const sbom = buildSourceSbom(REPO_ROOT, new Date("2026-06-05T00:00:00.000Z"));
    for (const p of sbom.packages.slice(0, 20)) {
      expect(p.SPDXID).toMatch(/^SPDXRef-Package-/);
      expect(p.name.length).toBeGreaterThan(0);
      expect(p.versionInfo.length).toBeGreaterThan(0);
      expect(p.filesAnalyzed).toBe(false);
    }
  });
});
