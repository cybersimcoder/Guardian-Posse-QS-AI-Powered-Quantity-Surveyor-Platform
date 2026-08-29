/**
 * Smoke test — Guardian QS KojieHub page (static)
 */
import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

afterEach(cleanup);
vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({
    userEmail: "kojie@guardianposse.com",
    isLoaded: true,
    isSignedIn: true,
    apiSessionStatus: "ready",
    signOut: vi.fn(),
  }),
}));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
  useRoute: () => [false, {}],
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../KojieHub"); Cmp = m.default; }
  return Cmp;
}

describe("KojieHub — static smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("renders non-empty content", async () => {
    const C = await load();
    render(<C />);
    expect(document.body.textContent?.length ?? 0).toBeGreaterThan(20);
  });
  it("does not render a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
  it("keeps the authenticated Pen Testing Pi and HAK5 installer prominent", async () => {
    const C = await load();
    render(<C />);
    expect(screen.getByRole("heading", { name: "Pen Testing Pi + HAK5 integrations" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Generate Install Command" }).length).toBeGreaterThan(0);
  });
});
