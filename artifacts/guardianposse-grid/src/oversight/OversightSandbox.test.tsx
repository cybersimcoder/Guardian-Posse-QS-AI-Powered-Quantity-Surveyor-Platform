import "@testing-library/jest-dom/vitest";
import { webcrypto } from "node:crypto";
import { Blob as NodeBlob } from "node:buffer";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OversightSandbox from "./OversightSandbox";
import { canonicalRequest, requests } from "./model";

beforeEach(() => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  vi.spyOn(globalThis, "fetch").mockRejectedValue(Error("Live networking prohibited in this test"));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const note = () => fireEvent.change(screen.getByLabelText("Rehearsal reason"), {
  target: { value: "Reviewed the synthetic fixture evidence only." },
});
const ready = () => waitFor(() => expect(screen.getByRole("button", { name: "Approve rehearsal" })).toBeEnabled());

describe("fixture-only review desk", () => {
  it("separates GP_RTOS source evidence from formal proofs and runtime qualification", async () => {
    render(<OversightSandbox />); await ready();
    expect(screen.getByRole("link", { name: "GP_RTOS evidence" })).toHaveAttribute("href", "#gp-rtos");
    expect(screen.getByRole("heading", { name: "GP_RTOS runtime evidence" })).toBeInTheDocument();
    expect(screen.getByText(/MIT-licensed FreeRTOS/)).toHaveTextContent("not an independent GuardianPosse kernel");
    expect(screen.getByText(/runtime execution unverified/)).toBeInTheDocument();
    for (const name of ["Run GP_RTOS harness — unavailable", "Import runtime receipts — unavailable"])
      expect(screen.getByRole("button", { name })).toBeDisabled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
  it("labels scope and keeps every live control disabled", async () => {
    render(<OversightSandbox />); await ready();
    expect(screen.getByText("Sandbox only. Nothing here authorizes execution.")).toBeInTheDocument();
    for (const name of ["Run proofs — unavailable", "Restart Hub — unavailable", "Connect live Hub — unavailable"])
      expect(screen.getByRole("button", { name })).toBeDisabled();
    expect(screen.getByText("No validated completion evidence loaded")).toBeInTheDocument();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
  it("requires a reason, records approval rehearsal and prevents repeated decisions", async () => {
    render(<OversightSandbox />); await ready();
    fireEvent.click(screen.getByRole("button", { name: "Approve rehearsal" }));
    expect(await screen.findByText("Enter a rehearsal reason of 10–500 characters")).toBeInTheDocument();
    note(); fireEvent.click(screen.getByRole("button", { name: "Approve rehearsal" }));
    expect(await screen.findByText("APPROVED FOR REHEARSAL ONLY", { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve rehearsal" })).not.toBeInTheDocument();
    expect(screen.getByText("Authority: none · execution authorized: false")).toBeInTheDocument();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
  it("blocks approval for incomplete evidence but accepts an evidence-request rehearsal", async () => {
    render(<OversightSandbox />); await ready();
    fireEvent.click(screen.getByRole("button", { name: /Review stopped Hub service/ }));
    expect(screen.getByRole("button", { name: "Approve rehearsal" })).toBeDisabled();
    expect(screen.getByText("Approval rehearsal blocked")).toBeInTheDocument();
    note(); fireEvent.click(screen.getByRole("button", { name: "Request more evidence" }));
    expect(await screen.findByText("Recorded: MORE EVIDENCE REQUESTED")).toBeInTheDocument();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
  it("records rejection and clears decisions when reset or remounted", async () => {
    const view = render(<OversightSandbox />); await ready();
    note(); fireEvent.click(screen.getByRole("button", { name: "Reject rehearsal" }));
    expect(await screen.findByText("REJECTED · REHEARSAL", { exact: false })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset rehearsal" }));
    await ready(); expect(screen.queryByText("REJECTED · REHEARSAL", { exact: false })).not.toBeInTheDocument();
    note(); fireEvent.click(screen.getByRole("button", { name: "Approve rehearsal" }));
    await screen.findByText("APPROVED FOR REHEARSAL ONLY", { exact: false });
    view.unmount(); render(<OversightSandbox />); await ready();
    expect(screen.queryByText("APPROVED FOR REHEARSAL ONLY", { exact: false })).not.toBeInTheDocument();
  });
  it("enforces expiry when the synthetic clock advances", async () => {
    render(<OversightSandbox />); await ready();
    fireEvent.click(screen.getByRole("button", { name: "Advance scenario 15 min" }));
    expect(screen.getByRole("button", { name: "Approve rehearsal" })).toBeDisabled();
    expect(screen.getByText("Request expired at the scenario clock")).toBeInTheDocument();
  });
  it("does not call live APIs or persist review state", async () => {
    const local = vi.spyOn(Storage.prototype, "setItem");
    render(<OversightSandbox />); await ready();
    note(); fireEvent.click(screen.getByRole("button", { name: "Approve rehearsal" }));
    await screen.findByText("APPROVED FOR REHEARSAL ONLY", { exact: false });
    expect(local).not.toHaveBeenCalled(); expect(globalThis.fetch).not.toHaveBeenCalled();
  });
  it("fails closed if request hashing is unavailable", async () => {
    vi.spyOn(webcrypto.subtle, "digest").mockRejectedValue(Error("Synthetic digest failure"));
    render(<OversightSandbox />);
    expect(await screen.findByText("UNAVAILABLE — review blocked")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve rehearsal" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reject rehearsal" })).toBeDisabled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
  it("cancels an in-flight decision when its scenario clock changes", async () => {
    render(<OversightSandbox />); await ready(); note();
    const bytes = await webcrypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalRequest(requests[0])));
    let release!: (value: ArrayBuffer) => void;
    vi.spyOn(webcrypto.subtle, "digest").mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
    fireEvent.click(screen.getByRole("button", { name: "Approve rehearsal" }));
    fireEvent.click(screen.getByRole("button", { name: "Advance scenario 15 min" }));
    release(bytes);
    expect(await screen.findByText("Review changed; inspect the request again before deciding")).toBeInTheDocument();
    expect(screen.queryByText("Recorded: APPROVED FOR REHEARSAL ONLY")).not.toBeInTheDocument();
  });
  it("downloads only a non-authoritative rehearsal schema", async () => {
    const create = vi.fn((_blob: unknown) => "blob:fixture-report");
    vi.stubGlobal("Blob", NodeBlob);
    vi.stubGlobal("URL", class extends URL {
      static createObjectURL = create;
      static revokeObjectURL = vi.fn();
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<OversightSandbox />); await ready();
    fireEvent.click(screen.getByRole("button", { name: "Download rehearsal JSON" }));
    const blob = create.mock.calls[0]?.[0] as unknown as NodeBlob;
    const report = JSON.parse(await blob.text());
    expect(report).toMatchObject({
      schema: "gp.lsoa.oversight-rehearsal.v1", source: "fixture", authority: "none",
      executionAuthorized: false, kernelChecked: false, nativeHardwareVerified: false,
    });
    expect(click).toHaveBeenCalledOnce();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
