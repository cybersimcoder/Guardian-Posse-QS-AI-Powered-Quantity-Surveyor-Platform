import React from "react";
import { describe, it, expect, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
vi.mock("@/lib/hub-auth-mode", () => ({ hubAuth: { local: false, error: null } }));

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
beforeEach(() => {
  localStorage.setItem("gp_token", "test-session-token");
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../SovereignCodewordEncryption"); Cmp = m.default; }
  return Cmp;
}

describe("SovereignCodewordEncryption — smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("does not show a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });

  it("calls the artifact-aware authenticated API and keeps the CWESD-CR result visible", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        ok: true,
        sessionId: "cwe-nuclear-safety-1",
        domainId: "nuclear-safety",
        receipts: { "CWESD-CR (GP-#1672)": "receipt-cwesd-123" },
      }),
    } as Response);
    const C = await load();
    render(<C />);

    fireEvent.click(screen.getByRole("button", { name: /Encrypt codeword session/i }));

    expect(await screen.findByText("receipt-cwesd-123")).toBeTruthy();
    expect(screen.getByText(/Codewords encrypted · CWESD-CR issued/i)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/cwe\/encrypt-session$/),
      expect.objectContaining({
        method: "POST",
        credentials: "same-origin",
        headers: expect.objectContaining({
          Authorization: "Bearer test-session-token",
          "Content-Type": "application/json",
        }),
      }),
    );
  });

  it("shows the server error for a non-success response", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => JSON.stringify({ error: "Authentication required. Please sign in." }),
    } as Response);
    const C = await load();
    render(<C />);

    fireEvent.click(screen.getByRole("button", { name: /Encrypt codeword session/i }));

    expect((await screen.findByRole("alert")).textContent).toContain("Authentication required. Please sign in.");
    expect(screen.getByRole("button", { name: /Retry encryption session/i })).toBeTruthy();
  });

  it("rejects malformed success data without claiming a receipt was issued", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => "<!doctype html><title>Not the API</title>",
    } as Response);
    const C = await load();
    render(<C />);

    fireEvent.click(screen.getByRole("button", { name: /Encrypt codeword session/i }));

    expect((await screen.findByRole("alert")).textContent).toMatch(/malformed data/i);
    expect(screen.queryByText(/Codewords encrypted · CWESD-CR issued/i)).toBeNull();
  });

  it("shows an actionable error when the API cannot be reached", async () => {
    vi.mocked(fetch).mockRejectedValue(new Error("Network connection failed"));
    const C = await load();
    render(<C />);

    fireEvent.click(screen.getByRole("button", { name: /Encrypt codeword session/i }));

    expect((await screen.findByRole("alert")).textContent).toContain("Network connection failed");
    expect(screen.queryByText(/Codewords encrypted · CWESD-CR issued/i)).toBeNull();
  });

  it("locks the action so a double click creates only one session", async () => {
    let resolveRequest: ((response: Response) => void) | undefined;
    const pending = new Promise<Response>((resolve) => {
      resolveRequest = resolve;
    });
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockReturnValue(pending);
    const C = await load();
    render(<C />);

    const button = screen.getByRole("button", { name: /Encrypt codeword session/i });
    fireEvent.click(button);
    fireEvent.click(button);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((screen.getByRole("button", { name: /Encrypting codewords/i }) as HTMLButtonElement).disabled).toBe(true);

    resolveRequest?.({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        ok: true,
        sessionId: "cwe-nuclear-safety-2",
        domainId: "nuclear-safety",
        receipts: { "CWESD-CR (GP-#1672)": "receipt-cwesd-456" },
      }),
    } as Response);

    await waitFor(() => expect(screen.getByText("receipt-cwesd-456")).toBeTruthy());
  });
});
