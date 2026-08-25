import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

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
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../SovereignCodebookSuite"); Cmp = m.default; }
  return Cmp;
}

describe("SovereignCodebookSuite — smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("does not show a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });

  it("posts the nuclear corpus sift to the API route and keeps a completed result visible", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => Promise.resolve({
      ok: true,
      status: 200,
      json: async () => url.includes("/corpora/profiles")
        ? { profiles: [] }
        : {
            ok: true,
            codebookId: "cb-nuclear-safety-v1.0.0-test",
            domainId: "nuclear-safety",
            version: "1.0.0",
            corpusProfile: { kind: "synthetic-provenance", corpusManifestHash: "a".repeat(64) },
            artifact: { schema: "cbs-codebook-artifact-v1", sha256: "b".repeat(64), entries: 256, custody: "source-bytes-not-in-response", codebookMode: "governance-only" },
            receipts: { "CBSSD-CR": "c".repeat(64) },
          },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const C = await load();
    render(<C />);

    fireEvent.click(screen.getByRole("button", { name: /sift profile-only simulation/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/cbs/sift"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ sourceMode: "profile-only", sampleCount: 100000, version: "1.0.0" }),
      }),
    ));
    expect(await screen.findByText(/Codebook created/i)).toBeTruthy();
    expect(screen.getByText(/source-bytes-not-in-response/i)).toBeTruthy();
  });

  it("submits only an approved profile reference, never corpus content", async () => {
    const approved = {
      corpusId: "c1",
      profileId: "nuclear-approved",
      profileVersion: "1.0.0",
      domainId: "nuclear-safety",
      approvalStatus: "approved",
      expiresAt: "2026-12-31T00:00:00.000Z",
      retentionUntil: "2026-12-31T00:00:00.000Z",
      purpose: "validated derivation",
      collectionMethod: "approved local staging",
      corpusManifestHash: "a".repeat(64),
      maxSampleCount: 500000,
      source: { bytes: 40, documentCount: 1, contentType: "application/json", sha256: "b".repeat(64) },
    };
    const fetchMock = vi.fn().mockImplementation((url: string) => Promise.resolve({
      ok: true,
      status: 200,
      json: async () => url.includes("/corpora/profiles")
        ? { profiles: [approved] }
        : {
            ok: true, codebookId: "cb-approved", domainId: "nuclear-safety", version: "1.0.0",
            corpusProfile: { kind: "approved-corpus", approvalStatus: "approved", profileId: approved.profileId, profileVersion: approved.profileVersion, corpusManifestHash: approved.corpusManifestHash },
            artifact: { schema: "cbs-codebook-artifact-v1", sha256: "c".repeat(64), entries: 256, custody: "source-bytes-not-in-response", codebookMode: "governance-only" },
            receipts: { "CBSSD-CR": "d".repeat(64) },
          },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const C = await load();
    render(<C />);

    await screen.findByRole("option", { name: /nuclear-approved v1\.0\.0/i });
    fireEvent.change(screen.getByLabelText(/approved corpus manifest/i), { target: { value: "nuclear-approved@1.0.0" } });
    fireEvent.click(screen.getByRole("button", { name: /sift approved corpus/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/cbs/sift"),
      expect.objectContaining({
        body: JSON.stringify({
          sourceMode: "approved-corpus",
          corpusProfileId: "nuclear-approved",
          corpusProfileVersion: "1.0.0",
          sampleCount: 100000,
          version: "1.0.0",
        }),
      }),
    ));
  });
});
