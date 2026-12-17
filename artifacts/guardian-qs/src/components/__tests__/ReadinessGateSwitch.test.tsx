import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ReadinessGateSwitch, type ReadinessGateStep } from "../ReadinessGateSwitch";

afterEach(cleanup);

const SAMPLE_GATES: readonly ReadinessGateStep[] = [
  {
    id: "key-enrolled",
    label: "Device key enrolled",
    requirement: "Enroll Ed25519 public key.",
    evidenceSource: "GET /api/telemetry/signed-fleet/mine → nodes[].keyId",
    fieldKey: "enrolledKeyId",
    unmetValue: null,
    metValue: "ed25519-demo-k1",
  },
  {
    id: "fresh-receipt",
    label: "Fresh signed receipt",
    requirement: "Receipt observed inside freshness window.",
    evidenceSource: "GET /api/telemetry/signed-fleet/mine → receiptHash",
    fieldKey: "recentSignedReceipt",
    unmetValue: false,
    metValue: true,
  },
];

describe("ReadinessGateSwitch", () => {
  it("defaults to fail-closed live posture with no button role and no walkthrough panel", () => {
    render(
      <ReadinessGateSwitch
        id="test-verify"
        kind="NOT_VERIFIED"
        subject="Pi signing qualification"
        gates={SAMPLE_GATES}
      />,
    );
    expect(screen.getByTestId("gate-switch-test-verify-live-note").textContent).toContain("fail-closed live posture");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByTestId("gate-switch-test-verify-panel")).toBeNull();
  });

  it("walks through NOT_VERIFIED → PARTIAL → SIMULATED VERIFIED while preserving livePosture", () => {
    render(
      <ReadinessGateSwitch
        id="test-verify"
        kind="NOT_VERIFIED"
        subject="Pi signing qualification"
        gates={SAMPLE_GATES}
      />,
    );

    const toggle = screen.getByTestId("gate-switch-test-verify-toggle");
    fireEvent.click(toggle);
    expect(screen.getByTestId("gate-switch-test-verify-status").textContent).toContain("NOT_VERIFIED · 0/2 gates");

    fireEvent.click(screen.getByTestId("gate-switch-test-verify-gate-key-enrolled"));
    expect(screen.getByTestId("gate-switch-test-verify-status").textContent).toContain("PARTIAL · 1/2 gates");
    let payload = JSON.parse(screen.getByTestId("gate-switch-test-verify-payload").textContent || "{}");
    expect(payload.livePosture).toBe("NOT_VERIFIED");
    expect(payload.simulatedStatus).toBe("PARTIAL");
    expect(payload.evidence.enrolledKeyId).toBe("ed25519-demo-k1");
    expect(payload.evidence.recentSignedReceipt).toBe(false);

    const satisfyAll = screen.getByTestId("gate-switch-test-verify-satisfy-all");
    fireEvent.click(satisfyAll);
    expect(screen.getByTestId("gate-switch-test-verify-status").textContent).toContain(
      "SIMULATED VERIFIED · synthetic only (live remains NOT_VERIFIED)",
    );
    payload = JSON.parse(screen.getByTestId("gate-switch-test-verify-payload").textContent || "{}");
    expect(payload.livePosture).toBe("NOT_VERIFIED");
    expect(payload.simulatedStatus).toBe("SIMULATED_VERIFIED");
    expect(payload.missingGates).toEqual([]);

    fireEvent.click(satisfyAll);
    expect(screen.getByTestId("gate-switch-test-verify-status").textContent).toContain("NOT_VERIFIED · 0/2 gates");

    fireEvent.click(toggle);
    expect(screen.queryByTestId("gate-switch-test-verify-panel")).toBeNull();
  });
});
