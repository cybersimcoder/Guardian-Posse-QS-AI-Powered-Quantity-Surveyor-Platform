import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { QS_ORIGIN_EVENT } from "@workspace/brand-tokens/hub-navigation";
import { GridSiblingLink } from "./GridSiblingLink";

const key = "gp.grid.qs-hub-origin";
afterEach(() => { cleanup(); localStorage.removeItem(key); });

describe("QS sibling navigation from Grid", () => {
  it("keeps hosted QS paths root-mounted even when a native address was saved", () => {
    localStorage.setItem(key, "http://192.168.4.20:5173");
    render(<GridSiblingLink href="/full-hub-install" localHubMode={false}>Hub setup</GridSiblingLink>);
    expect(screen.getByRole("link").getAttribute("href")).toBe("/full-hub-install");
  });
  it("requires an explicit native QS address instead of guessing a port", () => {
    render(<GridSiblingLink href="/full-hub-install" localHubMode>Hub setup</GridSiblingLink>);
    expect(screen.getByRole("link").getAttribute("href")).toBe(`${import.meta.env.BASE_URL}installer-pi#pi-operations`);
    expect(screen.getByRole("link").getAttribute("data-qs-handoff")).toBe("address-required");
    expect(screen.getByText("Set QS address first")).toBeTruthy();
  });
  it("uses the actual configured QS port and updates without a reload", () => {
    render(<GridSiblingLink href="/sovereign-desktop-agent" localHubMode>Agent setup</GridSiblingLink>);
    act(() => {
      localStorage.setItem(key, "http://192.168.4.20:5173");
      window.dispatchEvent(new Event(QS_ORIGIN_EVENT));
    });
    expect(screen.getByRole("link").getAttribute("href")).toBe("http://192.168.4.20:5173/sovereign-desktop-agent");
    expect(screen.queryByText("Set QS address first")).toBeNull();
    act(() => {
      localStorage.setItem(key, "https://user:password@example.invalid");
      window.dispatchEvent(new Event(QS_ORIGIN_EVENT));
    });
    expect(screen.getByRole("link").getAttribute("href")).toBe(`${import.meta.env.BASE_URL}installer-pi#pi-operations`);
  });
});
