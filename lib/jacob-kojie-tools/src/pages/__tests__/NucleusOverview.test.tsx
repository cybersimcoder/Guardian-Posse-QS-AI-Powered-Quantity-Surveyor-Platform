import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CompanyNav, NucleusOverview } from "@workspace/brand-tokens/company-nav";

afterEach(cleanup);
describe("public Nucleus offer", () => {
  it("brands the existing nav route and keeps its accessible identity in compact form", () => {
    const { rerender } = render(<CompanyNav base="/kojie-tools" current="/nucleus" />);
    const link = screen.getByRole("link", { name: "Nucleus · Data Centers" });
    expect(link.getAttribute("href")).toBe("/kojie-tools/nucleus");
    expect(link.getAttribute("aria-current")).toBe("page");
    rerender(<CompanyNav base="" compact current="/nucleus" />);
    expect(screen.getByRole("link", { name: "Nucleus · Data Centers" }).getAttribute("href")).toBe("/nucleus");
  });
  it("features the selected Grid testbed without claiming a live customer feed", () => {
    const { container } = render(<NucleusOverview detailHref="/sovereign-wl-composer/launch" integrityHref="/sovereign-wl-composer/nucleus-verigate" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Move less data. Keep every byte.");
    expect(screen.getByText("Nucleus for Data Centers")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Open the interactive testbed/ }).getAttribute("href")).toBe("/guardianposse-grid/pcm-testbed");
    expect(screen.getByTestId("nucleus-testbed-feature").textContent).toMatch(/Test fixtures and simulated state—not a live customer-data feed or an NC2 file benchmark/);
    expect(container.querySelector("details")?.open).toBe(false);
    expect([...container.querySelectorAll("p")].every(p => p.closest("details"))).toBe(true);
    const inquiry = screen.getByRole("link", { name: "Request a workload evaluation" }).getAttribute("href")!;
    expect(inquiry).toMatch(/^mailto:kojie@guardianposse.com\?/);
    const params = new URLSearchParams(inquiry.split("?")[1]);
    expect(params.get("subject")).toBe("Nucleus for Data Centers workload evaluation");
    expect(params.get("body")).toContain("do not include CUI");
    expect(container.querySelector('[data-testid="link-technical-spec"]')?.getAttribute("href")).toBe("#nucleus-spec");
    expect(document.getElementById("nucleus-spec")).toBeTruthy();
    expect(screen.getAllByText("Not yet measured")).toHaveLength(6);
    expect(screen.getByTestId("metric-delivered-bytes").textContent).toMatch(/decoder.*Codebook/);
    expect(screen.getByTestId("metric-effective-rate").textContent).toMatch(/not codec-only throughput/);
    expect(document.body.textContent).toMatch(/Scope.*Baseline.*Review.*Proposal/s);
    expect(document.body.textContent).toContain("may or may not require updates / revision as operational data arrives");
  });
  it("links to actual launch, inquiry, integrity and root-mounted data-path routes", () => {
    render(<NucleusOverview detailHref="/sovereign-wl-composer/launch" integrityHref="/sovereign-wl-composer/nucleus-verigate" />);
    expect(screen.getByRole("link", { name: /Open the Nucleus workspace/ }).getAttribute("href")).toBe("/sovereign-wl-composer/launch");
    expect(screen.getByRole("link", { name: /Discuss licensing/ }).getAttribute("href")).toBe("/guardianposse-grid/contact");
    expect(document.querySelector('a[href="/network-nucleus"]')).toBeTruthy();
    expect(screen.getByRole("link", { name: /integrity evaluation/ }).getAttribute("href")).toBe("/sovereign-wl-composer/nucleus-verigate");
    expect(screen.getAllByText(/Node 20\+/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Full Codebook evaluation binds/)).toBeTruthy();
    expect(document.body.textContent).toMatch(/30 dB/);
    expect(document.body.textContent).toMatch(/not encryption/);
    expect(document.body.textContent).toMatch(/not signatures/);
    expect(document.body.textContent).toMatch(/Mac and Windows video are unavailable/);
    expect(document.body.textContent).toMatch(/negative savings/);
  });
});
