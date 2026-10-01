/**
 * Module-integrity smoke test — ai-governance-evidence Packages
 * Covers authenticated snapshot fetch, digest verification, and auth-denial behavior.
 */
import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Packages from "../Packages";

const catalog = [{
  id: "cmmc-l2",
  label: "CMMC Level 2",
  desc: "Owner-scoped CMMC registry evidence.",
}];

const snapshot = {
  packageId: "GP-EP-CMMC-L2-4a983c24",
  snapshotId: "4a983c24-eceb-4d19-9d6d-a83d79580270",
  generatedAt: "2026-01-02T03:06:00.000Z",
  generatedBy: "Guardian Posse Evidence Package Service",
  domain: "cmmc-l2",
  label: "CMMC Level 2",
  description: "Owner-scoped CMMC registry evidence.",
  scope: { type: "authenticated-owner", ownerScopeId: "scope-hash" },
  content: {
    sourceCounts: { total: 1, built: 1, proposed: 0, synthetic: 0 },
    evidenceCount: 1,
    reviewedCount: 1,
    unreviewedCount: 0,
    observations: [{ sourceId: "cmmc-evidence-registry", artifactId: "artifact-1", controlId: "AC.L2-3.1.1" }],
    reviews: [{ sourceId: "cmmc-evidence-registry", controlId: "AC.L2-3.1.1", reviewState: "accepted" }],
    failures: [],
    freshness: {
      capturedAt: "2026-01-02T03:06:00.000Z",
      newestObservedAt: "2026-01-02T03:04:05.000Z",
      status: "not_assessed",
      receipt: null,
      limitation: "No signed freshness receipt is included.",
    },
    sources: [{
      id: "cmmc-evidence-registry",
      status: "Built",
      transportStatus: "available",
      recordCount: 1,
      capturedAt: "2026-01-02T03:06:00.000Z",
      observedAt: "2026-01-02T03:04:05.000Z",
      limitations: ["Evidence does not imply MET."],
    }],
    limitations: ["Evidence does not imply MET."],
    assessmentStatus: "not_assessed",
  },
  integrity: {
    algorithm: "SHA-256",
    digestBasisVersion: "gp-evidence-package-canonical-json/v2",
    digestScope: "complete package JSON, excluding only integrity.fullDigest",
    fullDigest: "a".repeat(64),
    signature: { status: "not-signed", algorithm: null, keyId: null },
  },
  disclaimer: "Not an assessment or certification.",
};

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(<QueryClientProvider client={queryClient}><Packages /></QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ai-governance-evidence Packages — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../Packages");
    expect(typeof mod.default).toBe("function");
  });

  it("fetches owner-bound details with the auth-worker session token and shows hash/signature separately", async () => {
    localStorage.setItem("gp_session_token", "signed-in-session-token");
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      requests.push({ url, init });
      if (url.endsWith("/api/evidence-packages")) return { ok: true, json: async () => ({ packages: catalog }) };
      if (url.includes("/snapshots/") && url.endsWith("/verify")) {
        return {
          ok: true,
          json: async () => ({
            snapshotId: snapshot.snapshotId,
            valid: true,
            hashVerified: true,
            expectedDigest: snapshot.integrity.fullDigest,
            actualDigest: snapshot.integrity.fullDigest,
            signatureStatus: "not-signed",
            signatureVerified: false,
            scopeVerified: true,
            digestBasisVersion: snapshot.integrity.digestBasisVersion,
            checkedAt: snapshot.generatedAt,
          }),
        };
      }
      return { ok: true, json: async () => snapshot };
    }));

    wrapper();
    await screen.findByText("1 evidence packages available");
    fireEvent.click(screen.getByRole("button", { name: /CMMC Level 2/ }));
    await screen.findByText("complete package JSON, excluding only integrity.fullDigest");
    expect(screen.getAllByText("1", { selector: ".font-mono.text-lg" })).toHaveLength(3);
    expect(screen.getAllByText("not_assessed").length).toBeGreaterThan(0);

    const detailRequest = requests.find(request => request.url.includes("/api/evidence-packages/cmmc-l2?"));
    expect(detailRequest?.init?.headers).toMatchObject({ Authorization: "Bearer signed-in-session-token" });
    expect(detailRequest?.init?.cache).toBe("no-store");

    fireEvent.click(screen.getByRole("button", { name: "Verify stored snapshot" }));
    await screen.findByText("Hash matches the complete stored package.");
    expect(screen.getByText(/Signature: not signed/)).toBeTruthy();
    expect(requests.some(request => request.url.endsWith(`/snapshots/${snapshot.snapshotId}/verify`))).toBe(true);
  });

  it("surfaces the authentication denial instead of rendering unauthenticated package data", async () => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/evidence-packages")) return { ok: true, json: async () => ({ packages: catalog }) };
      return { ok: false, status: 401, json: async () => ({ error: "unauthorized" }) };
    }));
    wrapper();
    await screen.findByText("1 evidence packages available");
    fireEvent.click(screen.getByRole("button", { name: /CMMC Level 2/ }));
    await screen.findByText("Failed to load package.");
    expect(screen.queryByText(snapshot.packageId)).toBeNull();
  });
});
