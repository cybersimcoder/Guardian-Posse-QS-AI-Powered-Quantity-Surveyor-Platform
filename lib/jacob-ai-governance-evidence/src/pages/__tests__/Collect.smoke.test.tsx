import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => React.createElement("a", { href }, children),
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("ai-governance-evidence Collect — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../Collect");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 401, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const r = render(React.createElement(QueryClientProvider, { client: new QueryClient() }, React.createElement(C)));
    expect(r.container.querySelector('a[href="/cmmc-l2"]')?.textContent).toMatch(/Collect evidence/);
    expect(r.container.querySelector('a[href="/nuclear-compliance"]')?.textContent).toMatch(/Review pilot scope/);
    expect(r.queryByText(/Quick Capture|Gap Patrol|Snapshot|Export Pack/)).toBeNull();
    await new Promise(res => setTimeout(res, 20));
    for (const [u] of fetchMock.mock.calls as unknown as [string][]) expect(String(u)).not.toMatch(/evidence\/(feed|health|gaps|capture|snapshot|pack)|control-registry/);
    vi.unstubAllGlobals();
  });
});
