/**
 * Smoke test — Guardian QS ARCS Certification page
 *
 * ArcCertification.tsx uses fetch only on button click (cert runner).
 * Initial render is static. Stubs fetch defensively.
 */

import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

beforeAll(() => {
  vi.stubGlobal("fetch", vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ score: 100, lines: [], certified: true }),
    } as Response),
  ));
});

afterEach(cleanup);

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/arc-certification", vi.fn()],
}));

let ArcCertification: React.ComponentType;
async function getComponent() {
  if (!ArcCertification) {
    const mod = await import("../ArcCertification");
    ArcCertification = mod.default;
  }
  return ArcCertification;
}

describe("ArcCertification — smoke (fetch stubbed, no button click)", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows the ARCS heading", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/ARCS|Certification|Automated Rapid/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
