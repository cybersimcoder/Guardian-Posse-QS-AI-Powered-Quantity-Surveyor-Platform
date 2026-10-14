import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FleetDashboardContent, clearOtherFleetDashboardOwners } from "../PiFleetDashboard";

vi.mock("../SignedFleetView", () => ({
  SignedFleetView: ({ fleet }: { fleet?: { nodes: { nodeId: string }[] } }) =>
    <div data-testid="owner-signed-roster">{fleet?.nodes.map(node => node.nodeId).join(",") ?? "awaiting signed fleet"}</div>,
}));
vi.mock("../Pi1GovernancePanel", () => ({
  Pi1GovernancePanel: ({ identities }: { identities: { nodeId: string }[] }) =>
    <div data-testid="owner-identities">{identities.map(identity => identity.nodeId).join(",") || "awaiting identities"}</div>,
}));
vi.mock("../FleetCapabilityBoard", () => ({ FleetCapabilityBoard: () => null }));
vi.mock("../GovernanceBaselinePanel", () => ({ GovernanceBaselinePanel: () => null }));
vi.mock("../HubEdgePresence", () => ({ HubEdgePresence: () => null }));
vi.mock("../OfficeFleetTelemetry", () => ({ OfficeFleetTelemetry: () => null }));
// This test targets owner-scoped fleet queries, not the independently tested
// admin ledger's Clerk exchange, polling and freshness lifecycle.
vi.mock("../VerigateOperationalEvidenceCard", () => ({ default: () => null }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Pi fleet direct account switch", () => {
  it("drops prior owner snapshots immediately while B is pending, then renders only B", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let resolveB: (() => void) | undefined;
    const waitForB = new Promise<void>(resolve => { resolveB = resolve; });
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const token = String((init?.headers as Record<string, string> | undefined)?.Authorization ?? "");
      const owner = token.includes("owner-b") ? "owner-b" : "owner-a";
      if (owner === "owner-b") await waitForB;
      const body = url.includes("pi/nodes") ? { nodes: [{ nodeId: `${owner}-manual`, tier: "home", crtaReceipt: "r", installedPackIds: [], firstBootAt: "2026-01-01" }] }
        : url.includes("signed-fleet/mine") ? { capturedAt: new Date().toISOString(), freshnessSeconds: 150, nodes: [{ nodeId: `${owner}-signed`, role: "sovereign", keyId: "key", lastVerifiedAt: null, lastReceivedAt: null, receiptHash: null, epochSeq: null, payload: null, status: "enrolled" }] }
        : url.includes("node-identities/mine") ? { identities: [{ nodeId: `${owner}-identity`, role: "sovereign", lastVerifiedAt: null }] }
        : { ok: false, posture: null };
      return { ok: true, json: async () => body };
    });
    vi.stubGlobal("fetch", fetchMock);
    const page = (owner: string) => <QueryClientProvider client={client}>
      <FleetDashboardContent getToken={async () => owner} isLoaded isSignedIn ownerSubject={owner} />
    </QueryClientProvider>;
    const { rerender } = render(page("owner-a"));
    await waitFor(() => expect(screen.getByTestId("row-manual-registry-owner-a-manual")).toBeVisible());
    await waitFor(() => expect(screen.getByTestId("owner-signed-roster")).toHaveTextContent("owner-a-signed"));
    await waitFor(() => expect(screen.getByTestId("owner-identities")).toHaveTextContent("owner-a-identity"));
    rerender(page("owner-b"));
    expect(screen.queryByTestId("row-manual-registry-owner-a-manual")).toBeNull();
    expect(screen.getByTestId("owner-signed-roster")).not.toHaveTextContent("owner-a-signed");
    expect(screen.getByTestId("owner-identities")).not.toHaveTextContent("owner-a-identity");
    await waitFor(() => {
      for (const root of ["pi-db-nodes", "pi-signed-fleet", "pi-signed-node-identities"]) {
        expect(client.getQueryData([root, "owner-a"])).toBeUndefined();
      }
    });
    resolveB?.();
    await waitFor(() => expect(screen.getByTestId("row-manual-registry-owner-b-manual")).toBeVisible());
    expect(screen.getByTestId("owner-signed-roster")).toHaveTextContent("owner-b-signed");
    expect(screen.getByTestId("owner-identities")).toHaveTextContent("owner-b-identity");
  });

  it("removes legacy owner-agnostic and other-owner cache entries on switch and logout", () => {
    const client = new QueryClient();
    for (const root of ["pi-db-nodes", "pi-signed-fleet", "pi-signed-node-identities"]) {
      client.setQueryData([root], { legacy: true });
      client.setQueryData([root, "owner-a"], { stale: true });
      client.setQueryData([root, "owner-b"], { valid: true });
    }
    clearOtherFleetDashboardOwners(client, "owner-b");
    for (const root of ["pi-db-nodes", "pi-signed-fleet", "pi-signed-node-identities"]) {
      expect(client.getQueryData([root])).toBeUndefined();
      expect(client.getQueryData([root, "owner-a"])).toBeUndefined();
      expect(client.getQueryData([root, "owner-b"])).toEqual({ valid: true });
    }
    clearOtherFleetDashboardOwners(client, null);
    for (const root of ["pi-db-nodes", "pi-signed-fleet", "pi-signed-node-identities"]) {
      expect(client.getQueryData([root, "owner-b"])).toBeUndefined();
    }
  });
});