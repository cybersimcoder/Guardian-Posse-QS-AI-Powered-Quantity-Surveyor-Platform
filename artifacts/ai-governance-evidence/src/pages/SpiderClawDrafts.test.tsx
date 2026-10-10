import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import SpiderClawDrafts from "./SpiderClawDrafts";

vi.mock("@workspace/api-client-react", () => ({ isLocalOperatorAccessEnabled: () => true }));
vi.mock("@/lib/api", () => ({
  getApiBase: () => "",
  apiHeaders: () => ({ "Content-Type": "application/json", Authorization: "Bearer fixture" }),
}));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("SpiderClaw local report drafts", () => {
  it("creates the CMMC package, refreshes the saved list and selects the retained revision", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({
        id: "saved-ssp", reportType: "SSP", status: "DRAFT", htmlSha256: "a".repeat(64),
        receiptCount: 0, gapCount: 110, documents: [{ id: "saved-ssp" }, { id: "saved-poam" }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const onCreated = vi.fn().mockResolvedValue(undefined);
    render(<SpiderClawDrafts onCreated={onCreated} />);
    fireEvent.change(screen.getByLabelText("Package"), { target: { value: "cmmc-l2" } });
    fireEvent.change(screen.getByLabelText("Organization (operator-supplied)"), { target: { value: "Fixture org" } });
    fireEvent.change(screen.getByLabelText("System name"), { target: { value: "Fixture system" } });
    fireEvent.change(screen.getByLabelText("Handling classification (operator-supplied)"), { target: { value: "Fixture only" } });
    fireEvent.change(screen.getByLabelText("System boundary (operator-supplied)"), { target: { value: "Fixture boundary" } });
    fireEvent.click(screen.getByRole("button", { name: "Create and save draft" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith("saved-ssp"));
    expect(fetchMock).toHaveBeenCalledWith("/api/governance-report-workspaces/spiderclaw-drafts",
      expect.objectContaining({ method: "POST", body: JSON.stringify({
        kind: "cmmc-l2", organization: "Fixture org", system: "Fixture system",
        boundary: "Fixture boundary", classification: "Fixture only",
      }) }));
    expect(screen.getByRole("status").textContent).toContain("110 unassessed");
  });

  it("does not call a failed save a completed document", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 503,
      json: async () => ({ error: "Document store unavailable" }) }));
    const onCreated = vi.fn();
    render(<SpiderClawDrafts onCreated={onCreated} />);
    fireEvent.change(screen.getByLabelText("Organization (operator-supplied)"), { target: { value: "Fixture org" } });
    fireEvent.change(screen.getByLabelText("System name"), { target: { value: "Fixture system" } });
    fireEvent.change(screen.getByLabelText("Handling classification (operator-supplied)"), { target: { value: "Fixture only" } });
    fireEvent.change(screen.getByLabelText("System boundary (operator-supplied)"), { target: { value: "Fixture boundary" } });
    fireEvent.click(screen.getByRole("button", { name: "Create and save draft" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Document store unavailable"));
    expect(onCreated).not.toHaveBeenCalled();
  });
});
