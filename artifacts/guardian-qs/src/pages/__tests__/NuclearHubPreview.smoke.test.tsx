/**
 * Smoke test — Guardian QS Nuclear Hub Preview page (static)
 * Accepts a `variant` prop; test with default "current".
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

type Props = { variant?: "current" | "sharpened" };
let Cmp: React.ComponentType<Props>;
async function load() {
  if (!Cmp) { const m = await import("../NuclearHubPreview"); Cmp = m.default; }
  return Cmp;
}

describe("NuclearHubPreview — static smoke", () => {
  it("renders without throwing (current variant)", async () => {
    const C = await load();
    expect(() => render(<C variant="current" />)).not.toThrow();
  });

  it("shows Active Projects content", async () => {
    const C = await load();
    render(<C variant="current" />);
    expect(document.body.textContent).toMatch(/Project|Nuclear|Hub/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
