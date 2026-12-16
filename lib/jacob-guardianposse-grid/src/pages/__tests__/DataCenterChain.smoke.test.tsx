import React from "react";
import { describe, it, expect, afterEach, beforeEach, beforeAll, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";

const observations = vi.hoisted(() => ({
  initDcKey: vi.fn(),
  readyUpdates: [] as unknown[],
}));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState(initial: unknown) {
      const state = actual.useState(initial);
      if (initial !== false) return state;
      return [state[0], (value: unknown) => {
        observations.readyUpdates.push(value);
        state[1](value);
      }];
    },
  };
});
vi.mock("@/lib/pcmDataCenter", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/pcmDataCenter")>(),
  initDcKey: observations.initDcKey,
}));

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
beforeEach(async () => {
  observations.readyUpdates.length = 0;
  const actual = await vi.importActual<typeof import("@/lib/pcmDataCenter")>("@/lib/pcmDataCenter");
  observations.initDcKey.mockReset().mockResolvedValue(await actual.initDcKey());
});

describe("guardianposse-grid DataCenterChain — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../DataCenterChain");
    await act(async () => {
      expect(() => render(React.createElement(C))).not.toThrow();
    });
    expect(observations.readyUpdates).toEqual([true]);
  });
  it("does not update readiness when key initialization finishes after unmount", async () => {
    let finish!: (key: CryptoKey) => void;
    observations.initDcKey.mockReturnValue(new Promise<CryptoKey>(resolve => { finish = resolve; }));
    const { default: C } = await import("../DataCenterChain");
    const view = render(React.createElement(C));
    expect(observations.initDcKey).toHaveBeenCalledOnce();
    view.unmount();
    await act(async () => { finish({} as CryptoKey); });
    expect(observations.readyUpdates).toEqual([]);
  });
});
