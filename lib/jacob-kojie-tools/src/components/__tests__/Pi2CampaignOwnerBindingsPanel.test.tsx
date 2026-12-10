import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import Pi2CampaignOwnerBindingsPanel from "../Pi2CampaignOwnerBindingsPanel";

const ownerId = "registered-owner-42";
const campaignId = "campaign-passive-17";
const binding = {
  campaignId,
  ownerId,
  boundBy: "gp-superadmin",
  createdAt: "2026-09-25T12:01:00.000Z",
  immutable: true,
};

function jsonResponse(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function emptyBindings() {
  return jsonResponse({ ok: true, bindings: [] });
}

function owners() {
  return jsonResponse({ ok: true, owners: [{ ownerId, activeNodes: 2 }] });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem("gp_token");
});

describe("Pi2 campaign-owner admission panel", () => {
  it("hides the form and does not disclose registered owners when either admin endpoint is forbidden", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async input =>
      String(input).endsWith("/owners")
        ? owners()
        : jsonResponse({ error: "forbidden" }, 403),
    );
    render(<Pi2CampaignOwnerBindingsPanel apiBase="/api-server" />);

    expect(await screen.findByTestId("pi2-binding-restricted")).toBeTruthy();
    expect(screen.queryByTestId("pi2-binding-form")).toBeNull();
    expect(screen.queryByText(ownerId)).toBeNull();
    expect(screen.queryByTestId("pi2-binding-list")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("requires in-app confirmation and posts the selected owner binding", async () => {
    localStorage.setItem("gp_token", "platform-admin-token");
    let created = false;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (init?.method === "POST") {
        created = true;
        return jsonResponse({ ok: true, campaignId, ownerId, mode: "passive", immutable: true }, 201);
      }
      if (url.endsWith("/owners")) return owners();
      return jsonResponse({ ok: true, bindings: created ? [binding] : [] });
    });
    render(<Pi2CampaignOwnerBindingsPanel apiBase="/api-server" />);

    expect(await screen.findByTestId("pi2-binding-form")).toBeTruthy();
    fireEvent.change(screen.getByTestId("pi2-binding-campaign-id"), { target: { value: campaignId } });
    fireEvent.change(screen.getByTestId("pi2-binding-owner"), { target: { value: ownerId } });
    fireEvent.click(screen.getByTestId("pi2-binding-review"));
    expect(await screen.findByTestId("pi2-binding-confirmation")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/permanent and cannot be unbound/i)).toBeTruthy();

    fireEvent.click(screen.getByTestId("pi2-binding-confirm"));
    expect(await screen.findByTestId("pi2-binding-result")).toBeTruthy();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5));
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(post).toBeTruthy();
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ campaignId, ownerId });
    expect((post?.[1]?.headers as Record<string, string>).Authorization).toBe("Bearer platform-admin-token");
    expect(screen.getByTestId("pi2-binding-list")).toBeTruthy();
    expect(screen.getByText(/Campaign bound to the selected fleet owner/)).toBeTruthy();
  });

  it("surfaces immutable binding conflicts without refreshing or claiming success", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      if (init?.method === "POST") return jsonResponse({ error: "campaign_already_bound_to_another_owner" }, 409);
      return String(input).endsWith("/owners")
        ? owners()
        : emptyBindings();
    });
    render(<Pi2CampaignOwnerBindingsPanel apiBase="" />);

    expect(await screen.findByTestId("pi2-binding-form")).toBeTruthy();
    fireEvent.change(screen.getByTestId("pi2-binding-campaign-id"), { target: { value: campaignId } });
    fireEvent.change(screen.getByTestId("pi2-binding-owner"), { target: { value: ownerId } });
    fireEvent.click(screen.getByTestId("pi2-binding-review"));
    fireEvent.click(await screen.findByTestId("pi2-binding-confirm"));

    expect(await screen.findByTestId("pi2-binding-result")).toHaveProperty("textContent", expect.stringMatching(/Conflict:.*immutable binding/));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(screen.getByTestId("pi2-binding-form")).toBeTruthy();
    expect(screen.queryByText(/Campaign bound to the selected fleet owner/)).toBeNull();
  });
});