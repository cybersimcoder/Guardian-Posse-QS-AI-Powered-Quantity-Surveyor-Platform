/**
 * Smoke test — Guardian QS ACA Extensions page (static)
 *
 * AcaExtensions.tsx is fully static (only useState for accordion/filter).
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

let AcaExtensions: React.ComponentType;
async function getComponent() {
  if (!AcaExtensions) {
    const mod = await import("../AcaExtensions");
    AcaExtensions = mod.default;
  }
  return AcaExtensions;
}

describe("AcaExtensions — static smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows the ACA attestation heading", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/Attestation|Algebra|Extension|ACA/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
