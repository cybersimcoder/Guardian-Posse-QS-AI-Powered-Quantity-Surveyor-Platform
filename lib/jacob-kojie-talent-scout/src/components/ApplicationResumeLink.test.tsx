// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ApplicationResumeLink } from "./ApplicationResumeLink";
import { searchVault, retainVaultApplicationResume, removeVaultApplicationResume } from "@/lib/api";

vi.mock("@/lib/api", () => ({
  searchVault: vi.fn(),
  retainVaultApplicationResume: vi.fn(),
  removeVaultApplicationResume: vi.fn(),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("application resume retention", () => {
  it("requires an explicit document selection and retention permission before sending", async () => {
    vi.mocked(searchVault).mockResolvedValue({ query: "", total: 1, results: [{
      key: "scout:12", source: "scout", id: 12, candidateName: "Candidate",
      filename: "candidate.pdf", email: "candidate@example.com", phone: null,
      skills: [], context: "", scoutId: 1, fitScore: null, createdAt: "", snippet: null,
    }] });
    vi.mocked(retainVaultApplicationResume).mockResolvedValue({ retainedAt: "", filename: "candidate.pdf" });
    const onChanged = vi.fn();
    render(<ApplicationResumeLink applicationId={42} retained={false} onChanged={onChanged} />);
    await screen.findByRole("option", { name: /Candidate — candidate.pdf/ });
    const submit = screen.getByRole("button", { name: /Retain candidate copy/ }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "scout:12" } });
    expect(submit.disabled).toBe(true);
    expect(retainVaultApplicationResume).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(submit);
    await waitFor(() => expect(retainVaultApplicationResume).toHaveBeenCalledWith(42, "scout", 12));
    await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
  });
  it("removes only the retained application copy after confirmation", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.mocked(removeVaultApplicationResume).mockResolvedValue({ removed: true });
    const onChanged = vi.fn();
    render(<ApplicationResumeLink applicationId={42} retained onChanged={onChanged} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove retained copy" }));
    await waitFor(() => expect(removeVaultApplicationResume).toHaveBeenCalledWith(42));
    await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
    expect(searchVault).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});