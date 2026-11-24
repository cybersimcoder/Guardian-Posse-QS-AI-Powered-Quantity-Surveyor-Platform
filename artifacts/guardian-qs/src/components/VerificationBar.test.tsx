import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { CompanyNav, NucleusOverview } from "@workspace/brand-tokens/company-nav";
import { ServicesOverview } from "@workspace/brand-tokens/services-overview";
import { VerificationBar } from "./VerificationBar";

vi.mock("wouter", () => ({ useLocation: () => ["/"] }));
afterEach(cleanup);

describe("company navigation", () => {
  it("exposes the same plain-language destinations from a QS workspace", () => {
    render(<VerificationBar />);
    const nav = within(screen.getByRole("navigation", { name: "Guardian Posse company" }));
    expect(nav.getAllByRole("link").map(link => link.textContent)).toEqual(["About", "Services", "Nucleus", "Evidence", "Trust"]);
    expect(nav.getByRole("link", { name: "Nucleus" }).getAttribute("href")).toBe(`${import.meta.env.BASE_URL}nucleus`);
    expect(nav.getByRole("link", { name: "Services" }).getAttribute("href")).toBe(`${import.meta.env.BASE_URL}services`);
  });

  it("keeps logo, active page and company links inside a prefixed artifact", () => {
    render(<CompanyNav base="/kojie-tools/" current="/nucleus" />);
    expect(screen.getByRole("link", { name: /back to start/ }).getAttribute("href")).toBe("/kojie-tools/");
    expect(screen.getByRole("link", { name: "Nucleus" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Evidence" }).getAttribute("href")).toBe("/kojie-tools/audit-trail");
  });

  it("describes forecasted services without presenting the forecast as credentials or pricing", () => {
    render(<ServicesOverview contactHref="/guardianposse-grid/contact" />);
    const text = screen.getByTestId("services-overview").textContent;
    for (const phrase of [/CCP/i, /CCA/i, /pre.assessment/i, /NIST 800/i, /FedRAMP/i, /penetration testing/i, /managed cloud/i, /compliance software/i, /do not submit CUI/i]) {
      expect(text).toMatch(phrase);
    }
    expect(text).not.toMatch(/profit & loss|\$\d|FedRAMP.authorized/i);
  });

  it("keeps lossless compression separate from a certification claim and links to the evaluation", () => {
    render(<NucleusOverview detailHref="/network-nucleus" integrityHref="/sovereign-wl-composer/nucleus-verigate" />);
    expect(screen.getByRole("heading", { name: "Move less data. Keep every byte." })).toBeTruthy();
    expect(screen.getByText(/does not certify a system/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /integrity evaluation/ }).getAttribute("href")).toBe("/sovereign-wl-composer/nucleus-verigate");
  });
});
