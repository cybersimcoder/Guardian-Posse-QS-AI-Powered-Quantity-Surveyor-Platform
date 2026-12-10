import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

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
vi.mock("@clerk/react", () => ({
  useAuth: () => ({
    getToken: vi.fn(async () => null),
    isLoaded: true,
    isSignedIn: false,
  }),
  useClerk: () => ({
    openSignIn: vi.fn(),
  }),
}));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!window.ResizeObserver)
    (window as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("guardianposse-grid VerigateProduct — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../VerigateProduct");
    expect(() => render(React.createElement(C))).not.toThrow();
  });

  it("publishes the formal spec, pricing, downloads, and acceptance evidence", async () => {
    const { default: C } = await import("../VerigateProduct");
    const { container } = render(React.createElement(C));

    expect(screen.getByRole("heading", { name: /VeriGate Edge Evaluation Runtime/i })).toBeTruthy();
    expect(screen.getByText("$39,900")).toBeTruthy();
    expect(screen.getByText("$149,000")).toBeTruthy();
    
    // Check for specific scope claims
    expect(container.textContent).toContain("five deterministic checks");
    expect(container.textContent).toContain("Clean verified, drifted caveated, corrupted/injected rejected");
    expect(screen.getByRole("heading", { name: "Hub and Pi receipt provenance" })).toBeTruthy();
    expect(container.textContent).toContain("Owner-scoped native receipt re-verification");
    
    // Check exclusions
    expect(container.textContent).toContain("Media, video, and image sealing implementations are explicitly excluded");
    
    // Check specific pricing links
    const kit = screen.getByTestId("link-download-kit") as HTMLAnchorElement;
    expect(kit.getAttribute("href")).toBe(
      "/guardianposse-grid/downloads/verigate/0.1.0/verigate-edge-evaluation-runtime-0.1.0-linux.kit",
    );
    expect(kit.getAttribute("download")).toBe("verigate-edge-evaluation-runtime-0.1.0-linux.kit");
    expect((screen.getByTestId("link-download-signature") as HTMLAnchorElement).getAttribute("href")).toContain(
      ".kit.sig",
    );
    expect((screen.getByTestId("link-download-installer") as HTMLAnchorElement).getAttribute("href")).toContain(
      "-install.sh",
    );
    expect((screen.getByTestId("link-download-installer-sha") as HTMLAnchorElement).getAttribute("href")).toContain(
      "-install.sh.sha256",
    );
    expect((screen.getByTestId("link-download-runbook") as HTMLAnchorElement).getAttribute("href")).toContain(
      "-INSTALL.md",
    );
    
    expect(screen.getByTestId("link-download-trust-key").textContent).toContain(
      "independently confirm before acceptance",
    );
    expect(container.textContent).toContain("production use excluded unless separately accepted");
  });
});
