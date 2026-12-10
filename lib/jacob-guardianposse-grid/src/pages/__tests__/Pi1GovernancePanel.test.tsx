import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Pi1GovernancePanel } from "../Pi1GovernancePanel";
import type { SignedFleet, SignedFleetNode } from "../signedFleet";

afterEach(cleanup);

const freshTime = () => new Date().toISOString();

function fleetNode(overrides: Partial<SignedFleetNode> = {}): SignedFleetNode {
  const timestamp = freshTime();
  return {
    nodeId: "pi1-sovereign",
    role: "sovereign",
    keyId: "key-pi1-1234",
    lastVerifiedAt: timestamp,
    lastReceivedAt: timestamp,
    lastIssuedAt: timestamp,
    receiptHash: "a".repeat(64),
    epochSeq: 8,
    payload: null,
    status: "online",
    ...overrides,
  };
}

function fleet(nodes: SignedFleetNode[]): SignedFleet {
  return { nodes, freshnessSeconds: 150, capturedAt: freshTime() };
}

function show(nodes: SignedFleetNode[], props: Partial<React.ComponentProps<typeof Pi1GovernancePanel>> = {}) {
  return render(
    <Pi1GovernancePanel
      fleet={fleet(nodes)}
      identities={[{ nodeId: "pi1-sovereign", role: "sovereign", lastVerifiedAt: freshTime() }]}
      loading={false}
      error={null}
      identityError={null}
      {...props}
    />,
  );
}

describe("Pi 1 governance visibility", () => {
  it("shows unavailable receipt, identity, and chain stages when no signed receipt exists", () => {
    show([fleetNode({
      role: null,
      keyId: null,
      lastVerifiedAt: null,
      lastReceivedAt: null,
      lastIssuedAt: null,
      receiptHash: null,
      epochSeq: null,
      status: "enrolled",
    })], { identities: [] });

    expect(screen.getByText("Unavailable · no verified sovereign-role receipt")).toBeTruthy();
    expect(screen.getByText("No receipt visible")).toBeTruthy();
    expect(screen.getByText("No decision record is exposed by this telemetry API.")).toBeTruthy();
  });

  it("marks a real old verified receipt stale without claiming current presence", () => {
    const stale = new Date(Date.now() - 10 * 60_000).toISOString();
    show([fleetNode({
      lastVerifiedAt: stale,
      lastReceivedAt: stale,
      lastIssuedAt: stale,
      status: "stale",
    })]);

    expect(screen.getByText("Stale receipt")).toBeTruthy();
    expect(screen.getByText("Stale / not currently online")).toBeTruthy();
    expect(screen.getByText("Accepted by Hub")).toBeTruthy();
  });

  it("shows fresh receipt, matched signing identity, chain acceptance, and dashboard visibility", () => {
    show([fleetNode()]);

    expect(screen.getByText("Fresh receipt")).toBeTruthy();
    expect(screen.getByText("Enrolled key · device-reported sovereign role")).toBeTruthy();
    expect(screen.getByText(/Hub-reported receipt key ID.*Pi 1 assignment not operator-verified/)).toBeTruthy();
    expect(screen.getByText("Hub-accepted verified chain receipt")).toBeTruthy();
    expect(screen.getByText("Visible in this owner-scoped dashboard")).toBeTruthy();
    expect(screen.getByText("No decision record is exposed by this telemetry API.")).toBeTruthy();
    expect(screen.getByText("No policy evaluation record is exposed by this telemetry API.")).toBeTruthy();
    expect(screen.getByText("No human approval record is exposed by this telemetry API.")).toBeTruthy();
    expect(screen.getByText("No governed action or outcome record is exposed by this telemetry API.")).toBeTruthy();
  });

  it("shows API errors as unavailable rather than an empty healthy result", () => {
    show([fleetNode()], { error: new Error("Signed fleet unavailable (HTTP 503)") });

    expect(screen.getByRole("alert").textContent).toContain("Signed fleet unavailable (HTTP 503)");
    expect(screen.getByText("No decision record is exposed by this telemetry API.")).toBeTruthy();
  });

  it("does not claim identity or chain status when the signed identity read fails", () => {
    show([fleetNode()], { identityError: new Error("Signed identity registry unavailable") });

    expect(screen.getByRole("alert").textContent).toContain("Signed identity registry unavailable");
    expect(screen.getAllByText("Unavailable · API read failed").length).toBeGreaterThan(1);
    expect(screen.queryByText("Enrolled key · device-reported sovereign role")).toBeNull();
  });

  it("isolates Pi 1 and excludes Pi 2 even if it has a misleading sovereign hint", () => {
    show([
      fleetNode(),
      fleetNode({
        nodeId: "pi2-pentesting",
        role: "pentest",
        keyId: "key-pi2-1234",
        receiptHash: "b".repeat(64),
      }),
      fleetNode({
        nodeId: "custom-pentest-node",
        role: "sovereign",
        keyId: "key-pi2-misreported",
      }),
    ]);

    const rows = screen.getAllByTestId("pi1-governance-node");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain("pi1-sovereign");
    expect(rows[0]?.textContent).not.toContain("pi2-pentesting");
    expect(rows[0]?.textContent).not.toContain("custom-pentest-node");
  });

  it("does not infer a Pi 1 identity from a suggestive node name", () => {
    show([fleetNode({ nodeId: "pi1-guess", role: null })], { identities: [] });
    expect(screen.queryByTestId("pi1-governance-node")).toBeNull();
    expect(screen.getByText(/A node name alone cannot identify Pi 1/)).toBeTruthy();
  });
});