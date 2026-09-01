import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import CmmcEvidence from "../CmmcEvidence";

afterEach(cleanup);

describe("CmmcEvidence relocation", () => {
  it("identifies AI Governance Evidence as the CMMC system of record", () => {
    render(<CmmcEvidence />);

    expect(
      screen.getByRole("heading", { name: /CMMC Level 2 evidence has moved/i }),
    ).toBeTruthy();
    expect(document.body.textContent).toContain(
      "AI Governance Evidence is now the system of record",
    );
  });

  it("preserves a direct destination for legacy bookmarks", () => {
    render(<CmmcEvidence />);

    const link = screen.getByRole("link", {
      name: /Open the CMMC L2 Evidence Workspace/i,
    }) as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/ai-governance-evidence/cmmc-l2");
  });

  it("does not retain the duplicate collection controls", () => {
    render(<CmmcEvidence />);

    expect(screen.queryByLabelText("Choose evidence file")).toBeNull();
    expect(screen.queryByRole("button", { name: /collect live host/i })).toBeNull();
  });
});