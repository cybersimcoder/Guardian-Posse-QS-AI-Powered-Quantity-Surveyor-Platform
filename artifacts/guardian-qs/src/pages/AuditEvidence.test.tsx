import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = { userId: "user-a", userEmail: "a@example.com", isLoaded: true, isSignedIn: true, apiSessionStatus: "ready" };
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ "Content-Type": "application/json", Authorization: "Bearer t" }) }));

import AuditEvidence from "./AuditEvidence";

const overview = {
  scope: "authenticated-account", storageMode: "hub-local", archiveDestination: "/hub/.nucleus/audit-archives", capturedAt: "2025-01-01T00:00:00Z",
  sources: [
    { id: "aur", label: "AUR receipts", destination: "audit_trail_receipts", status: "available", count: 37, truncated: false, limitation: "" },
    { id: "logs", label: "Native logs", destination: "GP_LOG_DIR", status: "unavailable", count: null, truncated: false, limitation: "Log directory unreadable" },
  ],
  limitations: [],
};
const archive = { id: "arc1", createdAt: "2025-01-01T00:00:00Z", sha256: "a".repeat(64), bytes: 120, storageMode: "hub-local", sourceCount: 4, status: "retained-with-gaps", auditEventRecorded: false };
let stored: typeof archive[] = [];
let postStatus = 201;
let unauthorized = false;

function respond(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }); }

beforeEach(() => {
  stored = []; postStatus = 201; unauthorized = false; auth.userId = "user-a"; auth.apiSessionStatus = "ready"; auth.isSignedIn = true;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (unauthorized) return respond({ error: "unauthorized" }, 401);
    if (url.endsWith("/api/audit-evidence")) return respond(overview);
    if (url.endsWith("/archives") && init?.method === "POST") {
      if (postStatus !== 201) return respond({ error: "storage failed" }, postStatus);
      stored.push(archive); return respond(archive, 201);
    }
    if (url.endsWith("/archives")) return respond({ archives: stored, truncated: false });
    if (url.endsWith("/verify")) return respond({ id: "arc1", checksumVerified: true, signatureVerified: false, receiptChainsVerified: false, bytes: 120, checkedAt: "2025-01-01T00:00:00Z" });
    return respond({}, 404);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function mount(qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  const utils = render(<QueryClientProvider client={qc}><AuditEvidence /></QueryClientProvider>);
  return { qc, ...utils };
}

describe("Audit & Evidence workspace", () => {
  it("does not request evidence until the API session is ready", async () => {
    auth.apiSessionStatus = "loading";
    const { qc, rerender } = mount();
    expect(screen.getByTestId("status-audit-session-loading")).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
    auth.apiSessionStatus = "ready";
    rerender(<QueryClientProvider client={qc}><AuditEvidence /></QueryClientProvider>);
    await screen.findByTestId("list-sources");
    expect(fetch).toHaveBeenCalled();
    auth.apiSessionStatus = "error";
    rerender(<QueryClientProvider client={qc}><AuditEvidence /></QueryClientProvider>);
    expect(screen.getByTestId("status-audit-session-unavailable")).toBeTruthy();
    expect(screen.queryByTestId("list-sources")).toBeNull();
  });
  it("disables snapshot creation when archive configuration is unavailable", async () => {
    const f = fetch as unknown as ReturnType<typeof vi.fn>;
    const original = f.getMockImplementation() as (url: string, init?: RequestInit) => Promise<Response>;
    f.mockImplementation(async (url: string, init?: RequestInit) => url.endsWith("/api/audit-evidence")
      ? respond({ ...overview, sources: [{ id: "archive-storage", label: "Archive destination configuration", destination: "Hosted private App Storage", status: "unavailable", count: null, truncated: false, limitation: "Not configured" }] })
      : original(url, init));
    mount();
    await screen.findByTestId("list-sources");
    expect((screen.getByTestId("button-create-archive") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("text-archive-storage-unavailable")).toBeTruthy();
  });
  it("shows API source gaps without inventing counts", async () => {
    mount();
    expect((await screen.findByTestId("status-source-logs")).textContent).toContain("unavailable");
    expect((screen.getByTestId("text-source-count-logs")).textContent).toContain("count not reported");
    expect((screen.getByTestId("text-source-count-aur")).textContent).toContain("37 rows");
    expect(screen.getByTestId("text-source-gaps")).toBeTruthy();
  });

  it("persists the created archive in history after reload", async () => {
    mount();
    expect(await screen.findByTestId("status-history-empty")).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-create-archive"));
    fireEvent.click(screen.getByTestId("button-confirm-create"));
    expect(await screen.findByTestId("status-saved")).toBeTruthy();
    expect(screen.getByTestId("text-audit-event-missing")).toBeTruthy();
    await screen.findByTestId("row-archive-arc1");
    cleanup();
    mount();
    expect(await screen.findByTestId("row-archive-arc1")).toBeTruthy();
  });

  it("does not claim success when storage fails", async () => {
    postStatus = 500;
    mount();
    await screen.findByTestId("status-history-empty");
    fireEvent.click(screen.getByTestId("button-create-archive"));
    fireEvent.click(screen.getByTestId("button-confirm-create"));
    expect((await screen.findByTestId("status-save-unconfirmed")).textContent).toContain("Save not confirmed");
    expect(screen.queryByTestId("status-saved")).toBeNull();
  });

  it("separates checksum readback from signature and receipt chains", async () => {
    stored = [archive];
    mount();
    fireEvent.click(await screen.findByTestId("button-verify-arc1"));
    expect((await screen.findByTestId("text-checksum-arc1")).textContent).toContain("matches");
    expect((screen.getByTestId("text-signature-arc1")).textContent).toContain("not verified");
    expect((screen.getByTestId("text-chains-arc1")).textContent).toContain("not verified");
  });

  it("refuses a download whose bytes do not match the record", async () => {
    stored = [archive];
    mount();
    const f = fetch as unknown as ReturnType<typeof vi.fn>;
    f.mockImplementationOnce(async () => new Response("short", { status: 200 }));
    fireEvent.click(await screen.findByTestId("button-download-arc1"));
    expect((await screen.findByTestId("text-row-error-arc1")).textContent).toContain("mismatch");
  });

  it("shows unauthorized errors with retry", async () => {
    unauthorized = true;
    mount();
    expect((await screen.findByTestId("text-history-error")).textContent).toContain("401");
    expect(screen.getByTestId("button-history-retry")).toBeTruthy();
  });

  it("clears prior account data on account change", async () => {
    stored = [archive];
    const { qc, rerender } = mount();
    await screen.findByTestId("row-archive-arc1");
    stored = []; auth.userId = "user-b";
    rerender(<QueryClientProvider client={qc}><AuditEvidence /></QueryClientProvider>);
    await waitFor(() => expect(screen.queryByTestId("row-archive-arc1")).toBeNull());
    await screen.findByTestId("status-history-empty");
    expect(qc.getQueryData(["audit-evidence", "user-a:a@example.com:unknown:0:ready", "archives"])).toBeUndefined();
    expect(qc.getQueryData(["audit-evidence", "user-b:a@example.com:unknown:0:ready", "archives"])).toBeDefined();
  });
});
