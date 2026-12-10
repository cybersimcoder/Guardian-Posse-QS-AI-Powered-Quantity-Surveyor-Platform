// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { Router } from "wouter";
import { JacobHubIdentity } from "../JacobHubIdentity";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Jacob Hub identity", () => {
  it("uses approved workwear artwork and preserves operator attribution", () => {
    render(<JacobHubIdentity current="hub" eyebrow="Jacob · your Hub" title="Guardian Posse Hub" lede="AI Governance · AI Cybersecurity" />);
    expect(screen.getByRole("heading", { level: 1, name: "Guardian Posse Hub" })).toBeTruthy();
    expect(screen.getByAltText(/Jacob.*yellow-and-navy workwear/).getAttribute("src")).toContain("jacob-nuclear-landing.png");
    expect(screen.getByText("Guardian Posse (GP) · operator-owned workstation")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Hub" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Desktop Agent Monitor" }).getAttribute("aria-current")).toBeNull();
  });

  it("keeps both navigation destinations inside a mounted artifact base", () => {
    render(<Router base="/workstation"><JacobHubIdentity current="monitor" eyebrow="Jacob" title="Desktop Agent Monitor" lede="Review current observations." /></Router>);
    const navigation = within(screen.getByRole("navigation", { name: "Jacob workstation views" }));
    expect(navigation.getByRole("link", { name: "Hub" }).getAttribute("href")).toBe("/workstation/kojie");
    expect(navigation.getByRole("link", { name: "Desktop Agent Monitor" }).getAttribute("href")).toBe("/workstation/lsoa-dashboard");
    expect(navigation.getByRole("link", { name: "Desktop Agent Monitor" }).getAttribute("aria-current")).toBe("page");
  });

  it("mounts without requesting connection, sync, enrollment or status", () => {
    const request = vi.fn(() => Promise.reject(new Error("No network expected")));
    vi.stubGlobal("fetch", request);
    render(<JacobHubIdentity current="hub" eyebrow="Jacob" titleAs="h2" title="Your Hub" lede="Choose an existing view."><a href="/trust">Trust</a></JacobHubIdentity>);
    expect(request).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { level: 2, name: "Your Hub" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Trust" })).toBeTruthy();
    expect(screen.getByText(/Opening a view does not connect or enroll a device/)).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText(/production.ready|fully.connected|installation.verified/i)).toBeNull();
  });
});
