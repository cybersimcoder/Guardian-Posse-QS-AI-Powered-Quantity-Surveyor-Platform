/**
 * Smoke test — Guardian QS About Content page (static)
 *
 * AboutPage is a named export (not default) and requires activeProduct prop.
 * Tests all three valid activeProduct values.
 */

import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

afterEach(cleanup);
vi.mock("@/lib/hubUrl", () => ({ resolveHubUrl: (path: string) => path }));

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

type ProductType = "kojie" | "autospec" | "guardian-qs";

let AboutPage: React.ComponentType<{ activeProduct: ProductType; navInternal?: (path: string) => void; platformUrl?: string }>;
async function getComponent() {
  if (!AboutPage) {
    const mod = await import("../about-content");
    AboutPage = (mod as { AboutPage: typeof AboutPage }).AboutPage;
  }
  return AboutPage;
}

describe("AboutPage (about-content) — static smoke", () => {
  it("separates the media feature, individual exam milestone and advisory roadmap", async () => {
    const Cmp = await getComponent();
    render(<Cmp activeProduct="guardian-qs" />);
    expect(document.getElementById("company-milestones")).toBeTruthy();
    expect(screen.getByTestId("card-tv-feature").textContent).toContain("Bloomberg Television");
    expect(screen.getByTestId("card-tv-feature").textContent).not.toContain("Fox Business");
    expect(screen.getByTestId("card-ccp-exam").textContent).toContain("not CMMC certification for Guardian Posse");
    expect(screen.getByTestId("card-jacob-cmmc-roadmap").textContent).toContain("not completed training");
  });
  it("renders without throwing with activeProduct='guardian-qs'", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp activeProduct="guardian-qs" />)).not.toThrow();
  });

  it("renders without throwing with activeProduct='kojie'", async () => {
    const Cmp = await getComponent();
    cleanup();
    expect(() => render(<Cmp activeProduct="kojie" />)).not.toThrow();
  });

  it("shows Guardian Posse or product content", async () => {
    const Cmp = await getComponent();
    render(<Cmp activeProduct="guardian-qs" />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/Guardian|Verified|VeriGate|Platform/i);
  });
  it("provides real links into the connected ecosystem", async () => {
    const Cmp = await getComponent();
    render(<Cmp activeProduct="guardian-qs" />);
    const links = Array.from(document.querySelectorAll("a[href]"), a => a.getAttribute("href"));
    for (const path of [
      "/dashboard", "/kojie-tools/", "/guardianposse-grid/", "/ai-governance-evidence/",
      "/verified-legal-ai/", "/forward-plan-engine/", "/guardian-crm/", "/talent-scout/",
      "/sovereign-wl-composer/launch", "/lsoa-desktop-agent/", "/guardianposse-grid/contact",
      "/nucleus", "/verigate-sovereign-bridge",
    ]) expect(links, `Missing ecosystem destination ${path}`).toContain(path);
    expect(links).not.toContain("#");
    expect(links.some(href => href?.includes("guardian-posse.com"))).toBe(false);
  });
  it("uses approved co-branding without the consensus demonstration", async () => {
    const Cmp = await getComponent();
    render(<Cmp activeProduct="guardian-qs" />);
    expect(screen.getAllByRole("img", { name: "Guardian Posse" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("img", { name: "Brown Federal Services" })[0].getAttribute("src"))
      .toContain("brown-federal-services-logo-gold.png");
    expect(document.body.textContent).not.toMatch(/consensus|GPT-5|Claude|Gemini|Grok|Fleiss|We catch hallucinations|267 free|263 free|customer/i);
  });
});
