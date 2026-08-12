/**
 * Smoke test — Guardian QS Emergency Management page (static)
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

let EmergencyManagement: React.ComponentType;
async function getComponent() {
  if (!EmergencyManagement) {
    const mod = await import("../EmergencyManagement");
    EmergencyManagement = mod.default;
  }
  return EmergencyManagement;
}

describe("EmergencyManagement — static smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows emergency management content", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.body.textContent).toMatch(/Emergency|FEMA|ICS|NIMS|Management/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
