import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useDogfoodReleases } from "./use-sovereign-dogfooding";

vi.mock("@/lib/api", () => ({
  getApiBase: () => "/api-server",
  apiHeaders: () => ({ Authorization: "Bearer test" }),
}));

function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {children}
    </QueryClientProvider>
  );
}

describe("useDogfoodReleases", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads the authenticated ledger through the API-prefixed route", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("[]", {
      status: 200,
      headers: { "content-type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useDogfoodReleases(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api-server/api/sovereign-dogfooding/releases",
      { headers: { Authorization: "Bearer test" } },
    );
    expect(result.current.data).toEqual([]);
  });

  it("classifies a non-JSON upstream response without leaking a JSON.parse failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<!doctype html>", {
      status: 200,
      headers: { "content-type": "text/html" },
    })));

    const { result } = renderHook(() => useDogfoodReleases(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(String(result.current.error)).toContain("text/html");
    expect(String(result.current.error)).not.toContain("JSON.parse");
  });
});