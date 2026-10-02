// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ContractKeysTab } from "../ProjectDetail";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("ProjectDetail customer contract keys", () => {
  it("issues a project-bound Pi key, shows the token once, and never stores it", async () => {
    localStorage.setItem("gp_session_token", "session-token");
    const storageWrite = vi.spyOn(Storage.prototype, "setItem");
    const namespace = "crm-project:42";
    const workspace = {
      customerName: "Acme Customer",
      projectId: 42,
      tenantId: namespace,
      governedProjectId: namespace,
      clients: [],
    };
    const issued = {
      clientId: "00000000-0000-4000-8000-000000000042",
      name: "Acme Customer Raspberry Pi",
      tenantId: namespace,
      allowedProjectIds: [namespace],
      scopes: ["governance:write", "governance:read"],
      expiresAt: "2027-09-04T00:00:00.000Z",
      keyId: "gpk_test",
      status: "ACTIVE",
      createdAt: "2026-09-04T00:00:00.000Z",
      token: "gpg_one_time_secret",
    };
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) =>
      new Response(JSON.stringify(init?.method === "POST" ? issued : workspace), {
        status: init?.method === "POST" ? 201 : 200,
        headers: { "Content-Type": "application/json" },
      }));
    vi.stubGlobal("fetch", fetchMock);

    render(<ContractKeysTab projectId={42} customerName="Acme Customer" />);
    await screen.findByText("No software keys issued for this customer.");
    expect(screen.getByDisplayValue("Acme Customer Raspberry Pi")).toBeTruthy();
    expect(screen.getByText((_text, element) => element?.textContent === `Tenant: ${namespace}`)).toBeTruthy();
    expect(screen.getByText((_text, element) => element?.textContent === `Governed project: ${namespace}`)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Issue key" }));
    await screen.findByText("Copy this token now — it will not be shown again");
    expect(screen.getByText("gpg_one_time_secret")).toBeTruthy();

    const issueCall = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(String(issueCall?.[0])).toContain("/api/crm/projects/42/contract-keys");
    expect(JSON.parse(String(issueCall?.[1]?.body))).toMatchObject({
      name: "Acme Customer Raspberry Pi",
      scopes: ["governance:write", "governance:read"],
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(storageWrite).not.toHaveBeenCalled();
    expect(localStorage.getItem("gpg_one_time_secret")).toBeNull();
  });
});