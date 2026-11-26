/**
 * Smoke test — Guardian QS 404 Not Found page (static)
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

let NotFound: React.ComponentType;
async function getComponent() {
  if (!NotFound) {
    const mod = await import("../not-found");
    NotFound = mod.default;
  }
  return NotFound;
}

describe("NotFound — static smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows the 404 heading", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.body.textContent).toMatch(/404|Not Found/i);
  });

  it("uses noindex without leaking it into the next page", async () => {
    const robots = Object.assign(document.createElement("meta"), { name: "robots", content: "index, follow" });
    const canonical = Object.assign(document.createElement("link"), { rel: "canonical", href: "https://guardianposse.com/" });
    document.head.append(robots, canonical);
    const Cmp = await getComponent();
    const view = render(<Cmp />);
    expect(robots.content).toBe("noindex, follow");
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.querySelector('a')?.getAttribute("href")).toBeTruthy();
    view.unmount();
    expect(robots.content).toBe("index, follow");
    expect(document.querySelector('link[rel="canonical"]')).toBe(canonical);
    robots.remove();
    canonical.remove();
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
