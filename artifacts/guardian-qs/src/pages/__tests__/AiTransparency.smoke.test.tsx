/**
 * Smoke test — Guardian QS AI Transparency & Explainability Chain page
 *
 * AiTransparency.tsx is static (no API calls; a local interval drives a live
 * counter but only requires useState).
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

let AiTransparency: React.ComponentType;
async function getComponent() {
  if (!AiTransparency) {
    const mod = await import("../AiTransparency");
    AiTransparency = mod.default;
  }
  return AiTransparency;
}

describe("AiTransparency — static smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows the AI Transparency heading", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/AI Transparency|Explainability|Transparency/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
