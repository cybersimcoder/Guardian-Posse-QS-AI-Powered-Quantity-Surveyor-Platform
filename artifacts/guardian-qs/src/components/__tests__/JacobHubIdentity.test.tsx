// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Router } from "wouter";
import { JacobHubIdentity } from "../JacobHubIdentity";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("Jacob Hub identity", () => {
  it("retains approved artwork and operator attribution without claiming readiness", () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    render(<JacobHubIdentity current="hub" eyebrow="Jacob" title="Guardian Posse Hub" lede="Review existing observations." />);
    expect(screen.getByRole("heading", { name: "Guardian Posse Hub" })).toBeTruthy();
    expect(screen.getByAltText(/yellow-and-navy workwear/).getAttribute("src")).toContain("jacob-nuclear-landing.png");
    expect(screen.getByText("Guardian Posse (GP) · operator-owned workstation")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Hub" }).getAttribute("aria-current")).toBe("page");
    expect(request).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();
  });
  it("keeps the Hub and Monitor links inside the mounted base", () => {
    render(<Router base="/workstation"><JacobHubIdentity current="monitor" eyebrow="Jacob" title="Desktop Agent Monitor" lede="Review existing observations." /></Router>);
    expect(screen.getByRole("link", { name: "Hub" }).getAttribute("href")).toBe("/workstation/kojie");
    expect(screen.getByRole("link", { name: "Desktop Agent Monitor" }).getAttribute("href")).toBe("/workstation/lsoa-dashboard");
    expect(screen.getByRole("link", { name: "Desktop Agent Monitor" }).getAttribute("aria-current")).toBe("page");
  });
});
