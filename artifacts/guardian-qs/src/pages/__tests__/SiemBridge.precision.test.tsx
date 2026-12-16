import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const transport = vi.hoisted(() => ({ mode: "clerk" as "clerk" | "local" }));
vi.mock("@/lib/hub-auth-mode", () => ({
  hubAuth: { get local() { return transport.mode === "local"; }, error: null },
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({
    isSignedIn: true, apiSessionStatus: "ready", authSource: transport.mode,
    userId: "fixture-operator", getApiToken: async () => "test-browser-session",
  }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data: queryKey[0] === "siem-targets" ? { targets: [{
      id: "generic", name: "Test Receiver", logo_hint: "gray",
      endpoint_template: "https://collector.example.test/intake", auth_type: "bearer",
      auth_header: "Authorization: Bearer <token>", docs_url: null, setup_steps: [],
    }] } : queryKey[0] === "siem-events" ? { count: 0, events: [] } : undefined,
    isLoading: false, isError: false, refetch: vi.fn(),
  }),
  useMutation: (options: any) => ({
    isPending: false,
    mutate: () => {
      void options.mutationFn().then(options.onSuccess, options.onError)
        .finally(options.onSettled);
    },
  }),
}));
import SiemBridge from "../SiemBridge";

afterEach(() => {
  cleanup();
  localStorage.removeItem("gp_token");
  localStorage.removeItem("platform_token");
  transport.mode = "clerk";
  vi.unstubAllGlobals();
});

describe("SIEM precision and export controls", () => {
  it("displays unknown threats, unverified math and receiver-approval requirements", () => {
    render(<SiemBridge />);
    expect(screen.getByText(/Threat severity and confidence remain UNKNOWN/)).toBeTruthy();
    expect(screen.getByText(/GP_SIEM_ALLOWED_ORIGINS/)).toBeTruthy();
    expect(screen.getByText(/No audit observations returned/)).toBeTruthy();
    expect(screen.getByText(/This adapter does not verify mathematical results/)).toBeTruthy();
  });
  it.each(["clerk", "local"] as const)("authenticates %s pushes, limits single mode to one event, masks and clears intake credentials", async mode => {
    transport.mode = mode;
    localStorage.setItem(mode === "local" ? "platform_token" : "gp_token", "test-browser-session");
    localStorage.setItem(mode === "local" ? "gp_token" : "platform_token", "wrong-authority-session");
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, note: "HTTP request accepted; storage unverified",
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    render(<SiemBridge />);
    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: "generic" } });
    fireEvent.change(screen.getByPlaceholderText("https://collector.example.test/intake"), {
      target: { value: "https://collector.example.test/token" },
    });
    const credential = screen.getByPlaceholderText("Authorization: Bearer <token>") as HTMLInputElement;
    expect(credential.type).toBe("password");
    fireEvent.change(credential, { target: { value: "X-API-Key: test-intake-token" } });
    fireEvent.change(screen.getAllByRole("combobox")[1], { target: { value: "json_single" } });
    expect((screen.getByRole("slider") as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Push 1 event/ }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    const options = fetcher.mock.calls[0][1];
    expect(options.headers.Authorization).toBe("Bearer test-browser-session");
    expect(JSON.parse(options.body)).toMatchObject({
      limit: 1, format: "json_single", auth_header: "X-API-Key: test-intake-token",
    });
    await waitFor(() => expect(credential.value).toBe(""));
  });
});
