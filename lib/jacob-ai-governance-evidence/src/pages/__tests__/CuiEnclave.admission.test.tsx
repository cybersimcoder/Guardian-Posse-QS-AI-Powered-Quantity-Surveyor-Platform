import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import CuiEnclave from "../CuiEnclave";

vi.mock("@/lib/api", () => ({ apiHeaders: () => ({}) }));
vi.mock("@/lib/auth", () => ({ getToken: () => null, decodeTokenPayload: () => null }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("CUI qualification-only status rendering", () => {
  it.each([
    // Exact production admission-only response; no crypto/custody metadata.
    { ok: true, admission: { cuiTransferAllowed: false, organizationalApproval: "not-established",
      validatedCrypto: "not-verified" },
      claims: { certification: false, automaticCompliance: false, hostedAiFallback: false } },
    // An incomplete success response is not permission or a full status record.
    { ok: true },
  ])("renders pending qualification without assuming crypto exists: %j", async status => {
    vi.stubEnv("VITE_CUI_ENCLAVE_URL", "https://enclave.example.test");
    const network = vi.fn(async (_input: RequestInfo | URL) => new Response(JSON.stringify(status), {
      headers: { "content-type": "application/json" },
    }));
    vi.stubGlobal("fetch", network);
    const client = new QueryClient({ defaultOptions: {
      queries: { retry: false }, mutations: { retry: false },
    } });
    client.setQueryData(["cui-documents"], { documents: [
      { id: "synthetic-stale-custody", filename: "STALE-CUSTODY-MUST-NOT-RENDER", lifecycle: "sealed" },
    ] });
    render(<QueryClientProvider client={client}><CuiEnclave /></QueryClientProvider>);
    expect(await screen.findByRole("heading", { name: "CUI custody qualification pending" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ingest Document" }).hasAttribute("disabled")).toBe(true);
    expect(screen.queryByText("READY FOR TRANSFER")).toBeNull();
    expect(screen.queryByText("STALE-CUSTODY-MUST-NOT-RENDER")).toBeNull();
    expect(network).toHaveBeenCalledTimes(1);
    expect(network.mock.calls[0][0]).toBe("https://enclave.example.test/api/cui-exchange/status");
    client.clear();
  });
});
