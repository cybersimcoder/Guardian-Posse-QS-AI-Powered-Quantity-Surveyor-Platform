import React from "react";
import { describe, it, expect, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen } from "@testing-library/react";

const auth = vi.hoisted(() => ({
  authSource: "clerk", isLoaded: true, isSignedIn: false,
  apiSessionStatus: "ready",
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
beforeEach(() => Object.assign(auth, { isLoaded: true, isSignedIn: false, apiSessionStatus: "ready" }));

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
  useSearch:   () => ({}),
}));

beforeAll(() => {
  if (typeof window !== "undefined" && !window.IntersectionObserver) {
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  }
  if (typeof window !== "undefined" && !window.EventSource) {
    (window as any).EventSource = class {
      constructor() {}
      addEventListener() {} removeEventListener() {} close() {}
      onmessage = null; onerror = null; onopen = null;
    };
  }
  if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
});
afterEach(cleanup);

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../PiTelemetry"); Cmp = m.default; }
  return Cmp;
}

describe("PiTelemetry — smoke", () => {
  it("renders configured hub telemetry without claiming LAN discovery", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
    expect(screen.getByText(/This dashboard does not perform LAN auto-discovery or direct peer-to-peer transport/i)).not.toBeNull();
  });
  it("does not show a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
  it("preserves Pi 1 and Pi 2 roles without inventing live presence or a Pi-to-Pi relay", async () => {
    const C = await load();
    render(<C />);
    expect(screen.getByText("Sovereign Pi 1")).toBeTruthy();
    expect(screen.getByText("Pen Testing Pi 2")).toBeTruthy();
    expect(screen.queryByText("Field Agent")).toBeNull();
    expect(screen.queryByText("Relay Gateway")).toBeNull();
    expect(screen.getAllByText("Configured role only")).toHaveLength(2);
    expect(screen.queryByText("Port not verified")).toBeNull();
    expect(screen.getByText(/open Pi Telemetry on the Mac Hub/)).toBeTruthy();
    expect(screen.getByText("Independent nodes")).toBeTruthy();
    expect(screen.queryByText(":8420")).toBeNull();
    expect(screen.queryByText(":8421")).toBeNull();
  });
  it("keeps the selected tab through same-account session renewal", async () => {
    const C = await load();
    const view = render(<C />);
    const tab = screen.getByRole("tab", { name: "FAM-PCT Patents" });
    fireEvent.click(tab);
    auth.apiSessionStatus = "loading";
    view.rerender(<C />);
    auth.apiSessionStatus = "ready";
    view.rerender(<C />);
    expect(tab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "FAM-PCT Patents" })).toBe(tab);
  });
  it("does not leave signed-out operators staring at a node-loading spinner", async () => {
    const C = await load();
    render(<C />);
    expect(screen.getByTestId("telemetry-nodes-session-unavailable").textContent).toContain("Node records have not been checked");
    expect(screen.queryByText("Loading nodes…")).toBeNull();
  });
  it("explains pending and failed API sessions instead of implying Pi discovery", async () => {
    const C = await load();
    auth.apiSessionStatus = "loading";
    const view = render(<C />);
    expect(screen.getByTestId("telemetry-nodes-session-loading")).toBeTruthy();
    expect(screen.queryByText("Loading nodes…")).toBeNull();
    auth.apiSessionStatus = "error";
    view.rerender(<C />);
    expect(screen.getByTestId("telemetry-nodes-session-unavailable")).toBeTruthy();
  });
});
