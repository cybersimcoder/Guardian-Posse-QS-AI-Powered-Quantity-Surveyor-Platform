import { describe, expect, it } from "vitest";
import {
  deriveExecutionTerminalState,
  createOrderedProgressWriter,
  executionReceiptReady,
  installerAppliedNetworkChanges,
  resolveExecutionScope,
  sanitizeExecutionLog,
  transitionExecutionComponentStart,
} from "./sovereign-package.js";
import { runCriticalInstallDemo } from "../../../../lib/gp-meza-critical-demo/index.mjs";

const references = {
  VERIGATE_SIGNING_KEY: "vault://customer/prod/verigate-signing-key",
  NUCLEUS_KEY_RING: "kms://customer/prod/nucleus-key-ring",
  AI_PROVIDER_API_KEY: "${AI_PROVIDER_API_KEY_REF}",
  EVIDENCE_STORAGE_CREDENTIALS: "vault://customer/prod/evidence-storage",
};

function request(overrides: Record<string, unknown> = {}) {
  return {
    mode: "offline",
    selectedComponentIds: ["evidence-tracking"],
    target: { platform: "linux", architecture: "x86_64" },
    regulationPacks: ["cmmc-l2"],
    secretReferences: references,
    ...overrides,
  };
}

describe("sovereign package execution contract", () => {
  it("keeps components queued until a start marker and never implies an unreceipted install", () => {
    const scope = resolveExecutionScope(request());
    const initial = scope.executionComponents;
    const started = transitionExecutionComponentStart(initial, "verigate", "2026-04-01T00:00:00.000Z");
    expect(initial.every(component => component.status === "queued")).toBe(true);
    expect(started.find(component => component.id === "verigate")).toMatchObject({
      status: "running",
      startedAt: "2026-04-01T00:00:00.000Z",
    });
    const advanced = transitionExecutionComponentStart(started, "nucleus-codebooks", "2026-04-01T00:00:01.000Z");
    expect(advanced.find(component => component.id === "verigate")).toMatchObject({
      status: "queued",
      detail: expect.stringMatching(/receipt confirmation/i),
    });
    expect(advanced.find(component => component.id === "nucleus-codebooks")?.status).toBe("running");
    expect(advanced.find(component => component.id === "evidence-tracking")?.status).toBe("queued");
    expect(transitionExecutionComponentStart(advanced, "not-in-scope", "later"))
      .toEqual(advanced);
  });

  it("serializes progress persistence, flushes all writes, and reports write failures", async () => {
    const writes: number[] = [];
    const ordered = createOrderedProgressWriter(async (value: number) => {
      await new Promise(resolve => setTimeout(resolve, value === 1 ? 5 : 0));
      writes.push(value);
    });
    ordered.enqueue(1);
    ordered.enqueue(2);
    ordered.enqueue(3);
    expect(await ordered.flush()).toBeUndefined();
    expect(writes).toEqual([1, 2, 3]);

    const failed = createOrderedProgressWriter(async () => {
      throw new Error("database unavailable");
    });
    failed.enqueue(1);
    expect(await failed.flush()).toMatchObject({ message: "database unavailable" });
  });

  it("recomputes dependency closure and excludes every deselected optional component", () => {
    const scope = resolveExecutionScope(request());

    expect(scope.requestedComponentIds).toEqual(["evidence-tracking"]);
    expect(scope.includedComponentIds).toEqual([
      "verigate",
      "nucleus-codebooks",
      "evidence-tracking",
    ]);
    expect(scope.includedComponentIds).not.toContain("calculator-runtime");
    expect(scope.includedComponentIds).not.toContain("spiderclaw");
    expect(scope.includedComponentIds).not.toContain("lsoa");
    expect(scope.executionComponents.find(component => component.id === "verigate")?.dependency).toBe(true);
    expect(scope.executionComponents.find(component => component.id === "evidence-tracking")?.selected).toBe(true);
  });

  it("rejects online execution, stale plan digests, incompatible targets, and raw secret values", () => {
    expect(() => resolveExecutionScope(request({ mode: "online" }))).toThrow(/plan-only/i);
    expect(() => resolveExecutionScope(request({ planDigest: "stale" }))).toThrow(/scope changed/i);
    expect(() => resolveExecutionScope(request({
      target: { platform: "macos", architecture: "aarch64" },
    }))).not.toThrow();
    expect(() => resolveExecutionScope(request({
      target: { platform: "macos", architecture: "x86_64" },
    }))).toThrow(/unsupported target/i);
    expect(() => resolveExecutionScope(request({
      selectedComponentIds: ["spiderclaw"],
      target: { platform: "macos", architecture: "aarch64" },
    }))).not.toThrow();
    expect(() => resolveExecutionScope(request({
      selectedComponentIds: ["verigate"],
      secretReferences: { VERIGATE_SIGNING_KEY: "actual-secret-value" },
    }))).toThrow(/raw secret values/i);
  });

  it("classifies native SpiderClaw service execution separately from LSOA desktop delivery", () => {
    const scope = resolveExecutionScope(request({
      selectedComponentIds: ["spiderclaw"],
      target: { platform: "linux", architecture: "aarch64" },
    }));
    const spiderclaw = scope.executionComponents.find(component => component.id === "spiderclaw");

    expect(spiderclaw).toMatchObject({ status: "queued", selected: true });
    expect(spiderclaw?.detail).toMatch(/native-service/i);
    const linuxLsoa = resolveExecutionScope(request({
      selectedComponentIds: ["lsoa"],
      target: { platform: "linux", architecture: "x86_64" },
      secretReferences: { LSOA_DEVICE_CREDENTIAL: "vault://customer/lsoa/device" },
    })).executionComponents.find(component => component.id === "lsoa");
    expect(linuxLsoa).toMatchObject({ status: "staged", selected: true });
  });

  it("requires acknowledged, scoped network configuration and binds it to scope", () => {
    expect(() => resolveExecutionScope(request({
      networking: { mode: "configure", target: "ot-gateway-1" },
    }))).toThrow(/operator acknowledgement/i);
    const scope = resolveExecutionScope(request({
      networking: {
        mode: "configure", target: "ot-gateway-1",
        operatorAcknowledged: true, rollbackAcknowledged: true,
      },
    }));
    expect(scope.plan.networking).toMatchObject({
      mode: "configure", target: "ot-gateway-1", deviceMutationAllowed: true,
    });
    expect(resolveExecutionScope(request()).plan.networking).toMatchObject({
      mode: "none", noDeviceMutationAsserted: true,
    });
    expect(installerAppliedNetworkChanges({
      networking: { mode: "configure", deviceChangesApplied: false },
      networkDeviceChanges: false,
    })).toBe(false);
    expect(installerAppliedNetworkChanges({
      networking: { mode: "configure", deviceChangesApplied: true },
    })).toBe(true);
  });

  it("bounds logs and redacts operator references and bearer credentials", () => {
    const reference = "vault://customer/prod/signing-key";
    const log = sanitizeExecutionLog(
      `start --secret-ref KEY=${reference}\nAuthorization: Bearer abc.def.ghi\n${"x".repeat(20_000)}`,
      [`KEY=${reference}`],
    );

    expect(log).not.toContain(reference);
    expect(log).not.toContain("abc.def.ghi");
    expect(log.length).toBeLessThanOrEqual(12_000);
  });

  it("does not call an exit-zero NOT_READY receipt a successful installation", () => {
    const notReady = {
      state: "NOT_READY",
      readinessProbes: [{ ready: false, detail: "health endpoint unavailable" }],
    };
    const ready = {
      state: "READY",
      runId: "spe_test",
      runtimeReleaseId: "spr_test",
      includedComponentIds: ["calculator-runtime"],
      activation: { state: "ready", runId: "spe_test", releaseId: "spr_test" },
      readinessProbes: [{ componentId: "calculator-runtime", ready: true, live: true, type: "http" }],
    };
    const wrongIdentity = {
      ...ready,
      activation: { state: "ready", runId: "spe_other", releaseId: "spr_test" },
    };
    const desktopReady = {
      state: "READY",
      runId: "spe_desktop",
      runtimeReleaseId: "spr_desktop",
      includedComponentIds: ["lsoa"],
      activation: { state: "not_applicable", runId: "spe_desktop", releaseId: "spr_desktop" },
      stages: [{ id: "lsoa", status: "passed" }],
      readinessProbes: [{ componentId: "lsoa", ready: true, live: true, type: "command" }],
    };
    const windowsReady = {
      ...ready,
      includedComponentIds: ["calculator-runtime", "verigate", "nucleus-codebooks", "evidence-tracking"],
      stages: [
        { id: "calculator-runtime", status: "passed" },
        { id: "verigate", status: "passed" },
        { id: "nucleus-codebooks", status: "passed" },
        { id: "evidence-tracking", status: "passed" },
        { id: "runtime-start", status: "passed" },
      ],
      readinessProbes: [
        { componentId: "calculator-runtime", ready: true, live: true, type: "http" },
        { componentId: "verigate", ready: true, live: true, type: "http" },
        { componentId: "nucleus-codebooks", ready: true, live: true, type: "http" },
        { componentId: "evidence-tracking", ready: true, live: true, type: "http" },
      ],
    };
    const gpMezaReady = {
      ...ready,
      includedComponentIds: ["calculator-runtime", "verigate", "nucleus-codebooks", "evidence-tracking", "gp-meza-critical-demo"],
      gpMezaCriticalDemonstration: runCriticalInstallDemo(),
      readinessProbes: [
        { componentId: "calculator-runtime", ready: true, live: true },
        { componentId: "verigate", ready: true, live: true },
        { componentId: "nucleus-codebooks", ready: true, live: true },
        { componentId: "evidence-tracking", ready: true, live: true },
        { componentId: "gp-meza-critical-demo", ready: true, live: true },
      ],
    };
    const tamperedReportHash = {
      ...gpMezaReady,
      gpMezaCriticalDemonstration: { ...gpMezaReady.gpMezaCriticalDemonstration, reportHash: "f".repeat(64) },
    };
    const tamperedReceiptHash = structuredClone(gpMezaReady);
    tamperedReceiptHash.gpMezaCriticalDemonstration.receipts[0].receiptHash = "e".repeat(64);
    const tamperedReceiptContent = structuredClone(gpMezaReady);
    tamperedReceiptContent.gpMezaCriticalDemonstration.receipts[1].output = { evidenceId: "mutated" };

    expect(executionReceiptReady(notReady)).toBe(false);
    expect(deriveExecutionTerminalState(false, 0, null, notReady, false)).toBe("failed");
    expect(executionReceiptReady(ready, "spe_test")).toBe(true);
    expect(executionReceiptReady(wrongIdentity, "spe_test")).toBe(false);
    expect(executionReceiptReady(desktopReady, "spe_desktop")).toBe(true);
    expect(executionReceiptReady(windowsReady, "spe_test")).toBe(true);
    expect(executionReceiptReady(gpMezaReady, "spe_test")).toBe(true);
    expect(executionReceiptReady(tamperedReportHash, "spe_test")).toBe(false);
    expect(executionReceiptReady(tamperedReceiptHash, "spe_test")).toBe(false);
    expect(executionReceiptReady(tamperedReceiptContent, "spe_test")).toBe(false);
    expect(deriveExecutionTerminalState(false, 0, null, tamperedReceiptContent, false, "spe_test")).toBe("failed");
    expect(deriveExecutionTerminalState(false, 0, null, windowsReady, false, "spe_test")).toBe("completed");
    expect(deriveExecutionTerminalState(false, 0, null, ready, false)).toBe("completed");
    expect(deriveExecutionTerminalState(true, 0, null, ready, false, "spe_test")).toBe("completed");
    expect(deriveExecutionTerminalState(true, 0, null, wrongIdentity, false, "spe_test")).toBe("cancelled");
    expect(deriveExecutionTerminalState(false, 0, null, wrongIdentity, false, "spe_test")).toBe("failed");
    expect(deriveExecutionTerminalState(true, 0, null, ready, true, "spe_test")).toBe("cancelled");
  });

  it("fails closed unless every exact included component has live, component-bound evidence", () => {
    const base = {
      state: "READY",
      runId: "spe_live",
      runtimeReleaseId: "spr_live",
      includedComponentIds: ["calculator-runtime", "verigate"],
      activation: { state: "ready", runId: "spe_live", releaseId: "spr_live" },
    };
    expect(executionReceiptReady({ ...base, readinessProbes: [
      { componentId: "calculator-runtime", ready: true, live: true },
    ] }, "spe_live")).toBe(false);
    expect(executionReceiptReady({ ...base, readinessProbes: [
      { componentId: "runtime-activation", ready: true, live: true },
      { componentId: "calculator-runtime", ready: true, live: true },
    ] }, "spe_live")).toBe(false);
    expect(executionReceiptReady({ ...base, readinessProbes: [
      { componentId: "calculator-runtime", ready: true, live: true },
      { componentId: "verigate", ready: false, live: true },
    ] }, "spe_live")).toBe(false);
    expect(executionReceiptReady({ ...base, readinessProbes: [
      { componentId: "calculator-runtime", ready: true, live: true },
      { componentId: "calculator-runtime", ready: true, live: true },
      { componentId: "unrelated", ready: true, live: true },
    ] }, "spe_live")).toBe(false);
    expect(executionReceiptReady({ ...base, includedComponentIds: ["calculator-runtime", "calculator-runtime", "verigate"], readinessProbes: [
      { componentId: "calculator-runtime", ready: true, live: true },
      { componentId: "verigate", ready: true, live: true },
    ] }, "spe_live")).toBe(true);
    expect(executionReceiptReady({ ...base, readinessProbes: [
      { componentId: "calculator-runtime", ready: true, live: true },
      { componentId: "verigate", ready: true, live: true },
    ] }, "spe_live")).toBe(true);
  });

  it("binds terminal readiness to the server-authorized scope, not a receipt subset", () => {
    const receipt = {
      state: "READY",
      runId: "spe_scope",
      runtimeReleaseId: "spr_scope",
      includedComponentIds: ["calculator-runtime"],
      activation: { state: "ready", runId: "spe_scope", releaseId: "spr_scope" },
      readinessProbes: [{ componentId: "calculator-runtime", ready: true, live: true }],
    };
    const authorizedScope = ["calculator-runtime", "verigate"];

    expect(executionReceiptReady(receipt, "spe_scope", authorizedScope)).toBe(false);
    expect(deriveExecutionTerminalState(false, 0, null, receipt, false, "spe_scope", authorizedScope)).toBe("failed");
    expect(executionReceiptReady({
      ...receipt,
      includedComponentIds: ["calculator-runtime", "unrelated"],
      readinessProbes: [
        { componentId: "calculator-runtime", ready: true, live: true },
        { componentId: "unrelated", ready: true, live: true },
      ],
    }, "spe_scope", authorizedScope)).toBe(false);
  });
});