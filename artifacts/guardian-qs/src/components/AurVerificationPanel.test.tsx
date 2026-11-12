import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AurVerificationPanel } from "./AurVerificationPanel";
const session = vi.hoisted(() => ({ userId: "fixture", userEmail: "fixture@example.invalid", authSource: "platform", apiSessionStatus: "ready" }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => session }));
vi.mock("@/lib/api", () => ({ apiHeaders: () => ({ Authorization: "Bearer fixture" }), getApiBase: () => "" }));
vi.mock("@/lib/hubUrl", () => ({ resolveHubUrl: (value: string) => value }));
vi.mock("./AurCustodyMonitorPanel", () => ({ AurCustodyMonitorPanel: () => null }));
const result = { verdict: "historical-gaps", cryptographicallyValid: false, completeForPinnedSnapshot: false,
  authenticatedSuffixForPinnedSnapshot: false, count: 300, verifiedCount: 250, unsignedCount: 50, missingKeyCount: 0,
  missingSourceCount: 0, apiBindingsChecked: 250, declarationOnlyCount: 50, authenticatedSuffixFromSerial: 51,
  authenticatedSuffixCount: 250, historicalSnapshotsVerified: 1, snapshotDigest: "a".repeat(64), historyDigest: "b".repeat(64),
  headCommitment: "c".repeat(64), pinStatus: "not-supplied", snapshotComplete: true, errors: [],
  limitations: ["Unsigned history stays unauthenticated."] };
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><AurVerificationPanel /></QueryClientProvider>);
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
describe("administrator AUR verification panel", () => {
  it("shows gaps and the signed suffix without declaring the whole history verified", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => result }));
    mount();
    expect(await screen.findByText("historical-gaps")).toBeTruthy();
    expect(screen.getByText("Whole snapshot authenticated and pin matched:").textContent).toContain("No");
    expect(screen.getByText("51")).toBeTruthy();
    expect(screen.getByText("Unsigned history stays unauthenticated.")).toBeTruthy();
  });
  it("shows administrator denial and does not display successful results", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 403 }));
    mount(); expect((await screen.findByRole("alert")).textContent).toContain("Administrator access is required");
    expect(screen.queryByLabelText("Receipt verification results")).toBeNull();
  });
  it("validates the pin and submits only a valid public digest", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => result }); vi.stubGlobal("fetch", fetcher);
    mount(); await screen.findByText("historical-gaps");
    fireEvent.change(screen.getByLabelText("Independently retained snapshot digest (optional)"), { target: { value: "not-a-digest" } });
    expect((screen.getByRole("button", { name: "Verify complete snapshot" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Independently retained snapshot digest (optional)"), { target: { value: "a".repeat(64) } });
    fireEvent.click(screen.getByRole("button", { name: "Verify complete snapshot" }));
    await waitFor(() => expect(fetcher.mock.calls.some(call => String(call[0]).includes(`expectedSnapshotDigest=${"a".repeat(64)}`))).toBe(true));
  });
  it("never accepts or downloads a partial export", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string) => Promise.resolve(url.includes("verification-bundle")
      ? { ok: true, text: async () => JSON.stringify({ schema: "gp.aur.verification-bundle.v1", snapshotDigest: "a".repeat(64), capture: { complete: false } }) }
      : { ok: true, json: async () => result })));
    mount(); await screen.findByText("historical-gaps");
    fireEvent.click(screen.getByRole("button", { name: "Download private verification bundle" }));
    expect((await screen.findByRole("alert")).textContent).toContain("No partial export was accepted");
  });
});
