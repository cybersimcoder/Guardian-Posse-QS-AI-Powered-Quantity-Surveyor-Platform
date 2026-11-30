import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>({children})</>,
}));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => React.createElement("a", { href }, children),
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!window.ResizeObserver)
    (window as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("kojie-tools Products — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../Products");
    expect(() => render(React.createElement(C))).not.toThrow();
  });

  it("keeps the Guardian QS commercial catalogue facts in sync", async () => {
    const { GP_TECH_PRODUCTS } = await import("../Products");
    const byId = (id: string) => {
      const product = GP_TECH_PRODUCTS.find((entry) => entry.id === id);
      expect(product).toBeDefined();
      return product!;
    };

    const spiderclaw = byId("spiderclaw");
    expect(spiderclaw.name).toBe("SpiderClaw Standalone");
    expect(spiderclaw.subtitle).toContain("Linux");
    expect(spiderclaw.subtitle).toContain("v1.0.0");
    expect(spiderclaw.desc).toContain("Linux x86_64/aarch64");
    expect(spiderclaw.desc).toContain("systemd");
    expect(spiderclaw.stats).toEqual(expect.arrayContaining([
      expect.objectContaining({ value: "$4,900/year supported node · evaluation media $0" }),
      expect.objectContaining({ value: "Linux v1.0.0" }),
      expect.objectContaining({ value: "x86_64 · aarch64" }),
    ]));
    expect(spiderclaw.href).toBe("/guardianposse-grid/spiderclaw-standalone");
    expect(spiderclaw.status).toBe("installable");

    const penTestingPi = byId("pen-testing-pi");
    expect(penTestingPi.name).toContain("Pi 2");
    expect(penTestingPi.stats).toEqual(expect.arrayContaining([
      expect.objectContaining({ value: "From $7,500 + $990/month or $9,900/year" }),
    ]));

    const kojieSuite = byId("kojie-suite");
    expect(kojieSuite.name).toBe("Kojie Nuclear Calculator Suite");
    expect(kojieSuite.stats).toEqual(expect.arrayContaining([
      expect.objectContaining({ value: "$49/month or $499/year" }),
    ]));

    const gpRtos = byId("gp-rtos");
    expect(gpRtos.name).toContain("POSIX Proof Runtime");
    expect(gpRtos.desc).toContain("does not claim target-certified execution");
    expect(gpRtos.desc).not.toContain("Certified upgrade path");
    expect(gpRtos.status).toBe("installable");
    expect(gpRtos.stats).toEqual(expect.arrayContaining([
      expect.objectContaining({ value: "$0 evaluation · $24,900/host/year" }),
      expect.objectContaining({ value: "$99,000/5 hosts/year" }),
    ]));

    const verigate = byId("verigate");
    expect(verigate.status).toBe("installable");
    expect(verigate.subtitle).toContain("0.1.0");
    expect(verigate.desc).toContain("does not provide media sealing");
    expect(verigate.stats).toEqual(expect.arrayContaining([
      expect.objectContaining({ value: "$0 kit · $39,900/year" }),
      expect.objectContaining({ value: "$149,000/year · 5 environments" }),
    ]));

    expect(GP_TECH_PRODUCTS.every((product) => product.status !== ("live" as string))).toBe(true);
  });

  it("derives catalogue totals from the arrays rendered by the page", async () => {
    const { GP_PLATFORMS, GP_TECH_PRODUCTS, GP_SERVICES } = await import("../Products");
    const { default: C } = await import("../Products");
    const { container } = render(React.createElement(C));
    const catalogueText = container.textContent ?? "";

    expect(catalogueText).toContain(`${GP_PLATFORMS.length} PLATFORMS`);
    expect(catalogueText).toContain(`${GP_TECH_PRODUCTS.length} TECHNOLOGY PRODUCTS`);
    expect(catalogueText).toContain(`${GP_SERVICES.length} SERVICES`);
  });
});
