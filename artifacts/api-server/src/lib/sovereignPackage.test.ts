import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { buildInstallPlan, componentSupportStatus, sovereignPackageManifest } from "./sovereignPackage.js";
import { maskApiKey, sovereignPackageRouter, validProvider } from "../routes/sovereign-package.js";

describe("Sovereign Package contract", () => {
  it("publishes the exact versioned manifest contract", () => {
    expect(sovereignPackageManifest).toEqual(expect.objectContaining({
      manifestVersion: expect.any(String), packageId: expect.any(String), title: expect.any(String),
      minimumDiskGb: expect.any(Number), requiredTools: expect.any(Array), platforms: expect.any(Array),
      providers: expect.arrayContaining([expect.objectContaining({ id: "openai", defaultModel: expect.any(String) })]),
      regulationPacks: expect.any(Array), components: expect.any(Array),
    }));
    expect(sovereignPackageManifest.platforms.map(platform => platform.id)).toEqual(["linux", "macos", "windows"]);
    expect(sovereignPackageManifest.platforms.find(platform => platform.id === "macos")?.architectures).toEqual(["aarch64"]);
    expect(sovereignPackageManifest.supportMatrix["macos/aarch64"]).toEqual(expect.objectContaining({
      sharedRuntimeComponentIds: expect.arrayContaining(["verigate", "nucleus-codebooks", "ai-governance-govrnd", "evidence-tracking", "regulatory-intelligence", "audit-siem-export"]),
      separateDesktopComponentIds: ["lsoa"],
      nativeServiceComponentIds: ["spiderclaw", "verified-legal-ai", "kojie-talent-scout"],
    }));
    expect(sovereignPackageManifest.supportMatrix["windows/x86_64"]).toEqual(expect.objectContaining({
      sharedRuntimeComponentIds: expect.arrayContaining(["verigate", "nucleus-codebooks", "ai-governance-govrnd", "evidence-tracking", "regulatory-intelligence", "audit-siem-export"]),
      separateDesktopComponentIds: ["lsoa"],
      nativeServiceComponentIds: ["spiderclaw", "verified-legal-ai", "kojie-talent-scout"],
    }));
    expect(sovereignPackageManifest.supportMatrix["linux/x86_64"]).toEqual(expect.objectContaining({
      separateDesktopComponentIds: ["lsoa"],
      nativeServiceComponentIds: ["spiderclaw", "quadradisic-governor", "kojie-tools-calculator-library", "verified-legal-ai", "kojie-talent-scout"],
      nativePackageComponentIds: ["calculator-runtime", "project-controls", "gp-rtos-pcm-premium"],
    }));
    expect(sovereignPackageManifest.supportMatrix["linux/aarch64"]).toEqual(expect.objectContaining({
      separateDesktopComponentIds: ["lsoa"],
      nativeServiceComponentIds: ["spiderclaw", "mint-pi-network-telemetry", "quadradisic-governor", "kojie-tools-calculator-library", "verified-legal-ai", "kojie-talent-scout"],
      nativePackageComponentIds: ["calculator-runtime", "project-controls", "gp-rtos-pcm-premium"],
    }));
    const workspaceRoot = fileURLToPath(new URL("../../../../", import.meta.url));
    const shared = JSON.parse(readFileSync(
      resolve(workspaceRoot, sovereignPackageManifest.sharedRuntimeDeliveryIntegrityPath),
      "utf8",
    )) as { componentIds: string[]; integrityScope: string; artifacts: Array<{ path: string; sha256: string; signature: { status: string } }> };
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
      const usesShared = (shared.componentIds as readonly string[]).includes(component.id);
      const componentOnly = ["spiderclaw", "quadradisic-governor"].includes(component.id)
        ? component.deliveryIntegrity.artifacts.filter(artifact => ["package-archive", "checksum", "manifest", "dedicated-installer"].includes(artifact.kind))
        : [];
      const delivery = usesShared
        ? { ...shared, artifacts: [...shared.artifacts, ...componentOnly] }
        : component.deliveryIntegrity;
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
    const probeTargets = sovereignPackageManifest.components.flatMap(component =>
      component.readinessProbes.map(probe => ("path" in probe ? probe.path : "url" in probe ? probe.url : probe.command)),
    );
    expect(new Set(probeTargets).size).toBeGreaterThan(4);
    expect(probeTargets.filter(target => target === "/healthz")).toHaveLength(0);
  });

  it("verifies real default Linux and Windows delivery declarations before installation", () => {
    const workspaceRoot = fileURLToPath(new URL("../../../../", import.meta.url));
    const rawManifest = JSON.parse(readFileSync(
      resolve(workspaceRoot, "artifacts/api-server/src/data/sovereign-package-manifest.json"),
      "utf8",
    )) as typeof sovereignPackageManifest;
    const shared = JSON.parse(readFileSync(
      resolve(workspaceRoot, rawManifest.sharedRuntimeDeliveryIntegrityPath),
      "utf8",
    )) as { componentIds: string[]; artifacts: Array<{ path: string; sha256: string }> };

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
      const defaultComponents = rawManifest.components.filter(component =>
        !component.optional && selectedIds.has(component.id),
      );
      expect(defaultComponents.length).toBeGreaterThan(0);

      for (const component of defaultComponents) {
        // The external shared-runtime record is authoritative for shared
        // components; per-component copies in the raw manifest are not a
        // second trust root and must not override the anchored record.
        const declared = shared.componentIds.includes(component.id)
          ? shared.artifacts
          : component.deliveryIntegrity.artifacts;
        const targetArtifacts = declared.filter(artifact =>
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

  it("creates a deterministic offline plan with closure and only a local command", () => {
    const request = {
      mode: "offline" as const, selectedComponentIds: ["lsoa"], target: { platform: "macos", architecture: "aarch64" },
      provider: "openai", regulationPacks: ["cmmc-l2"],
    };
    const one = buildInstallPlan(request);
    const two = buildInstallPlan({ ...request, regulationPacks: ["cmmc-l2"] });
    expect(one.planDigest).toBe(two.planDigest);
    expect(one).toEqual(expect.objectContaining({
      manifestVersion: sovereignPackageManifest.manifestVersion, mode: "offline", target: request.target,
      readinessStatus: "planned", installCommand: expect.stringContaining("scripts/offline/install-sovereign-package.sh"),
      prerequisites: expect.any(Array), requiredSettings: expect.any(Array), secretReferences: expect.any(Array),
      postInstallActions: expect.any(Array), trainingPosture: expect.any(Array),
    }));
    expect(one.installCommand).toContain("--component lsoa");
    expect(one.installCommand).toContain("--regulation-pack cmmc-l2");
    expect(one.installCommand).toContain("--non-interactive");
    expect(one.installCommand).not.toContain("--skip-start");
    expect(one.prepareOnlyCommand).toContain("--non-interactive --skip-start");
    expect(one.installCommand).toContain("--secret-ref LSOA_DEVICE_CREDENTIAL=${LSOA_DEVICE_CREDENTIAL_REF}");
    expect(one.readiness.status).toBe("NOT_READY");
    expect(one.criticalDemonstration).toMatchObject({
      passed: true,
      targetReadinessEstablished: false,
      independentCertification: false,
      receipts: [
        { candidateId: "GP-MEZA-01", decision: "EXECUTABLE" },
        { candidateId: "GP-MEZA-02", decision: "ACCEPTED" },
        { candidateId: "GP-MEZA-03", decision: "AGREED" },
        { candidateId: "GP-MEZA-04", decision: "COMPOSED" },
      ],
    });
    expect(one.networking).toMatchObject({ mode: "none", noDeviceMutationAsserted: true, deviceMutationAllowed: false });
    expect(one.installCommand).not.toMatch(/curl|wget|\|/i);
    expect(one.selectedComponents.map(component => component.id)).toEqual(["lsoa"]);
    const macShared = buildInstallPlan({
      mode: "offline", selectedComponentIds: ["evidence-tracking"], target: { platform: "macos", architecture: "aarch64" },
    });
    expect(macShared.selectedComponents.map(component => component.id)).toEqual([
      "verigate", "nucleus-codebooks", "evidence-tracking",
    ]);
    const critical = buildInstallPlan({
      mode: "online", selectedComponentIds: ["gp-meza-critical-demo"], target: { platform: "linux", architecture: "x86_64" },
    });
    expect(critical.installCommand).toBeNull();
    expect(critical.selectedComponents.map(component => component.id)).toEqual([
      "verigate", "nucleus-codebooks", "evidence-tracking", "gp-meza-critical-demo",
    ]);
    const closure = buildInstallPlan({
      mode: "offline", selectedComponentIds: ["spiderclaw"], target: { platform: "linux", architecture: "aarch64" },
    });
    expect(closure.selectedComponents.map(component => component.id)).toEqual([
      "verigate", "nucleus-codebooks", "ai-governance-govrnd", "spiderclaw",
    ]);
    const regulatory = buildInstallPlan({
      mode: "offline", selectedComponentIds: ["regulatory-intelligence"], target: { platform: "linux", architecture: "x86_64" },
    });
    expect(regulatory.selectedComponents.map(component => component.id)).toEqual([
      "verigate", "nucleus-codebooks", "evidence-tracking", "regulatory-intelligence",
    ]);
    const siem = buildInstallPlan({
      mode: "offline", selectedComponentIds: ["audit-siem-export"], target: { platform: "linux", architecture: "x86_64" },
    });
    expect(siem.selectedComponents.map(component => component.id)).toEqual([
      "verigate", "nucleus-codebooks", "evidence-tracking", "audit-siem-export",
    ]);
    const quadradisic = buildInstallPlan({
      mode: "offline", selectedComponentIds: ["quadradisic-governor"], target: { platform: "linux", architecture: "x86_64" },
    });
    expect(quadradisic.selectedComponents.map(component => component.id)).toEqual([
      "verigate", "nucleus-codebooks", "evidence-tracking", "quadradisic-governor",
    ]);
    expect(sovereignPackageManifest.components.find(component => component.id === "quadradisic-governor")).toMatchObject({
      optional: true,
      readinessProbes: [expect.objectContaining({ path: "/api/quadradisic/readiness", authRequired: true })],
    });
    for (const stagedId of [
      "mint-home-networking-appliance",
      "mint-industrial-network-gateway",
      "gp-rtos-posix-proof-runtime",
    ]) {
      expect(sovereignPackageManifest.components.find(component => component.id === stagedId)).toMatchObject({
        optional: true,
        deliveryMode: "package-archive",
        readinessProbes: [],
      });
    }
    expect(sovereignPackageManifest.components.find(component => component.id === "kojie-tools-calculator-library")).toMatchObject({
      deliveryMode: "native-package",
      platforms: ["linux"],
      deliveryIntegrity: { artifacts: expect.arrayContaining([expect.objectContaining({ kind: "package-archive" })]) },
      readinessProbes: [expect.objectContaining({ path: "/kojie-tools/health" })],
    });
    expect(componentSupportStatus(
      sovereignPackageManifest.components.find(component => component.id === "mint-home-networking-appliance")!,
      { platform: "linux", architecture: "aarch64" },
    )).toMatchObject({ supported: true, mode: "staged" });
    expect(componentSupportStatus(
      sovereignPackageManifest.components.find(component => component.id === "mint-industrial-network-gateway")!,
      { platform: "linux", architecture: "x86_64" },
    )).toMatchObject({ supported: true, mode: "staged" });
    expect(componentSupportStatus(
      sovereignPackageManifest.components.find(component => component.id === "gp-rtos-posix-proof-runtime")!,
      { platform: "linux", architecture: "x86_64" },
    )).toMatchObject({ supported: true, mode: "staged" });
    expect(sovereignPackageManifest.components.find(component => component.id === "gp-rtos-pcm-premium")).toMatchObject({
      optional: true,
      deliveryMode: "native-package",
      dependencies: ["ai-governance-govrnd", "evidence-tracking"],
      readinessProbes: [expect.objectContaining({
        command: "bash scripts/offline/install-gp-rtos-proof-package.sh --verify-install",
      })],
    });
    expect(componentSupportStatus(
      sovereignPackageManifest.components.find(component => component.id === "gp-rtos-pcm-premium")!,
      { platform: "linux", architecture: "x86_64" },
    )).toMatchObject({ supported: true, mode: "native-package" });
    expect(componentSupportStatus(
      sovereignPackageManifest.components.find(component => component.id === "gp-rtos-pcm-premium")!,
      { platform: "windows", architecture: "x86_64" },
    )).toMatchObject({ supported: false, mode: "unsupported" });
    const premium = buildInstallPlan({
      mode: "offline", selectedComponentIds: ["gp-rtos-pcm-premium"], target: { platform: "linux", architecture: "x86_64" },
    });
    expect(premium.selectedComponents.map(component => component.id)).toEqual([
      "verigate", "nucleus-codebooks", "ai-governance-govrnd",
      "evidence-tracking", "gp-rtos-pcm-premium",
    ]);
    expect(componentSupportStatus(
      sovereignPackageManifest.components.find(component => component.id === "kojie-tools-calculator-library")!,
      { platform: "windows", architecture: "x86_64" },
    )).toMatchObject({ supported: false, mode: "unsupported" });
    const mint = buildInstallPlan({
      mode: "offline", selectedComponentIds: ["mint-pi-network-telemetry"], target: { platform: "linux", architecture: "aarch64" },
    });
    expect(mint.selectedComponents.map(component => component.id)).toEqual([
      "verigate", "nucleus-codebooks", "evidence-tracking", "mint-pi-network-telemetry",
    ]);
    expect(() => buildInstallPlan({
      mode: "offline", selectedComponentIds: ["mint-pi-network-telemetry"], target: { platform: "linux", architecture: "x86_64" },
    })).toThrow(/not supported on linux\/x86_64/);
    expect(sovereignPackageManifest.components.find(component => component.id === "audit-siem-export")).toMatchObject({
      name: "Audit & SIEM Export",
      optional: true,
      readinessProbes: [expect.objectContaining({ path: "/api/log-agg/install-readiness" })],
    });
    expect(sovereignPackageManifest.components.find(component => component.id === "mint-pi-network-telemetry")).toMatchObject({
      name: "MINT-Pi Network Telemetry",
      optional: true,
      deliveryMode: "native-service",
      readinessProbes: [expect.objectContaining({
        command: "bash scripts/offline/install-mint-pi-telemetry.sh --verify-install",
      })],
    });
    expect(sovereignPackageManifest.components.find(component => component.id === "spiderclaw")).toMatchObject({
      name: "Evidence Collection — SpiderClaw",
      optional: true,
      deliveryIntegrity: {
        artifacts: expect.arrayContaining([
          expect.objectContaining({ kind: "package-archive", platform: "linux" }),
          expect.objectContaining({ kind: "checksum", platform: "linux" }),
          expect.objectContaining({ kind: "dedicated-installer", platform: "linux" }),
        ]),
      },
    });
    expect(sovereignPackageManifest.components.find(component => component.id === "gp-meza-critical-demo")).toMatchObject({
      optional: true,
    });
    const windows = buildInstallPlan({
      mode: "offline", selectedComponentIds: ["evidence-tracking"], target: { platform: "windows", architecture: "x86_64" },
    });
    expect(windows.installCommand).toContain("install-sovereign-package.ps1");
    expect(windows.installCommand).not.toContain("calculator-runtime");
    expect(windows.installCommand).not.toContain("bash ");
    expect(windows.prerequisites).toContain("powershell:5.1+");
    const windowsCritical = buildInstallPlan({
      mode: "offline", selectedComponentIds: ["gp-meza-critical-demo"], target: { platform: "windows", architecture: "x86_64" },
    });
    expect(windowsCritical.installCommand).toContain("-Component verigate,nucleus-codebooks,evidence-tracking,gp-meza-critical-demo");
    const meza = sovereignPackageManifest.components.find(component => component.id === "gp-meza-critical-demo")!;
    expect(componentSupportStatus(meza, { platform: "windows", architecture: "x86_64" })).toMatchObject({
      supported: true,
      mode: "shared-runtime",
    });
    const lsoa = sovereignPackageManifest.components.find(component => component.id === "lsoa")!;
    expect(componentSupportStatus(lsoa, { platform: "linux", architecture: "x86_64" })).toMatchObject({
      supported: true,
      mode: "separate-desktop",
    });
    for (const target of [
      { platform: "linux", architecture: "aarch64" },
      { platform: "macos", architecture: "aarch64" },
      { platform: "windows", architecture: "x86_64" },
    ]) {
      expect(componentSupportStatus(lsoa, target)).toMatchObject({
        supported: true,
        mode: "separate-desktop",
      });
    }
    const windowsLsoa = buildInstallPlan({
      mode: "offline", selectedComponentIds: ["lsoa"], target: { platform: "windows", architecture: "x86_64" },
    });
    expect(windowsLsoa.installCommand).toContain("install-sovereign-package.ps1");
    expect(windowsLsoa.installCommand).toContain("-Component lsoa");
    const windowsSpiderclaw = buildInstallPlan({
      mode: "offline",
      selectedComponentIds: ["spiderclaw"],
      target: { platform: "windows", architecture: "x86_64" },
      regulationPacks: [],
      secretReferences: {},
      networking: { mode: "none" },
    });
    expect(windowsSpiderclaw.installCommand).toContain("-SpiderClawExecutable");
    expect(windowsSpiderclaw.installCommand).toContain("artifacts\\api-server\\dist\\index.mjs");
  });

  it("installs Project Controls after Calculator Runtime without a second Kojie activation", () => {
    const plan = buildInstallPlan({
      mode: "offline", selectedComponentIds: ["project-controls"],
      target: { platform: "linux", architecture: "x86_64" },
    });
    const ids = plan.selectedComponents.map(component => component.id);
    expect(ids).toContain("project-controls");
    expect(ids).toContain("calculator-runtime");
    expect(ids.indexOf("calculator-runtime")).toBeLessThan(
      ids.indexOf("project-controls"),
    );
    // Calculator Runtime owns this transitive library dependency; the
    // orchestrator suppresses its standalone activation when Runtime is present.
    expect(ids).toContain("kojie-tools-calculator-library");
  });

  it("returns no executable command for online managed installation", () => {
    const plan = buildInstallPlan({
      mode: "online", selectedComponentIds: ["lsoa"], target: { platform: "macos", architecture: "aarch64" },
    });
    expect(plan.installCommand).toBeNull();
    expect(plan.postInstallActions[0]).toContain("managed installation");
  });

  it("binds explicit networking posture into the plan digest and command", () => {
    const configure = buildInstallPlan({
      mode: "offline", selectedComponentIds: ["spiderclaw"], target: { platform: "linux", architecture: "x86_64" },
      networking: { mode: "configure", target: "plant-floor-gateway-01", operatorAcknowledged: true, rollbackAcknowledged: true },
    });
    expect(configure.networking).toMatchObject({ mode: "configure", target: "plant-floor-gateway-01", deviceMutationAllowed: true });
    expect(configure.installCommand).toContain("--networking-mode configure");
    expect(configure.installCommand).toContain("--operator-approval --rollback-acknowledgment");
    expect(configure.planDigest).not.toBe(buildInstallPlan({
      mode: "offline", selectedComponentIds: ["spiderclaw"], target: { platform: "linux", architecture: "x86_64" },
    }).planDigest);
    expect(() => buildInstallPlan({
      mode: "offline", selectedComponentIds: ["spiderclaw"], target: { platform: "linux", architecture: "x86_64" },
      networking: { mode: "configure", target: "plant-floor-gateway-01" },
    })).toThrow(/acknowledgement/);
  });

  it("rejects unsupported targets, providers, and regulation packs", () => {
    expect(() => buildInstallPlan({
      mode: "offline", selectedComponentIds: ["evidence-tracking"], target: { platform: "macos", architecture: "x86_64" },
    })).toThrow("Unsupported target");
    expect(() => buildInstallPlan({
      mode: "online", selectedComponentIds: ["lsoa"], target: { platform: "linux", architecture: "x86_64" }, provider: "unknown",
    })).toThrow("Unknown provider");
    expect(() => buildInstallPlan({
      mode: "online", selectedComponentIds: ["lsoa"], target: { platform: "linux", architecture: "x86_64" }, regulationPacks: ["unknown"],
    })).toThrow("Unknown regulation pack");
  });

  it("allows only supported providers, redacts keys, and gates all routes", () => {
    expect(validProvider("openai")).toBe(true);
    expect(validProvider("other")).toBe(false);
    expect(maskApiKey("secret-1234")).toBe("••••••••1234");
    const gate = (sovereignPackageRouter as any).stack[0].handle;
    let statusCode = 0;
    gate({ headers: {} }, { status(code: number) { statusCode = code; return this; }, json() {} }, () => {
      throw new Error("unauthenticated request passed the auth gate");
    });
    expect(statusCode).toBe(401);
  });
});