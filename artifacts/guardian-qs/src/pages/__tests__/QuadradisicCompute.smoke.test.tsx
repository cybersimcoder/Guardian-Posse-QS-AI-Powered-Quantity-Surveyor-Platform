/**
 * Smoke test — Guardian QS Quadradisic Compute Governor page (static)
 *
 * QuadradisicCompute.tsx is fully static (no fetch/useQuery, API refs are
 * only in display text, not network calls).
 */

import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

afterEach(cleanup);

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

const queryClient = new QueryClient();

let QuadradisicCompute: React.ComponentType;
async function getComponent() {
  if (!QuadradisicCompute) {
    const mod = await import("../QuadradisicCompute");
    QuadradisicCompute = mod.default;
  }
  return QuadradisicCompute;
}

function renderCmp(Cmp: React.ComponentType) {
  return render(
    <QueryClientProvider client={queryClient}>
      <Cmp />
    </QueryClientProvider>
  );
}

describe("QuadradisicCompute — static smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => renderCmp(Cmp)).not.toThrow();
  });

  it("shows Quadradisic or compute governor content", async () => {
    const Cmp = await getComponent();
    renderCmp(Cmp);
    expect(document.body.textContent).toMatch(/Quadradisic|Compute|Governor/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    renderCmp(Cmp);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
