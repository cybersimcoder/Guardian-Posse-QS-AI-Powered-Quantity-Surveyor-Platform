import { describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { resolveSovereignReleaseBinding, sovereignPackageManifest } from "./sovereignPackage.js";

// Requires actual delivered packages. A source-only qualification does not
// collect this suite and reports native delivery as BLOCKED, never as passed.
// Ordinary full API runs and explicit delivery runs still execute these tests.
describe("Sovereign Package native delivery acceptance", () => {
  it("resolves a release binding from actual delivered files, not a route fixture", () => {
    const workspaceRoot = fileURLToPath(new URL("../../../../", import.meta.url));
    vi.stubEnv("SOVEREIGN_CANONICAL_WORKSPACE_ROOT", workspaceRoot);
    try {
      const binding = resolveSovereignReleaseBinding("spiderclaw", "spiderclaw", "1.0.0");
      const component = sovereignPackageManifest.components.find(item => item.id === "spiderclaw")!;
      expect(binding.manifestDigest).toBe(createHash("sha256").update(readFileSync(
        resolve(workspaceRoot, "artifacts/api-server/src/data/sovereign-package-manifest.json"),
      )).digest("hex"));
      expect(binding.sourceDescriptor.artifacts.map(item => item.sha256)).toEqual(
        component.deliveryIntegrity.artifacts.map(item => item.sha256),
      );
      expect(binding.artifactDigest).toMatch(/^[a-f0-9]{64}$/);
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("qualifies actual delivered native files against every declared hash", () => {
    const workspaceRoot = fileURLToPath(new URL("../../../../", import.meta.url));
    expect(createHash("sha256").update(readFileSync(
      resolve(workspaceRoot, sovereignPackageManifest.sharedRuntimeDeliveryIntegrityPath),
    )).digest("hex")).toBe(sovereignPackageManifest.sharedRuntimeDeliveryIntegritySha256);
    expect(sovereignPackageManifest.components.find(component => component.id === "calculator-runtime")).toMatchObject({
      deliveryMode: "native-package",
      deliveryIntegrity: { artifacts: [expect.objectContaining({ kind: "calculator-runtime-package" })] },
    });
    expect(sovereignPackageManifest.components.find(component => component.id === "project-controls")).toMatchObject({
      deliveryMode: "native-package",
      dependencies: ["calculator-runtime"],
      calculatorRuntimeContract: { category: "project-controls", count: 18, activation: "calculator-runtime-only" },
      deliveryIntegrity: { artifacts: [expect.objectContaining({ kind: "forward-plan-engine-package" })] },
    });
    for (const component of sovereignPackageManifest.components) {
      const delivery = component.deliveryIntegrity;
      expect(delivery.integrityScope).toBe("delivered-artifact");
      expect(delivery.artifacts.length).toBeGreaterThan(0);
      for (const artifact of delivery.artifacts) {
        const artifactPath = resolve(workspaceRoot, artifact.path);
        expect(artifact.sha256).toMatch(/^[a-f0-9]{64}$/);
        expect(artifact.signature.status).toMatch(/^(unsigned|unavailable)$/);
        expect(existsSync(artifactPath)).toBe(true);
        expect(createHash("sha256").update(readFileSync(artifactPath)).digest("hex")).toBe(artifact.sha256);
      }
    }
  });

  it("verifies real default Linux and Windows delivery declarations before installation", () => {
    const workspaceRoot = fileURLToPath(new URL("../../../../", import.meta.url));
    const rawManifest = JSON.parse(readFileSync(
      resolve(workspaceRoot, "artifacts/api-server/src/data/sovereign-package-manifest.json"), "utf8",
    )) as typeof sovereignPackageManifest;
    for (const target of [
      { platform: "linux", architecture: "x86_64" },
      { platform: "windows", architecture: "x86_64" },
    ]) {
      const matrix = rawManifest.supportMatrix[`${target.platform}/${target.architecture}`];
      const selectedIds = new Set([
        ...(matrix.sharedRuntimeComponentIds ?? []),
        ...(matrix.nativeServiceComponentIds ?? []),
        ...(matrix.nativePackageComponentIds ?? []),
        ...(matrix.separateDesktopComponentIds ?? []),
        ...(matrix.stagedComponentIds ?? []),
      ]);
      const defaultComponents = sovereignPackageManifest.components.filter(component =>
        !component.optional && selectedIds.has(component.id),
      );
      expect(defaultComponents.length).toBeGreaterThan(0);
      for (const component of defaultComponents) {
        const targetArtifacts = component.deliveryIntegrity.artifacts.filter(artifact =>
          !("platform" in artifact) || !artifact.platform || artifact.platform === target.platform,
        );
        expect(targetArtifacts.length).toBeGreaterThan(0);
        for (const artifact of targetArtifacts) {
          const artifactPath = resolve(workspaceRoot, artifact.path);
          expect(existsSync(artifactPath)).toBe(true);
          expect(createHash("sha256").update(readFileSync(artifactPath)).digest("hex")).toBe(artifact.sha256);
        }
      }
    }
  });
});
