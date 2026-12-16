/**
 * Smoke test — Guardian QS AIConsole page (static)
 */
import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render as renderReact, cleanup, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const render = (node: React.ReactNode) => renderReact(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
    {node}
  </QueryClientProvider>,
);

beforeAll(() => {
  if (typeof window !== "undefined" && !window.IntersectionObserver) {
    (window as any).IntersectionObserver = class {
      observe() {} unobserve() {} disconnect() {}
    };
  }
});
const runtime = vi.hoisted(() => ({ localHub: false }));
vi.mock("@/lib/hub-auth-mode", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/hub-auth-mode")>(),
  hubAuth: { get local() { return runtime.localHub; }, error: null },
}));
afterEach(() => { cleanup(); runtime.localHub = false; });
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
  useRoute: () => [false, {}],
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../AIConsole"); Cmp = m.default; }
  return Cmp;
}

describe("AIConsole — static smoke", () => {
  it("offers a real cloud console in the browser build", async () => {
    const C = await load();
    render(<C />);
    expect(screen.getByText("Jacob Cloud AI Console")).not.toBeNull();
    expect(screen.getByText("GPT-5 mini · Cloud assistance · Governed execution records")).not.toBeNull();
  });
  it("preserves the installed Hub's local setup instead of silently selecting cloud inference", async () => {
    runtime.localHub = true;
    const C = await load();
    render(<C />);
    expect(screen.queryByText("Jacob Cloud AI Console")).toBeNull();
    expect(screen.queryByText("Sign in to ask Jacob")).toBeNull();
  });
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("renders non-empty content", async () => {
    const C = await load();
    render(<C />);
    expect(document.body.textContent?.length ?? 0).toBeGreaterThan(20);
  });
  it("does not render a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
