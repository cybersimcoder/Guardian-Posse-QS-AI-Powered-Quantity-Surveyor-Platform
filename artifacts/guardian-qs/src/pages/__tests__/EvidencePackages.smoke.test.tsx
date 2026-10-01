import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

afterEach(cleanup);
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../EvidencePackages"); Cmp = m.default; }
  return Cmp;
}

describe("EvidencePackages — smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("does not show a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
  it("hands off to the canonical authenticated packages UI without legacy score/export claims", async () => {
    const C = await load();
    render(<C />);
    expect(screen.getByRole("link", { name: "Open canonical evidence packages" }).getAttribute("href"))
      .toBe("/ai-governance-evidence/packages");
    expect(screen.queryByText("98 / 110 practices met")).toBeNull();
  });
});
