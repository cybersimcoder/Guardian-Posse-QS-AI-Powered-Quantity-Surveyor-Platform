import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>({children})</>,
}));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({ id: "test-proj" }),
  useRoute:    () => [false, {}],
  useSearch:   () => ({}),
}));

beforeAll(() => {
  if (typeof window !== "undefined" && !window.IntersectionObserver) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).IntersectionObserver = class {
      observe() {} unobserve() {} disconnect() {}
    };
  }
  if (typeof window !== "undefined" && !window.EventSource) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).EventSource = class {
      addEventListener() {} removeEventListener() {} close() {}
    };
  }
  if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../SovereignCodebookSuite"); Cmp = m.default; }
  return Cmp;
}

describe("SovereignCodebookSuite — smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("does not show a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });

  it("posts the nuclear corpus sift to the API route and keeps a completed result visible", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, codebookId: "cb-nuclear-safety-v1.0.0-test", artifact: { entries: 256 } }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const C = await load();
    render(<C />);

    fireEvent.click(screen.getByRole("button", { name: /sift nuclear corpus/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/cbs/sift"),
      expect.objectContaining({ method: "POST" }),
    ));
    expect(await screen.findByText(/Codebook created/i)).toBeTruthy();
  });
});
