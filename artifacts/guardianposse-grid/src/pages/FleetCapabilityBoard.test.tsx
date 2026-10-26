import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FleetCapabilityBoard } from "./FleetCapabilityBoard";
import { PRODUCT_IDS } from "./fleetCapabilityApi";
import type { SignedFleet } from "./signedFleet";

const date = "2026-05-05T12:00:00.000Z";
const capabilities = {
  capturedAt: date,
  historyTruncated: true,
  nodes: [
    { nodeId: "pi1", label: "Rack one", role: "sovereign", productIds: ["sovereign-pi"], revision: 3, updatedAt: date, retired: false },
    { nodeId: "pi9", label: "Spare", role: "planned", productIds: ["nucleus"], revision: 2, updatedAt: date, retired: true },
  ],
  catalog: PRODUCT_IDS.map(id => ({ id, label: id, controlBoundary: "Owner intent only" })),
  changes: [{ nodeId: "pi9", revision: 2, previousProductIds: ["nucleus"], productIds: ["nucleus"], action: "retire", actorSubject: "owner-subject-9", changedAt: date }],
};
const signed: SignedFleet = {
  capturedAt: date, freshnessSeconds: 150,
  nodes: [
    { nodeId: "pi1", keyId: "key-one", role: "sovereign", lastVerifiedAt: date, lastReceivedAt: date, receiptHash: "receipt-one", epochSeq: 1, payload: null, status: "online" },
    { nodeId: "pi2", keyId: "key-two", role: "pentest", lastVerifiedAt: null, lastReceivedAt: null, receiptHash: null, epochSeq: null, payload: null, status: "enrolled" },
  ],
};
function mount(fleet: SignedFleet | null = signed) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><FleetCapabilityBoard getToken={async () => "token"} enabled ownerSubject="owner-subject-9" signedFleet={fleet ?? undefined} /></QueryClientProvider>);
}
const response = (value: unknown) => ({ ok: true, json: async () => value });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("rendered capability board", () => {
  it("does not turn a partial API response into zero nodes; shows an actionable failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ capturedAt: date, nodes: [] })));
    mount();
    expect(await screen.findByTestId("status-capabilities-error")).toHaveTextContent("Invalid fleet capability response");
    expect(screen.queryByTestId("status-capabilities-empty")).toBeNull();
    expect(screen.getByTestId("button-retry-capabilities")).toBeVisible();
  });

  it("renders N signed and planned nodes, retired intent, truncated actor history, and unavailable sources independently", async () => {
    const withPi2 = { ...capabilities, nodes: [...capabilities.nodes, {
      nodeId: "pi3", label: "Campaign Pi", role: "pentest", productIds: ["pen-testing-pi"], revision: 1, updatedAt: date, retired: false,
    }] };
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(
      url.includes("fleet-capabilities") ? response(withPi2) : { ok: false, status: 503 },
    )));
    mount();
    await waitFor(() => expect(screen.getByTestId("node-capability-pi1")).toBeVisible());
    expect(screen.getByTestId("node-capability-pi2")).toHaveTextContent("No product configuration");
    expect(screen.getByTestId("node-capability-pi9")).toHaveTextContent("Retired configuration");
    expect(screen.getByTestId("node-capability-pi9")).toHaveTextContent("No signed identity");
    expect(screen.getByTestId("group-nucleus")).toHaveTextContent("0");
    expect(screen.getByTestId("product-gap-pi2-nucleus")).toHaveTextContent("No product-operation evidence");
    expect(screen.getByTestId("status-history-truncated")).toHaveTextContent("not a complete chain");
    expect(screen.getByText("Actor owner-subject-9")).toBeVisible();
    await waitFor(() => expect(screen.getByText(/Governance evidence unavailable/)).toBeVisible());
    expect(screen.getByText(/Action evidence unavailable/)).toBeVisible();
    expect(screen.getByTestId("node-capability-pi1")).toHaveTextContent("source unavailable");
    expect(screen.getByTestId("group-pen-testing-evidence")).toHaveTextContent("unknown");
    expect(screen.getByTestId("lane-pi2-evidence-pi3")).toHaveTextContent("Unknown · governance source unavailable");
  });

  it("keeps unresolved evidence sources visibly loading rather than claiming missing or zero", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) =>
      url.includes("fleet-capabilities") ? Promise.resolve(response(capabilities)) : new Promise(() => {}),
    ));
    mount(null);
    await waitFor(() => expect(screen.getByTestId("node-capability-pi1")).toBeVisible());
    expect(screen.getByTestId("node-capability-pi1")).toHaveTextContent("source loading");
    expect(screen.getByText(/Loading governance source; evidence and gaps unknown/)).toBeVisible();
    expect(screen.getByText(/Loading PCM source; actions unknown/)).toBeVisible();
    expect(screen.getByText(/Signed fleet unavailable; presence is unknown/)).toBeVisible();
  });

  it("separates configured nodes from bounded historical Pi2 receipts and unassigned Governor records", async () => {
    const withPi2 = { ...capabilities, nodes: [...capabilities.nodes, {
      nodeId: "pi3", label: "Campaign Pi", role: "pentest", productIds: ["pen-testing-pi"], revision: 1, updatedAt: date, retired: false,
    }] };
    const evidence = Array.from({ length: 6 }, (_, index) => ({
      sourceClass: "pi2_signed_evidence", trust: "verified_signed_owner_bound_evidence",
      nodeId: "pi3", campaignId: `campaign-${index}`, receiptHash: `receipt-${index}`,
      stage: "verified", recordedAt: date, recordId: `pi2-${index}`, mappingStatus: "unmapped",
    }));
    const governance = {
      capturedAt: date, freshnessSeconds: 150, gaps: [],
      events: [
        ...evidence,
        { ...evidence[0], recordId: "wrong-node", nodeId: "pi30" },
        { ...evidence[0], recordId: "wrong-trust", trust: "source_reported" },
        { ...evidence[0], recordId: "wrong-campaign", campaignId: undefined },
        { sourceClass: "governor_receipt", trust: "server_recorded_hash_chain", projectId: "project-x",
          receiptHash: "governor-hash", stage: "recorded", recordedAt: date, recordId: "governor-1", mappingStatus: "unmapped" },
      ],
    };
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(
      url.includes("fleet-capabilities") ? response(withPi2)
        : url.includes("governance-chain") ? response(governance) : { ok: false, status: 503 },
    )));
    mount(null);
    await waitFor(() => expect(screen.getByTestId("group-pen-testing-evidence")).toHaveTextContent("6 in returned window"));
    expect(screen.getByTestId("group-pen-testing-pi")).toHaveTextContent("1");
    expect(screen.getByTestId("lane-pi2-evidence-pi3")).toHaveTextContent("6 matching receipts");
    expect(screen.getAllByTestId(/^row-pi2-evidence-pi3-/)).toHaveLength(5);
    expect(screen.getByTestId("lane-pi2-evidence-pi3")).toHaveTextContent("Campaign campaign-0 · Receipt receipt-0");
    expect(screen.getByTestId("lane-pi2-evidence-pi3")).not.toHaveTextContent("wrong-node");
    expect(screen.getByTestId("lane-pi2-evidence-pi3")).toHaveTextContent("not hardware provenance");
    expect(screen.getByTestId("lane-governor-owner-wide")).toHaveTextContent("Project project-x · Receipt governor-hash");
    expect(screen.getByTestId("lane-governor-owner-wide")).toHaveTextContent("not attributed to any Pi");
    expect(screen.queryByTestId("lane-pi2-evidence-pi1")).toBeNull();
  });

  it("treats gapped Pi2 source totals as unknown while preserving explicitly observed historical receipts", async () => {
    const withPi2 = { ...capabilities, nodes: [...capabilities.nodes, {
      nodeId: "pi3", label: "Campaign Pi", role: "pentest", productIds: ["pen-testing-pi"], revision: 1, updatedAt: date, retired: false,
    }] };
    const governance = { capturedAt: date, freshnessSeconds: 150,
      events: [{ sourceClass: "pi2_signed_evidence", trust: "verified_signed_owner_bound_evidence",
        nodeId: "pi3", campaignId: "campaign-gapped", receiptHash: "receipt-gapped",
        stage: "verified", recordedAt: date, recordId: "record-gapped", mappingStatus: "unmapped" }],
      gaps: [{ sourceClass: "pi2_signed_evidence", transportStatus: "partial", provenanceStatus: "unknown", detail: "Partial window" }],
    };
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(
      url.includes("fleet-capabilities") ? response(withPi2)
        : url.includes("governance-chain") ? response(governance) : { ok: false, status: 503 },
    )));
    mount();
    await waitFor(() => expect(screen.getByTestId("group-pen-testing-evidence")).toHaveTextContent("total unknown"));
    expect(screen.getByTestId("lane-pi2-evidence-pi3")).toHaveTextContent("Total unknown: source gaps; 1 matching receipts observed");
    expect(screen.getByTestId("row-pi2-evidence-pi3-0")).toHaveTextContent("receipt-gapped");
    expect(screen.getByText(/Partial window/)).toBeVisible();
  });
});