import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { fireEvent, render, cleanup, screen, within } from "@testing-library/react";
import { AdvisoryServices, ServicesOverview } from "@workspace/brand-tokens/services-overview";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../Services"); Cmp = m.default; }
  return Cmp;
}

describe("Services — smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("does not show a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
  it("hands off evidence actions to the canonical package UI without generating packages on render", async () => {
    const C = await load();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<C />);
    fireEvent.click(screen.getByText("Guardian QS Platform"));
    const links = screen.getAllByRole("link", { name: /Open authenticated snapshots/ });
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]?.getAttribute("href")).toBe("/ai-governance-evidence/packages");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("shows the same proposed human advisory scopes in the legacy catalogue", async () => {
    const C = await load();
    render(<C />);
    const advisory = screen.getByRole("region", { name: "Security management and IT risk advisory" });
    expect(within(advisory).getAllByRole("listitem")).toHaveLength(4);
    expect(within(advisory).getByTestId("link-advisory-inquiry").getAttribute("href"))
      .toBe("/guardianposse-grid/contact");
    expect(screen.queryByText(/15 services.*live/i)).toBeNull();
    fireEvent.click(screen.getByText("BFS AI Services"));
    expect(screen.getByRole("link", { name: /Visit Brown Federal Services/ }).getAttribute("href"))
      .toBe("https://brownfederalservices.com");
  });
});

describe("Current public Services overview — human advisory", () => {
  function renderOverview() {
    return render(<ServicesOverview contactHref="/guardianposse-grid/contact" softwareHref="/products" />);
  }

  it("preserves detailed advisory scope outside the concise public overview", () => {
    render(<AdvisoryServices contactHref="/guardianposse-grid/contact" />);
    const region = screen.getByRole("region", { name: "Security management and IT risk advisory" });
    const copy = region.textContent!;
    expect(copy).toContain("Proposed scopes · Capacity unconfirmed");
    expect(copy).toContain("Proposed delivery lead: Travis A. Taylor");
    expect(copy).toContain("subject to his acceptance and availability");
    expect(copy).toContain("CISM (Certified Information Security Manager)");
    expect(copy).toContain("CRISC (Certified in Risk and Information Systems Control)");
    expect(copy).toContain("résumé-backed");
    expect(copy).toContain("Current issuer status has not been independently verified");
    expect(copy).toContain("not certifications held by Guardian Posse or its AI agents");
    expect(copy).not.toMatch(/CISSM|\$\d|guaranteed profit|book now/i);
    expect(within(region).getByRole("link", { name: "CISM description" }).getAttribute("href"))
      .toBe("https://www.isaca.org/credentialing/cism");
    expect(within(region).getByRole("link", { name: "CRISC description" }).getAttribute("href"))
      .toBe("https://www.isaca.org/credentialing/crisc");
  });

  it("defines customer inputs, deliverables, and exclusions for every scope", () => {
    render(<AdvisoryServices contactHref="/guardianposse-grid/contact" />);
    const region = screen.getByRole("region", { name: "Security management and IT risk advisory" });
    const items = within(region).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    for (const item of items) {
      for (const label of ["Scope:", "Customer inputs:", "Deliverables:", "Exclusions:"]) {
        expect(within(item).getByText(label)).toBeTruthy();
      }
    }
    for (const name of [
      "IT risk assessment and risk register", "Security-program and control-design review",
      "Third-party risk review", "Governance and incident-readiness workshop",
    ]) expect(within(region).getByRole("heading", { name })).toBeTruthy();
    expect(region.textContent).toContain("customer retains risk acceptance");
    expect(region.textContent).toContain("human lead reviews and owns");
    expect(region.textContent).toContain("CISM and CRISC do not grant C3PAO or CMMC assessor authority");
    expect(region.textContent).toContain("penetration-test permission");
    expect(region.textContent).toContain("Do not send CUI");
  });

  it("lists services only, retains proposed availability and preserves contact and software links", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderOverview();
    const region = screen.getByRole("region", { name: "Security management and IT risk advisory" });
    expect(region.textContent).toContain("Proposed services · Availability on request");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Professional Services");
    expect(screen.getAllByRole("listitem")).toHaveLength(14);
    for (const item of screen.getAllByRole("listitem")) {
      expect(within(item).getAllByRole("heading")).toHaveLength(1);
      expect(item.querySelector("p")).toBeNull();
    }
    const overview = screen.getByTestId("services-overview");
    expect(overview.querySelectorAll("p:not(.gps-kicker)")).toHaveLength(0);
    expect(screen.getByTestId("link-services-contact").getAttribute("href")).toBe("/guardianposse-grid/contact");
    expect(screen.getByTestId("link-services-contact-close").getAttribute("href")).toBe("/guardianposse-grid/contact");
    expect(screen.getByTestId("link-services-software").getAttribute("href")).toBe("/products");
    for (const name of ["CMMC consulting (CCP)", "FedRAMP preparation", "Authorized penetration testing", "Custom apps and calculators"]) {
      expect(screen.getByRole("heading", { name })).toBeTruthy();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
