import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import PiFleetDashboard from "./PiFleetDashboard";

const clerk = vi.hoisted(() => vi.fn());
vi.mock("@clerk/react", () => ({
  useAuth: clerk.mockImplementation(() => { throw Error("No hosted Clerk provider"); }),
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

it("requires a verified local administrator without calling Clerk or contacting a Pi", () => {
  localStorage.clear();
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  render(<PiFleetDashboard />);
  expect(screen.getByRole("heading", { name: "Local Hub sign-in required" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Sign in to the local Hub" })).toHaveAttribute("href", "/platform-login");
  expect(clerk).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
  expect(screen.queryByText(/all.*sealed/i)).not.toBeInTheDocument();
});

it.each(["viewer", "operator"])("does not treat a verified %s account as an administrator", async role => {
  localStorage.setItem("platform_token", "unit-test-session");
  const fetch = vi.fn().mockResolvedValue({
    ok: true, json: async () => ({ user: { id: "fixture-user", role } }),
  });
  vi.stubGlobal("fetch", fetch);
  render(<PiFleetDashboard />);
  expect(await screen.findByRole("heading", { name: "Hub administrator role required" })).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(String(fetch.mock.calls[0][0])).toMatch(/platform\/me$/);
  expect(clerk).not.toHaveBeenCalled();
});

it("renders a mocked local-admin fleet with unavailable dependencies without calling the hosted evidence exchange", async () => {
  localStorage.setItem("platform_token", "unit-test-session");
  const fetch = vi.fn(async (url: string | URL | Request) => ({
    ok: String(url).endsWith("platform/me"),
    status: String(url).endsWith("platform/me") ? 200 : 503,
    json: async () => String(url).endsWith("platform/me")
      ? { user: { id: "fixture-admin", role: "admin" } }
      : { error: "Unavailable test dependency" },
  }));
  vi.stubGlobal("fetch", fetch);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><PiFleetDashboard /></QueryClientProvider>);
  expect(await screen.findByText(/The hosted legacy evidence exchange is unavailable in this local view/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Open the local receipt ledger" })).toHaveAttribute("href", "/receipts");
  expect(clerk).not.toHaveBeenCalled();
  for (const [url] of fetch.mock.calls) {
    expect(String(url)).not.toMatch(/veri-gate\.replit\.app|auth\/exchange/);
  }
  client.clear();
});
