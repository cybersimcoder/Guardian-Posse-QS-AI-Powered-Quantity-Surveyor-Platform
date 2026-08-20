import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { validateIngestResponse } from "../LogAggPage";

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
afterEach(cleanup);

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../LogAggPage"); Cmp = m.default; }
  return Cmp;
}

describe("LogAggPage — smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("does not show a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });

  it("rejects failed or malformed ingest responses before rendering receipt fields", () => {
    expect(() => validateIngestResponse({ ok: false, error: "No events provided" }, false))
      .toThrow("No events provided");
    expect(() => validateIngestResponse({ ok: true, inserted: 1, receipt: {} }, true))
      .toThrow("Log ingest failed");
  });

  it("accepts only a complete successful ingestion receipt", () => {
    expect(validateIngestResponse({
      ok: true,
      inserted: 1,
      duplicates: 0,
      receipt: { batchCrta: "crta-test" },
    }, true).receipt.batchCrta).toBe("crta-test");
  });
});
