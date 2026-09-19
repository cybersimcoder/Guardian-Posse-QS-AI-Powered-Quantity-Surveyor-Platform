/**
 * Smoke test — Guardian QS PCM4 Sovereignty Stack page (static)
 */
import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

beforeAll(() => {
  if (typeof window !== "undefined" && !window.IntersectionObserver) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).IntersectionObserver = class {
      observe() {} unobserve() {} disconnect() {}
    };
  }
});
afterEach(cleanup);
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../Pcm4SovereigntyStack"); Cmp = m.default; }
  return Cmp;
}

function renderPage(Component: React.ComponentType) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <Component />
    </QueryClientProvider>,
  );
}

describe("Pcm4SovereigntyStack — static smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => renderPage(C)).not.toThrow();
  });
  it("shows PCM4 or sovereignty content", async () => {
    const C = await load();
    renderPage(C);
    expect(document.body.textContent).toMatch(/PCM4|Nucleus Edge|Operator Surface/i);
  });
  it("does not render a runtime-error overlay", async () => {
    const C = await load();
    renderPage(C);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
