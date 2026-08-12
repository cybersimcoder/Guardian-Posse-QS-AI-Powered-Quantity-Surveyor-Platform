/**
 * Smoke test — Guardian QS PCM4 Sovereignty Stack page (static)
 */
import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

beforeAll(() => {
  if (typeof window !== "undefined" && !window.IntersectionObserver) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).IntersectionObserver = class {
      observe() {} unobserve() {} disconnect() {}
    };
  }
});
afterEach(cleanup);
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../Pcm4SovereigntyStack"); Cmp = m.default; }
  return Cmp;
}

describe("Pcm4SovereigntyStack — static smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("shows PCM4 or sovereignty content", async () => {
    const C = await load();
    render(<C />);
    expect(document.body.textContent).toMatch(/PCM|Sovereignty|Stack/i);
  });
  it("does not render a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
