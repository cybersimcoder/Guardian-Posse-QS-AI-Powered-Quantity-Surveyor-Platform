/**
 * Smoke test — Guardian QS Attestation Page
 *
 * AttestationPage.tsx fetches attestation data for a receiptId from wouter useParams.
 * Stubs useParams + fetch to get into the loading state.
 */

import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

beforeAll(() => {
  // Return a never-resolving promise to keep component in loading state
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
});

afterEach(cleanup);

vi.mock("wouter", () => ({
  Link:      ({ children, href }: { children: React.ReactNode; href: string }) =>
               <a href={href}>{children}</a>,
  useParams: () => ({ receiptId: "test-receipt-123" }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

let AttestationPage: React.ComponentType;
async function getComponent() {
  if (!AttestationPage) {
    const mod = await import("../AttestationPage");
    AttestationPage = mod.default;
  }
  return AttestationPage;
}

describe("AttestationPage — smoke (loading state)", () => {
  it("renders without throwing in loading state", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows the loading/verifying indicator", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    // Loading state shows "Verifying attestation…"
    expect(body).toMatch(/Verif|Loading|attestation/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
