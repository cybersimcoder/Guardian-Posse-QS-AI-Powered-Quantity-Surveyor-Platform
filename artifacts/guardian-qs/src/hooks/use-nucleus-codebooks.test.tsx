import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useNucleusStatus } from "./use-nucleus-codebooks";

vi.mock("@/lib/api", () => ({
  getApiBase: () => "/fixture-hub",
  apiHeaders: () => ({ authorization: "Bearer synthetic-local-session" }),
}));

let client: QueryClient;
afterEach(() => {
  cleanup();
  client?.clear();
  vi.unstubAllGlobals();
});

describe("codebook status identity transport", () => {
  it("uses the existing API bearer and omits unrelated browser cookies", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ schema: "synthetic-status-fixture", codebooks: [] }),
    });
    vi.stubGlobal("fetch", fetcher);
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    function wrapper({ children }: { children: ReactNode }) {
      return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    }
    const { result } = renderHook(() => useNucleusStatus(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetcher).toHaveBeenCalledWith("/fixture-hub/api/nucleus/codebooks/status", {
      headers: { authorization: "Bearer synthetic-local-session" },
      credentials: "omit",
    });
  });
});
