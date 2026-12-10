import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AddPiWizard, ManualRegisterForm, type SignedNodeIdentity } from "../PiFleetDashboard";

vi.mock("@/lib/api", () => ({ API_BASE: "/api/", LOCAL_HUB_MODE: false }));

afterEach(() => cleanup());

function renderManualForm(signedIdentities: SignedNodeIdentity[]) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
    ok: true,
    receipt: "registry-receipt",
  }), { status: 200, headers: { "Content-Type": "application/json" } }));
  render(
    <QueryClientProvider client={client}>
      <ManualRegisterForm
        onSuccess={vi.fn()}
        getToken={vi.fn().mockResolvedValue("operator-token")}
        signedIdentities={signedIdentities}
        signedIdentitiesLoading={false}
        signedIdentityError={null}
      />
    </QueryClientProvider>,
  );
  return fetchMock;
}

describe("Pi Fleet manual registration identity prefill", () => {
  it("prefills a unique registered signed identity without registering until explicitly requested", () => {
    const fetchMock = renderManualForm([
      { nodeId: "configured-sovereign-7", role: "sovereign", lastVerifiedAt: "2025-02-01T00:00:00Z" },
    ]);
    fireEvent.change(screen.getByLabelText("Pi role"), { target: { value: "sovereign" } });

    expect(screen.getByLabelText("Node ID *")).toHaveValue("configured-sovereign-7");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires selecting one of several signed identities and registers only after explicit submit", async () => {
    const fetchMock = renderManualForm([
      { nodeId: "sovereign-a", role: "sovereign", lastVerifiedAt: "2025-02-01T00:00:00Z" },
      { nodeId: "sovereign-b", role: "sovereign", lastVerifiedAt: "2025-03-01T00:00:00Z" },
    ]);
    fireEvent.change(screen.getByLabelText("Pi role"), { target: { value: "sovereign" } });

    expect(screen.getByLabelText("Node ID *")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Register" })).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Select registered signed identity"), { target: { value: "sovereign-a" } });
    expect(screen.getByLabelText("Node ID *")).toHaveValue("sovereign-a");
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Register" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith("/api/pi/register", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ nodeId: "sovereign-a", tier: "home" }),
    }));
  });

  it("offers canonical IDs only through an explicit new-install default action when no role identity is known", () => {
    const fetchMock = renderManualForm([]);
    fireEvent.change(screen.getByLabelText("Pi role"), { target: { value: "pentest" } });

    fireEvent.click(screen.getByRole("button", { name: "Use new-install default · pi2-pentesting" }));
    expect(screen.getByLabelText("Node ID *")).toHaveValue("pi2-pentesting");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires explicit identity selection in the Add Pi wizard when a role has multiple signed nodes", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      ticketId: "ticket-manual-fixture",
      nodeId: "sovereign-a",
      enrollmentToken: "ticket-fixture-never-real",
      issuedAt: "2099-01-01T00:00:00.000Z",
      expiresAt: "2099-01-01T00:30:00.000Z",
      oneTime: true,
    }), { status: 201, headers: { "Content-Type": "application/json" } }));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AddPiWizard
          onClose={vi.fn()}
          getToken={vi.fn().mockResolvedValue("operator-token")}
          signedIdentities={[
            { nodeId: "sovereign-a", role: "sovereign", lastVerifiedAt: "2025-02-01T00:00:00Z" },
            { nodeId: "sovereign-b", role: "sovereign", lastVerifiedAt: "2025-03-01T00:00:00Z" },
          ]}
          signedIdentitiesLoading={false}
          signedIdentityError={null}
        />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByText("Sovereign Pi"));

    expect(screen.getByLabelText("Select registered signed identity")).toHaveValue("");
    expect(screen.getByLabelText("Actual Pi node ID")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Issue one-time ticket →" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Use new-install default/ })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Select registered signed identity"), { target: { value: "sovereign-a" } });
    expect(screen.getByLabelText("Actual Pi node ID")).toHaveValue("sovereign-a");
    fireEvent.click(screen.getByRole("button", { name: "Issue one-time ticket →" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith("/api/telemetry/pi2/bootstrap-tokens", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ nodeId: "sovereign-a" }),
    }));
  });
});