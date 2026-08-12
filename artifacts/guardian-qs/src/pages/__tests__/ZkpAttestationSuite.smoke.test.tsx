/**
 * Smoke test — Guardian QS ZKP Attestation Suite page (static)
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

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../ZkpAttestationSuite"); Cmp = m.default; }
  return Cmp;
}

describe("ZkpAttestationSuite — static smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("shows ZKP or attestation content", async () => {
    const C = await load();
    render(<C />);
    expect(document.body.textContent).toMatch(/ZKP|Attestation|Proof|Zero.Knowledge/i);
  });
  it("does not render a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
