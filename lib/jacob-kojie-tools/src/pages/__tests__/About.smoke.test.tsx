/**
 * Smoke test — Kojie Tools About page
 */
import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import { TEAM } from "../../../../jacob-guardianposse-grid/src/data/team";

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!window.ResizeObserver)
    (window as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("kojie-tools About — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../About");
    expect(() => render(<C />)).not.toThrow();
  });
  it("does not show a runtime-error overlay", async () => {
    const { default: C } = await import("../About");
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
  it("shows the approved co-brand and all four recorded human profiles", async () => {
    const { default: C } = await import("../About");
    render(<C />);
    expect(screen.getByRole("img", { name: "Guardian Posse" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Brown Federal Services" }).getAttribute("src"))
      .toContain("brown-federal-services-logo-gold.png");
    const humans = ["james-collins", "travis-taylor", "jeremy-millen", "greg-hyatt"];
    for (const id of humans) {
      const member = TEAM.find(person => person.id === id);
      expect(member).toBeDefined();
      expect(document.body.textContent).toContain(member!.name);
      expect(within(screen.getByTestId(`card-team-${id}`)).getByText(
        `Profile basis: ${member!.basis === "resume" ? "Resume" : "Self-reported"}`,
      )).toBeTruthy();
    }
  });
  it("describes service scope without exposing financials or inventing assurances", async () => {
    const { default: C } = await import("../About");
    render(<C />);
    const copy = document.body.textContent ?? "";
    for (const term of [/CMMC/i, /NIST/i, /FedRAMP/i, /penetration/i, /cloud/i, /software/i]) {
      expect(copy).toMatch(term);
    }
    expect(copy).not.toMatch(/\$[\d,]|Profit\s*&\s*Loss|Walmart|KMK Law|Discovery Media/i);
    expect(copy).not.toMatch(/every answer math-gated|audit-ready by construction|267 free|We catch hallucinations|customer/i);
    expect(document.querySelector('a[href*="attached_assets"], a[href*="Profit_and_Loss"]')).toBeNull();
  });
  it("links to the existing platform destinations rather than dead controls", async () => {
    const { default: C } = await import("../About");
    render(<C />);
    const hrefs = Array.from(document.querySelectorAll("a[href]"), a => a.getAttribute("href"));
    for (const destination of ["/dashboard", "/guardianposse-grid/team", "/sovereign-wl-composer/launch"]) {
      expect(hrefs).toContain(destination);
    }
    expect(hrefs).not.toContain("#");
    expect(hrefs.some(href => href?.includes("guardian-posse.com"))).toBe(false);
  });
  it("opens calculator references using the supplied in-app navigation", async () => {
    const { AboutPage } = await import("../About");
    const navigate = vi.fn();
    render(<AboutPage activeProduct="kojie" navInternal={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: /Regulations Library/ }));
    expect(navigate).toHaveBeenLastCalledWith("/regulations-library");
    fireEvent.click(screen.getByRole("button", { name: /Math Verification/ }));
    expect(navigate).toHaveBeenLastCalledWith("/math-verification");
    fireEvent.click(screen.getByRole("button", { name: /Audit Trail/ }));
    expect(navigate).toHaveBeenLastCalledWith("/audit-trail");
  });
});
