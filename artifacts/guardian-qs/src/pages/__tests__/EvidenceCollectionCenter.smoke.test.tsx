/**
 * Smoke test — Guardian QS Evidence Collection Center page
 *
 * This page is entirely static (imported data, no API hooks or fetch calls).
 * Tests confirm it renders without throwing and shows the key tabs.
 */

import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

afterEach(cleanup);

vi.mock("wouter", () => ({
  Link:        ({ children, href }: { children: React.ReactNode; href: string }) =>
                 <a href={href}>{children}</a>,
  useLocation: () => ["/evidence-collection", vi.fn()],
}));

let EvidenceCollectionCenter: React.ComponentType;
async function getComponent() {
  if (!EvidenceCollectionCenter) {
    const mod = await import("../EvidenceCollectionCenter");
    EvidenceCollectionCenter = mod.default;
  }
  return EvidenceCollectionCenter;
}

describe("EvidenceCollectionCenter — static smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows the Evidence Collection Center heading", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/Evidence Collection Center/i);
  });

  it("renders all five navigation tabs", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/Control Registry/i);
    expect(body).toMatch(/Automation/i);
    expect(body).toMatch(/Process Map/i);
    expect(body).toMatch(/Config Mgmt|Configuration/i);
    expect(body).toMatch(/cATO|Certification/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
