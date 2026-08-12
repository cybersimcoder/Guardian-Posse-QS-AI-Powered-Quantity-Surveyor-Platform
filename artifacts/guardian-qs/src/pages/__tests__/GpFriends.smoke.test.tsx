/**
 * Smoke test — Guardian QS GP Friends page (static)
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

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../GpFriends"); Cmp = m.default; }
  return Cmp;
}

describe("GpFriends — static smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(React.createElement(C))).not.toThrow();
  });
  it("shows GP Friends or onboarding content", async () => {
    const C2 = await load();
    render(React.createElement(C2));
    expect(document.body.textContent).toMatch(/Friend|Guardian|Onboard|Partner/i);
  });
});
