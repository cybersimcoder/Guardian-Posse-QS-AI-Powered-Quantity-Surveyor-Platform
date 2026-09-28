// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { BOUNDARIES, PHASES, simulateBoundary } from "./defenseCaseModel";
import DefenseCase from "./DefenseCase";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("defense case boundary honesty", () => {
  it("keeps every scenario synthetic, withheld, and explicitly unproven", () => {
    expect(BOUNDARIES).toHaveLength(5);
    for (const boundary of BOUNDARIES) {
      const result = simulateBoundary(boundary.id);
      expect(result.outcome).toBe("WITHHOLD");
      expect(result.fixture).toMatch(/\.invalid$/);
      expect(result.externalCalls).toBe(false);
      expect(result.incidentProof).toBe(false);
      expect(result.scope).toMatch(/no incident proof/);
      expect(result.chain.map(step => step.phase)).toEqual(PHASES);
      expect(result.chain[4].value).toMatch(/^No /);
    }
  });

  it("shows disclosures, navigable links, and only reveals a result after six local steps", () => {
    render(<DefenseCase />);
    expect(screen.getByText(/external facts and timeline have not been independently validated/i)).toBeTruthy();
    expect(screen.getByTestId("link-defense-back-fleet").getAttribute("href")).toBe("/pi-fleet");
    expect(screen.queryByTestId("link-defense-loot-viewer")).toBeNull();
    expect(screen.getByText(/SharkJack, WiFi Pineapple, and LAN Turtle use legacy SCP paths with host verification disabled/)).toBeTruthy();
    expect(screen.getByText(/browser cannot read Pi-local/)).toBeTruthy();
    expect(screen.getByText(/Those files are separate from owner-bound signed Pi2 evidence/)).toBeTruthy();
    expect((screen.getByTestId("button-download-simulation") as HTMLButtonElement).disabled).toBe(true);
    for (let i = 0; i < PHASES.length; i++) fireEvent.click(screen.getByTestId("button-advance-simulation"));
    expect(screen.getByTestId("status-simulation-outcome").textContent).toMatch(/WITHHOLD \/ simulated decision/);
    expect((screen.getByTestId("button-download-simulation") as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId("button-boundary-relay"));
    expect(screen.getByTestId("text-selected-boundary").textContent).toMatch(/relay/);
    expect((screen.getByTestId("button-download-simulation") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("text-step-1").textContent).toBe("Awaiting local step");
  });

  it("is reachable from the fleet and registered as an exact app route", () => {
    const app = readFileSync("src/App.tsx", "utf8");
    const fleet = readFileSync("src/pages/PiFleetDashboard.tsx", "utf8");
    expect(app).toContain('<Route path="/pi-fleet/defense-case" component={DefenseCase} />');
    expect(fleet).toContain('<Link href="/pi-fleet/defense-case" data-testid="link-defense-case"');
  });
});