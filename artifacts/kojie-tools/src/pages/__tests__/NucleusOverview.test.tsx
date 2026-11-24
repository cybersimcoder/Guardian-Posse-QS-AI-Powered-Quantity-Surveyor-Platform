import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NucleusOverview } from "@workspace/brand-tokens/company-nav";

afterEach(cleanup);
describe("public Nucleus offer", () => {
  it("links to actual launch, inquiry, integrity and root-mounted data-path routes", () => {
    render(<NucleusOverview detailHref="/sovereign-wl-composer/launch" integrityHref="/sovereign-wl-composer/nucleus-verigate" />);
    expect(screen.getByRole("link", { name: /Open the Nucleus workspace/ }).getAttribute("href")).toBe("/sovereign-wl-composer/launch");
    expect(screen.getByRole("link", { name: /Discuss licensing/ }).getAttribute("href")).toBe("/guardianposse-grid/contact");
    expect(screen.getByRole("link", { name: /data-path tooling/ }).getAttribute("href")).toBe("/network-nucleus");
    expect(screen.getByRole("link", { name: /integrity evaluation/ }).getAttribute("href")).toBe("/sovereign-wl-composer/nucleus-verigate");
    expect(screen.getByText(/Node 20\+/)).toBeTruthy();
    expect(screen.getByText(/Full Codebook evaluation binds/)).toBeTruthy();
    expect(document.body.textContent).toMatch(/30 dB/);
    expect(document.body.textContent).toMatch(/not encryption/);
    expect(document.body.textContent).toMatch(/not signatures/);
    expect(document.body.textContent).toMatch(/Mac and Windows video are unavailable/);
    expect(document.body.textContent).toMatch(/negative savings/);
  });
});
