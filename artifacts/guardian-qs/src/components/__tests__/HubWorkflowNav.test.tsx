import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { HubWorkflowNav } from "../home/HubWorkflowNav";

afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

describe("Hub everyday workflow navigation", () => {
  it.each(["/", "/installed/"])("links directly to one public sandbox under %s", base => {
    vi.stubEnv("BASE_URL", base);
    const onBrowse = vi.fn();
    render(<HubWorkflowNav onBrowse={onBrowse} />);
    const nav = screen.getByRole("navigation", { name: "Hub workflow" });
    const links = within(nav).getAllByRole("link", { name: "Air Monitoring Sandbox" });
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe(`${base}air-monitoring-sandbox`);
    expect(links[0].getAttribute("title")).toContain("browser-only sandbox");
    expect(links[0].tabIndex).toBe(0);
    expect(links[0].closest("details")).toBeNull();
    fireEvent.click(within(nav).getByRole("link", { name: "Tools" }));
    expect(onBrowse).toHaveBeenCalledOnce();
    expect(within(nav).getByRole("link", { name: "Open Hub" }).getAttribute("href"))
      .toBe(`${base}sign-in?next=%2Fjacob`);
  });
});
