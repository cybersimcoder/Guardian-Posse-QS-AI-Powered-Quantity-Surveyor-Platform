import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { fireEvent, render, cleanup, screen } from "@testing-library/react";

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
});
