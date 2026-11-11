/**
 * Smoke test — Guardian QS Evidence Collection Center page
 *
 * Static mappings share the page with the live Network→Nucleus evidence panel.
 * Exercise its real query context without starting HTTP collection or readback.
 */

import React from "react";
import { describe, it, expect, afterEach, beforeEach, beforeAll, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let client: QueryClient;
let fetchSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  client = new QueryClient({ defaultOptions: {
    queries: { enabled: false, retry: false, gcTime: 0 },
    mutations: { retry: false },
  } });
  fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Live HTTP is forbidden in this rendering fixture"));
});
afterEach(() => {
  cleanup();
  client.clear();
  try { expect(fetchSpy).not.toHaveBeenCalled(); }
  finally { fetchSpy.mockRestore(); }
});

const renderPage = (Cmp: React.ComponentType) =>
  render(<QueryClientProvider client={client}><Cmp /></QueryClientProvider>);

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

beforeAll(async () => { await getComponent(); }, 30_000);

describe("EvidenceCollectionCenter — contextual rendering smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => renderPage(Cmp)).not.toThrow();
  });

  it("shows the Evidence Collection Center heading", async () => {
    const Cmp = await getComponent();
    renderPage(Cmp);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/Evidence Collection Center/i);
  });

  it("renders all five navigation tabs", async () => {
    const Cmp = await getComponent();
    renderPage(Cmp);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/Control Registry/i);
    expect(body).toMatch(/Automation/i);
    expect(body).toMatch(/Process Map/i);
    expect(body).toMatch(/Config Mgmt|Configuration/i);
    expect(body).toMatch(/cATO|Certification/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    renderPage(Cmp);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });

  it("mounts the real Network to Nucleus evidence panel without live transport", async () => {
    const Cmp = await getComponent();
    renderPage(Cmp);
    expect(screen.getByTestId("panel-network-nucleus")).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
