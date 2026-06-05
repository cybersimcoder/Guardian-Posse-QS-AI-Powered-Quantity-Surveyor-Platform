import { describe, it, expect } from "vitest";
import path from "node:path";
import { buildSourceSbom } from "./sbom.js";

const REPO_ROOT = path.resolve(process.cwd(), "../..");

describe("buildSourceSbom", () => {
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
