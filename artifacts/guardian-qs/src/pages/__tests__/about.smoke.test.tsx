/**
 * Smoke test — Guardian QS About page (static)
 */
import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

afterEach(cleanup);
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

let Cmp: React.ComponentType<{ showNavigation?: boolean }>;
async function load() {
  if (!Cmp) { const m = await import("../about"); Cmp = m.default; }
  return Cmp;
}

describe("about — static smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(React.createElement(C))).not.toThrow();
  });
  it("renders non-empty content", async () => {
    const C2 = await load();
    render(React.createElement(C2));
    expect(document.body.textContent?.length ?? 0).toBeGreaterThan(20);
  });
  it("provides one company menu when opened without the public wrapper", async () => {
    const C = await load();
    const view = render(<C />);
    expect(view.getAllByRole("navigation", { name: "Guardian Posse company" })).toHaveLength(1);
  });
  it("leaves navigation to the public wrapper when requested", async () => {
    const C = await load();
    const view = render(<C showNavigation={false} />);
    expect(view.queryByRole("navigation", { name: "Guardian Posse company" })).toBeNull();
    expect(view.getByRole("heading", { level: 1 })).toBeTruthy();
  });
});
