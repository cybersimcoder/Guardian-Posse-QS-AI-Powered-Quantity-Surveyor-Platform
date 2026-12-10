import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

vi.mock("@/lib/api", () => ({
  useGetBsBaselines:      () => ({ data: { baselines: [] }, isLoading: false, refetch: vi.fn() }),
  useGetBsBaseline:       () => ({ data: { qa_history: [], documents: [] }, isLoading: false }),
  useBsUpload:            () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  useBsGenerate:          () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  useBsAsk:               () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  useBsGenerateRisks:     () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  useBsDeleteBaseline:    () => ({ mutate: vi.fn(), isPending: false }),
  useBsGenerateSchedule:  () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  useBsIndexCorpus:       () => ({ mutate: vi.fn(), isPending: false }),
  useGetBsDocument:       () => ({ data: null, isLoading: false }),
  useBsUpdateDocument:    () => ({ mutate: vi.fn(), isPending: false }),
  useBsDeleteDocument:    () => ({ mutate: vi.fn(), isPending: false }),
  useGetAiConfig:         () => ({ data: { isLocal: false } }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock("wouter", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Link: ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
  useLocation: () => ["/baseline-studio"],
}));

let BaselineStudio: React.ComponentType;
async function getComponent() {
  if (!BaselineStudio) {
    const mod = await import("../baseline-studio");
    BaselineStudio = mod.default;
  }
  return BaselineStudio;
}

describe("BaselineStudio — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const Cmp = await getComponent();
    expect(Cmp).toBeDefined();
  });

  it("renders the upload zone and empty state without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
    expect(document.body.textContent).toMatch(/Baseline Studio/i);
    expect(document.body.textContent).toMatch(/Upload/i);
  });
});
