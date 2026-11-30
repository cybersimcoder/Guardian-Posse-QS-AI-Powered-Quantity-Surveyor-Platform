import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useQuery: () => ({ data: undefined, isLoading: true, isError: false, isFetching: false }),
  useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/lib/api", () => ({
  getFpeHarvestDemoStatusQueryKey: (id: number) => ["fpeHarvestDemoStatus", id],
  useGetFpeHarvestDemoStatus: () => ({ data: undefined, isLoading: true, isError: false, isFetching: false }),
  useRequestFpeHarvestDemoAction: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDecideFpeHarvestDemoAction: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
  useParams: () => ({ id: "1" }),
}));

afterEach(cleanup);

describe("harvest-demo — smoke", () => {
  it("renders the operator-approved boundary without a runtime error overlay", async () => {
    const { default: HarvestDemo } = await import("../harvest-demo");
    render(<HarvestDemo />);
    expect(screen.getByText("FPE-HARVEST-Pi Governed Launch Console")).toBeTruthy();
    expect(screen.getByText("Human approval is a hard gate")).toBeTruthy();
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});