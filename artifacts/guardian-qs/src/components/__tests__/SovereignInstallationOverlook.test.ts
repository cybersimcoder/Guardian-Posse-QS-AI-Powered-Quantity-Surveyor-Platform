import { describe, expect, it } from "vitest";
import { evaluateInstallationReadiness } from "../SovereignInstallationOverlook";

describe("evaluateInstallationReadiness", () => {
  const selected = ["calculator-runtime", "evidence-tracking"];

  it("fails closed for default/setup evidence", () => {
    expect(evaluateInstallationReadiness(undefined, selected, [])).toBe(false);
  });

  it("does not accept a READY receipt when a selected component has no probe", () => {
    expect(evaluateInstallationReadiness("READY", selected, [
      { componentId: "calculator-runtime", ready: true, live: true },
    ])).toBe(false);
  });

  it("does not accept a false component probe", () => {
    expect(evaluateInstallationReadiness("READY", selected, [
      { componentId: "calculator-runtime", ready: true, live: true },
      { componentId: "evidence-tracking", ready: false },
    ])).toBe(false);
  });

  it("accepts only a READY receipt with a distinct successful probe per selected component", () => {
    expect(evaluateInstallationReadiness("READY", selected, [
      { componentId: "calculator-runtime", ready: true, live: true },
      { componentId: "evidence-tracking", ready: true, live: true },
      { componentId: "runtime-activation", ready: true, live: true },
    ])).toBe(true);
  });

  it("requires exact selected component IDs rather than accepting unrelated evidence", () => {
    expect(evaluateInstallationReadiness("READY", selected, [
      { componentId: "calculator-runtime", ready: true, live: true },
      { componentId: "another-component", ready: true, live: true },
    ])).toBe(false);
  });

  it("keeps a non-READY receipt not ready even when all selected probes are successful", () => {
    expect(evaluateInstallationReadiness("NOT_READY", selected, [
      { componentId: "calculator-runtime", ready: true, live: true },
      { componentId: "evidence-tracking", ready: true, live: true },
    ])).toBe(false);
  });
});