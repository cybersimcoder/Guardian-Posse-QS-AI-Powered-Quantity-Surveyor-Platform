import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { VerificationBar } from "./VerificationBar";

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("wouter", () => ({ useLocation: () => ["/", navigate] }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("compact evidence navigation", () => {
  it("keeps PCM Chain, Trust, Nucleus and About without verified-AI/math promotion", () => {
    render(<VerificationBar />);
    expect(screen.getByTestId("link-audit-chain").getAttribute("href")).toBe("/kojie-tools/audit-trail");
    expect(screen.getByTestId("link-audit-chain").textContent).toContain("PCM Chain");
    expect(screen.getByTestId("link-trust").getAttribute("href")).toBe("/trust");
    expect(screen.queryByTestId("link-math-layer")).toBeNull();
    expect(screen.queryByText("VERIFIED AI")).toBeNull();
    fireEvent.click(screen.getByTestId("link-nucleus"));
    expect(navigate).toHaveBeenCalledWith("/nucleus-codec-attestation");
    fireEvent.click(screen.getByTestId("link-about"));
    expect(navigate).toHaveBeenCalledWith("/about");
  });
});
