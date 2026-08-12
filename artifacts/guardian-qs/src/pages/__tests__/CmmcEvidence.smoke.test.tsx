/**
 * Smoke test — Guardian QS CMMC Evidence redirect stub (static-ish)
 * Renders a redirect notice; the useEffect only sets window.location.href
 * after 2s — no fetch or API calls. Stub the timer so redirect doesn't fire.
 */
import React from "react";
import { describe, it, expect, afterEach, vi, beforeAll, afterAll } from "vitest";
import { render, cleanup } from "@testing-library/react";

beforeAll(() => { vi.useFakeTimers(); });
afterAll(() => { vi.useRealTimers(); });
afterEach(cleanup);

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../CmmcEvidence"); Cmp = m.default; }
  return Cmp;
}

describe("CmmcEvidence — static redirect stub smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });

  it("shows CMMC or redirect heading", async () => {
    const C = await load();
    render(<C />);
    expect(document.body.textContent).toMatch(/CMMC|Evidence|Redirect/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
