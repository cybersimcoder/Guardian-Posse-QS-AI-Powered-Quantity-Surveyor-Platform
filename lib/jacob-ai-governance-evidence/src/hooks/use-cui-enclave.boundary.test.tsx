import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useCuiDocuments, useCuiStatus, useIngestDocument, exportEvidence } from "./use-cui-enclave";

vi.mock("@/lib/api", () => ({ apiHeaders: () => ({}) }));
function wrapper({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>{children}</QueryClientProvider>;
}
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("CUI client has no cloud or unqualified custody fallback", () => {
  it.each(["", "http://cloud.example.test", "https://user:pass@enclave.example.test", "https://enclave.example.test/arbitrary"])("rejects absent/invalid endpoint %s before networking", endpoint => {
    vi.stubEnv("VITE_CUI_ENCLAVE_URL", endpoint);
    const network = vi.fn(); vi.stubGlobal("fetch", network);
    const hook = renderHook(() => useCuiStatus(), { wrapper });
    return waitFor(() => {
      expect(hook.result.current.isError).toBe(true);
      expect(network).not.toHaveBeenCalled();
    });
  });
  it("queries only the configured dedicated status endpoint and never substitutes the general API on outage", async () => {
    vi.stubEnv("VITE_CUI_ENCLAVE_URL", "https://enclave.example.test");
    const network = vi.fn().mockRejectedValue(new Error("synthetic offline endpoint")); vi.stubGlobal("fetch", network);
    const hook = renderHook(() => useCuiStatus(), { wrapper });
    await waitFor(() => expect(hook.result.current.isError).toBe(true));
    expect(network).toHaveBeenCalledTimes(1);
    expect(network.mock.calls[0][0]).toBe("https://enclave.example.test/api/cui-exchange/status");
  });
  it("denies custody reads and metadata export before sending identifiers", async () => {
    vi.stubEnv("VITE_CUI_ENCLAVE_URL", "https://enclave.example.test");
    const network = vi.fn(); vi.stubGlobal("fetch", network);
    const hook = renderHook(() => useCuiDocuments(), { wrapper });
    await waitFor(() => expect(hook.result.current.isError).toBe(true));
    await expect(exportEvidence("synthetic-id", "synthetic-name")).rejects.toThrow("qualification");
    expect(network).not.toHaveBeenCalled();
  });
  it("denies unqualified ingestion before sending bytes or filenames", async () => {
    vi.stubEnv("VITE_CUI_ENCLAVE_URL", "https://enclave.example.test");
    const network = vi.fn(); vi.stubGlobal("fetch", network);
    const hook = renderHook(() => useIngestDocument(), { wrapper });
    await act(async () => {
      await expect(hook.result.current.mutateAsync({ filename: "synthetic.txt", mimeType: "text/plain", content: "c3ludGhldGlj", purpose: "synthetic fixture" })).rejects.toThrow("No data was sent");
    });
    expect(network).not.toHaveBeenCalled();
  });
});
