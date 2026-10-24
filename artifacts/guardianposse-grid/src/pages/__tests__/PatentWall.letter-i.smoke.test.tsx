import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

if (!window.IntersectionObserver)
  (window as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };

afterEach(cleanup);

describe("PatentWall Letter I presentation", () => {
  it("shows the preparation status, governed roles, disclosures, and verified product routes", async () => {
    const { default: PatentWall } = await import("../PatentWall");
    render(React.createElement(PatentWall));

    expect(screen.getByTestId("status-letter-i").textContent).toBe("Patent application in preparation");
    expect(screen.getByTestId("text-letter-i-value").textContent).toBe(
      "See the risk. Prove the control. Govern the AI. Install the guardrails. Keep checking.",
    );
    expect(screen.getAllByTestId(/^card-letter-i-stage-/)).toHaveLength(5);
    expect(screen.getAllByTestId(/^text-letter-i-agent-/)).toHaveLength(12);
    expect(screen.getByText(/not a certification/i)).toBeTruthy();
    expect(screen.getByText(/No license, ownership, endorsement, partnership/i)).toBeTruthy();
    expect(screen.getByText(/Standards references do not imply certification, exclusivity/i)).toBeTruthy();

    const publicPortfolioText = document.body.textContent ?? "";
    [
      "no direct prior art competitors",
      "competitor cannot replicate",
      "without licensing the wall",
      "cannot be designed around",
      "harder to design around",
      "independently patented",
      "all filed",
      "patent pending",
      "clean ip",
    ].forEach((prohibitedPhrase) => {
      expect(publicPortfolioText.toLowerCase()).not.toContain(prohibitedPhrase);
    });

    expect(screen.getByTestId("link-letter-i-cmmc-readiness").getAttribute("href")).toBe("/cmmc");
    expect(screen.getByTestId("link-letter-i-ai-governor").getAttribute("href")).toBe("/ai-governor");
    expect(screen.getByTestId("link-letter-i-otcomply-bridge").getAttribute("href")).toBe("/nucleus-otcomply-bridge");
    expect(screen.getByTestId("link-letter-i-pi-fleet").getAttribute("href")).toBe("/pi-fleet");
    expect(screen.getByTestId("link-letter-i-package-installer").getAttribute("href")).toBe("/installer-pi");
  });
});