import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { VaultResumeEditor } from "./VaultResumeEditor";

const api = vi.hoisted(() => ({ update: vi.fn(), del: vi.fn() }));
vi.mock("@/lib/api", () => ({ updateVaultResumeMetadata: api.update, deleteVaultResume: api.del }));
const own = vi.hoisted(() => ({ k: "u1" }));
vi.mock("@/lib/recruiting-forward-plan", () => ({ ownerKey: () => own.k }));

const setup = (source: any = "scout", id: any = 7) => {
  const onSaved = vi.fn(), onDeleted = vi.fn();
  const ui = () => <VaultResumeEditor source={source} id={id} filename="a.pdf" notes="old" onSaved={onSaved} onDeleted={onDeleted} />;
  const { rerender } = render(ui());
  return { onSaved, onDeleted, switchOwner: (k: string) => { own.k = k; rerender(ui()); } };
};
beforeEach(() => { cleanup(); own.k = "u1"; api.update.mockReset(); api.del.mockReset(); });

describe("VaultResumeEditor", () => {
  it.each([["scout", 7], ["primary", "me"], ["application", 3]])("renames and clears notes for %s", async (s, id) => {
    api.update.mockResolvedValue({ metadata: { filename: "b.pdf", notes: "" } });
    const { onSaved } = setup(s, id);
    fireEvent.change(screen.getByTestId("input-vault-name"), { target: { value: " b.pdf " } });
    fireEvent.change(screen.getByTestId("input-vault-notes"), { target: { value: "" } });
    fireEvent.click(screen.getByTestId("button-vault-save"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ filename: "b.pdf", notes: "" }));
    expect(api.update).toHaveBeenCalledWith(s, id, { filename: "b.pdf", notes: "" });
  });
  it("shows save errors and keeps edits", async () => {
    api.update.mockRejectedValue(new Error("nope"));
    setup();
    fireEvent.change(screen.getByTestId("input-vault-notes"), { target: { value: "x" } });
    fireEvent.click(screen.getByTestId("button-vault-save"));
    expect((await screen.findByTestId("error-vault-save")).textContent).toBe("nope");
    expect((screen.getByTestId("input-vault-notes") as HTMLTextAreaElement).value).toBe("x");
  });
  it("blocks blank name", () => {
    setup();
    fireEvent.change(screen.getByTestId("input-vault-name"), { target: { value: "  " } });
    expect((screen.getByTestId("button-vault-save") as HTMLButtonElement).disabled).toBe(true);
  });
  it("requires confirmation to delete, then calls onDeleted", async () => {
    api.del.mockResolvedValue({ removed: true, historyPreserved: true });
    const { onDeleted } = setup();
    fireEvent.click(screen.getByTestId("button-vault-delete"));
    expect(api.del).not.toHaveBeenCalled();
    expect(screen.getByTestId("confirm-vault-delete").textContent).toMatch(/history.*kept/i);
    fireEvent.click(screen.getByTestId("button-vault-delete-confirm"));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(api.del).toHaveBeenCalledWith("scout", 7);
  });
  it("shows delete errors and does not close", async () => {
    api.del.mockRejectedValue(new Error("boom"));
    const { onDeleted } = setup();
    fireEvent.click(screen.getByTestId("button-vault-delete"));
    fireEvent.click(screen.getByTestId("button-vault-delete-confirm"));
    expect((await screen.findByTestId("error-vault-delete")).textContent).toBe("boom");
    expect(onDeleted).not.toHaveBeenCalled();
  });
});

 
describe("pending cleanup and account switch", () => {
  it("passes the real pending response to the parent", async () => {
    const res = { removed: true, historyPreserved: true, fileCleanupPending: true };
    api.del.mockResolvedValue(res);
    const { onDeleted } = setup();
    fireEvent.click(screen.getByTestId("button-vault-delete"));
    fireEvent.click(screen.getByTestId("button-vault-delete-confirm"));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(res));
  });
  it("drops late save and delete results after account switch", async () => {
    let done: (v: any) => void = () => {};
    api.update.mockReturnValue(new Promise((r) => { done = r; }));
    let doneDel: (v: any) => void = () => {};
    api.del.mockReturnValue(new Promise((r) => { doneDel = r; }));
    const { onSaved, onDeleted, switchOwner } = setup();
    fireEvent.change(screen.getByTestId("input-vault-notes"), { target: { value: "x" } });
    fireEvent.click(screen.getByTestId("button-vault-save"));
    switchOwner("u2");
    done({ metadata: { filename: "a.pdf", notes: "x" } });
    await new Promise((r) => setTimeout(r, 10));
    expect(onSaved).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("button-vault-delete"));
    fireEvent.click(screen.getByTestId("button-vault-delete-confirm"));
    switchOwner("u3");
    doneDel({ removed: true, historyPreserved: true, fileCleanupPending: true });
    await new Promise((r) => setTimeout(r, 10));
    expect(onDeleted).not.toHaveBeenCalled();
  });
});

describe("menu and Home removals", () => {
  const rd = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  it("AppLayout nav has no Scorecard", () => {
    expect(rd("./layout/AppLayout.tsx")).not.toMatch(/label:\s*"Scorecard"/);
  });
  it("Home has no Get Started or Bundle link", () => {
    const h = rd("../pages/Home.tsx");
    expect(h).not.toMatch(/Get Started/);
    expect(h).not.toMatch(/Bundle · CMMC/);
    expect(h).not.toMatch(/VirtuoCFO/);
  });
});
