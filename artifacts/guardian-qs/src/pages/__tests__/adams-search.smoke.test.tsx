/**
 * Smoke test — Guardian QS NRC ADAMS Search page
 *
 * adams-search.tsx is entirely static (useState + useMemo only, no API calls).
 * Tests confirm it renders and shows the query builder UI.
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

let AdamsSearch: React.ComponentType;
async function getComponent() {
  if (!AdamsSearch) {
    const mod = await import("../adams-search");
    AdamsSearch = mod.default;
  }
  return AdamsSearch;
}

describe("AdamsSearch (NRC ADAMS) — static smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows ADAMS or nuclear-related content", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/ADAMS|Nuclear|NRC|decommission/i);
  });

  it("renders the search input or query builder", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    // The page has a search query builder
    const inputs = document.querySelectorAll("input, textarea");
    expect(inputs.length).toBeGreaterThan(0);
  });
});
