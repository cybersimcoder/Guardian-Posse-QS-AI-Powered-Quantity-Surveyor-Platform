import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ExecutionRun, Manifest } from "@/hooks/use-sovereign-package";
import SovereignInstallationOverlook from "../SovereignInstallationOverlook";

afterEach(cleanup);

const selected = ["calculator-runtime", "evidence-tracking"];
const manifest = {
  minimumDiskGb: 8,
  requiredTools: ["node"],
} as Manifest;

function executionRun(installerReceipt: Record<string, unknown> | null): ExecutionRun {
  return {
    runId: "spr_nested_receipt",
    state: "completed",
    includedComponentIds: selected,
    scopeDigest: "authorized-scope-digest",
    receipt: {
      schema: "gp.sovereign-package-execution.receipt.v1",
      runId: "spr_nested_receipt",
      state: "completed",
      scopeDigest: "authorized-scope-digest",
      includedComponentIds: selected,
      installerReceipt,
    },
  } as unknown as ExecutionRun;
}

const nestedReadyReceipt = {
  schema: "sovereign-installation-receipt-v1",
  state: "READY",
  activation: { state: "ready", activePort: 18081 },
  stages: [
    { id: "calculator-runtime", status: "passed", detail: "activated" },
    { id: "evidence-tracking", status: "passed", detail: "activated" },
  ],
  readinessProbes: [
    { componentId: "calculator-runtime", type: "http", ready: true, live: true, detail: "local status matched" },
    { componentId: "evidence-tracking", type: "http", ready: true, live: true, detail: "local status matched" },
  ],
  integrity: {
    artifacts: [{
      componentId: "calculator-runtime",
      path: "artifacts/api-server/dist/index.mjs",
      expectedSha256: "a".repeat(64),
      actualSha256: "a".repeat(64),
      status: "passed",
    }],
  },
};

function renderOverlook(run: ExecutionRun) {
  return render(
    <SovereignInstallationOverlook
      manifest={manifest}
      plan={null}
      run={run}
      selectedComponentIds={[]}
      target={{ platform: "windows", architecture: "x86_64" }}
      networking={{ mode: "none" }}
      secretReferences={{}}
    />,
  );
}

describe("SovereignInstallationOverlook execution receipt integration", () => {
  it("renders nested installer READY evidence while retaining the outer execution envelope", () => {
    renderOverlook(executionRun(nestedReadyReceipt));

    expect(screen.getByText("READY — LIVE EVIDENCE COMPLETE")).toBeTruthy();
    expect(screen.getByText("authorized-scope-digest")).toBeTruthy();
    expect(screen.getByText("completed")).toBeTruthy();
    expect(screen.getAllByText("LIVE")).toHaveLength(2);
    expect(screen.getAllByText("passed").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/artifacts\/api-server\/dist\/index\.mjs/)).toBeTruthy();
    expect(screen.getByText("ready")).toBeTruthy();
  });

  it("does not treat a completed outer execution envelope as installer READY", () => {
    renderOverlook(executionRun(null));

    expect(screen.getByText("NOT_READY — LIVE EVIDENCE REQUIRED")).toBeTruthy();
    expect(screen.queryByText("READY — LIVE EVIDENCE COMPLETE")).toBeNull();
    expect(screen.getAllByText("NOT_READY")).toHaveLength(2);
    expect(screen.queryByText(/artifacts\/api-server\/dist\/index\.mjs/)).toBeNull();
  });

  it("opens the OTComply evidence destination as an external website", () => {
    renderOverlook(executionRun(null));
    const link = screen.getByTestId("link-install-evidence-OTCOMPLY-BRIDGE");
    expect(link.getAttribute("href")).toBe("https://otcomply.com");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noreferrer");
  });
});