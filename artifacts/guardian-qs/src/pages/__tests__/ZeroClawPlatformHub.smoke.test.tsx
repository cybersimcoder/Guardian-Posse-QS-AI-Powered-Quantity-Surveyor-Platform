/**
 * Smoke test — Guardian QS ZeroClaw Platform Compliance Hub
 *
 * ZeroClawPlatformHub.tsx uses framer-motion + fetch calls on mount.
 * Stubs both for a clean jsdom render.
 */

import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

beforeAll(() => {
  if (typeof window !== "undefined" && !window.IntersectionObserver) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  vi.stubGlobal("fetch", vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ platforms: [], receipts: [] }),
    } as Response),
  ));
});

afterEach(cleanup);

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

let ZeroClawPlatformHub: React.ComponentType;
async function getComponent() {
  if (!ZeroClawPlatformHub) {
    const mod = await import("../ZeroClawPlatformHub");
    ZeroClawPlatformHub = mod.default;
  }
  return ZeroClawPlatformHub;
}

describe("ZeroClawPlatformHub — smoke (fetch stubbed)", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows Platform Compliance Hub content", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/Platform|Compliance|Hub|ZeroClaw/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
