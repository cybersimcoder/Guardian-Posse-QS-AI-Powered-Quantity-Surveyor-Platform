/**
 * Smoke test — Guardian QS Sovereign Messenger C2 Service page (static)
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

let SovereignMessengerService: React.ComponentType;
async function getComponent() {
  if (!SovereignMessengerService) {
    const mod = await import("../SovereignMessengerService");
    SovereignMessengerService = mod.default;
  }
  return SovereignMessengerService;
}

describe("SovereignMessengerService — static smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows Sovereign Messenger content", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.body.textContent).toMatch(/Sovereign|Messenger|C2|Service/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
