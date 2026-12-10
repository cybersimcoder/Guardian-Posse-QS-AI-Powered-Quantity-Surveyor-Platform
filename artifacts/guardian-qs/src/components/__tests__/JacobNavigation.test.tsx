// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { JacobWorkspaceShell } from "@workspace/jacob-shell";
import { canonicalHref } from "@workspace/jacob-shell/areas";
import JacobTools from "@/pages/JacobTools";
vi.mock("@workspace/brand-tokens/JacobIdentity", () => ({
  JacobIdentity: () => <span aria-label="Jacob character" />,
}));
afterEach(cleanup);
function mount(children?: React.ReactNode, onSignOut = vi.fn(), base = "") {
  const loc = memoryLocation({ path: `${base}/jacob`, record: true });
  render(<Router hook={loc.hook} base={base}>
    <JacobWorkspaceShell accountLabel="fixture operator" onSignOut={onSignOut}>
      {children ?? <p>Workspace content</p>}
    </JacobWorkspaceShell>
  </Router>);
  return { onSignOut, loc };
}
describe("Jacob's concise navigation", () => {
  it.each(["", "/installed"])("offers one top-level desktop download and closes its drawer under '%s'", base => {
    const { loc } = mount(undefined, vi.fn(), base);
    fireEvent.click(screen.getByTestId("button-jacob-menu"));
    const links = screen.getAllByRole("link", { name: "Jacob Desktop Download" });
    expect(links).toHaveLength(1);
    expect(links[0].closest(".jws-menu__panel")).toBeNull();
    expect(links[0].getAttribute("href")).toBe(`${base}/lsoa-desktop-agent/`);
    expect(links[0].getAttribute("title")).toContain("bootstrap");
    fireEvent.click(links[0]);
    expect(loc.history?.at(-1)).toBe(`${base}/lsoa-desktop-agent/`);
    expect(screen.getByTestId("jacob-shell").getAttribute("data-drawer")).toBe("closed");
  });
  it("offers the sandbox directly without opening an Engineering submenu", () => {
    mount();
    const link = screen.getByRole("link", { name: "Air Monitoring Sandbox" });
    expect(link.getAttribute("href")).toBe("/air-monitoring-sandbox");
    expect(link.getAttribute("title")).toContain("Nuclear");
    expect(link.closest(".jws-menu__panel")).toBeNull();
    expect(link.tabIndex).toBe(0);
  });
  it.each(["", "/installed"])("closes the mobile drawer and navigates to the sandbox under base '%s'", base => {
    const { loc } = mount(undefined, vi.fn(), base);
    fireEvent.click(screen.getByTestId("button-jacob-menu"));
    const link = screen.getByRole("link", { name: "Air Monitoring Sandbox" });
    expect(link.getAttribute("href")).toBe(`${base}/air-monitoring-sandbox`);
    fireEvent.click(link);
    expect(loc.history?.at(-1)).toBe(`${base}/air-monitoring-sandbox`);
    expect(screen.getByTestId("jacob-shell").getAttribute("data-drawer")).toBe("closed");
    expect(link.getAttribute("aria-current")).toBe("page");
  });
  it("renders no duplicate destinations including home and tool shortcuts", () => {
    mount();
    const destinations = Array.from(screen.getByTestId("jacob-shell").querySelectorAll<HTMLAnchorElement>("header a"))
      .filter(a => !a.getAttribute("href")?.startsWith("#"))
      .map(a => canonicalHref(a.getAttribute("href")!));
    expect(destinations.length).toBeGreaterThan(5);
    expect(new Set(destinations).size).toBe(destinations.length);
  });
  it("opens one menu at a time and restores keyboard focus on Escape", () => {
    mount();
    const start = screen.getByTestId("button-area-workspace");
    const engineering = screen.getByTestId("button-area-engineering");
    expect(screen.queryByRole("button", { name: "Engineering catalogue" })).toBeNull();
    fireEvent.click(start);
    expect(start.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(engineering);
    expect(start.getAttribute("aria-expanded")).toBe("false");
    expect(engineering.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(engineering.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(engineering);
  });
  it("preserves sign-out and a closable mobile drawer", () => {
    const { onSignOut } = mount();
    fireEvent.click(screen.getByTestId("button-jacob-sign-out"));
    expect(onSignOut).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByTestId("button-jacob-menu"));
    expect(screen.getByTestId("jacob-shell").getAttribute("data-drawer")).toBe("open");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByTestId("jacob-shell").getAttribute("data-drawer")).toBe("closed");
  });
  it("filters the tool catalogue and removes the duplicate original menu", () => {
    mount(<JacobTools />);
    const catalogue = screen.getByTestId("jacob-tool-catalogue");
    expect(catalogue.querySelector('[value="guardian-crm"]')).toBeNull();
    expect(catalogue.querySelector('[value="kojie-talent-scout"]')).toBeNull();
    expect(catalogue.querySelector('[value="verified-legal-ai"]')).toBeNull();
    expect(catalogue.querySelector('[value="kojie-tools"]')).not.toBeNull();
    expect(screen.queryByText("Original Hub menus and controls")).toBeNull();
    fireEvent.change(screen.getByTestId("input-jacob-tool-search"), { target: { value: "marssim" } });
    expect(catalogue.querySelector('a[href*="marssim"]')).not.toBeNull();
    expect(Array.from(catalogue.querySelectorAll("a")).every(a =>
      !/guardian-crm|talent-scout|verified-legal-ai/.test(a.getAttribute("href") ?? ""))).toBe(true);
  });
});
