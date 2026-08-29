/**
 * Smoke test — Guardian QS CMMC Evidence Hub.
 * Browser requests must carry the Clerk session cookie.
 */
import React from "react";
import { describe, it, expect, afterEach, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { render, cleanup } from "@testing-library/react";

const fetchMock = vi.fn(async () => ({
  ok: true,
  json: async () => ({
    score: { met: 0, partial: 0, notMet: 0, notApplicable: 0, total: 0, percent: 0 },
    domains: [],
  }),
}));

beforeAll(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
});
afterAll(() => { vi.useRealTimers(); });
afterEach(cleanup);
beforeEach(() => { fetchMock.mockClear(); });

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

  it("includes browser session credentials on CMMC API requests", async () => {
    const C = await load();
    render(<C />);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/cmmc-hub/status"),
      expect.objectContaining({ credentials: "include" }),
    );
  });
});
