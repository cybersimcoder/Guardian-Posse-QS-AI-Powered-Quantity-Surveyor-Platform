import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CMMC_L2_PRACTICES } from "@workspace/cmmc-l2-practices";
const mocks = vi.hoisted(() => ({ fetch: vi.fn(), token: "synthetic-token" as string | null, scope: "actor-a", clerk: false }));
vi.mock("@workspace/api-client-react", () => ({ customFetch: mocks.fetch, getAskEvidenceJacobUrl: () => "/api/evidence/jacob/ask" }));
vi.mock("@/lib/api", () => ({ getStoredToken: () => mocks.token, getApiBase: () => "", apiHeaders: () => ({ Authorization: "Bearer synthetic-token", "Content-Type": "application/json" }) }));
vi.mock("@/lib/cyberSourcesApi", () => ({ useSessionScope: () => mocks.scope }));
vi.mock("@/lib/auth", () => ({ hasClerkProviderConfig: () => mocks.clerk }));
vi.mock("@/components/SignInModal", () => ({ default: ({ open }: { open: boolean }) => open ? <div role="dialog">Existing sign-in flow</div> : null }));
import JacobEvidence from "../JacobEvidence";
import { JacobEvidenceQuestion } from "@/components/JacobEvidenceQuestion";

const reply = { answer: "Prepare an approved boundary and operating evidence.", gather: ["Approved inventory"], examine: "Check the approved scope.", interview: "Ask its owner.", test: "Demonstrate an authorized synthetic workflow.", gaps: ["No customer evidence reviewed."], sourceIds: ["l2-guide"], notice: "Preparation only; not a finding.", generatedAt: "2026-11-30T00:00:00Z", providerMode: "local", assessmentDecision: false, evidenceRead: false };
function question() { return screen.getByRole("textbox", { name: /general preparation question/i }); }
function ask() { return screen.getByRole("button", { name: "Ask Jacob" }) as HTMLButtonElement; }
function prepare() {
  fireEvent.change(question(), { target: { value: "How should I gather useful operating evidence?" } });
  fireEvent.click(screen.getByRole("checkbox"));
}
beforeEach(() => {
  mocks.fetch.mockReset(); mocks.token = "synthetic-token"; mocks.scope = "actor-a"; mocks.clerk = false;
  window.history.replaceState(null, "", "/jacob");
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe("Jacob evidence guide", () => {
  it("keeps all 110 requirement entries available without canned findings and supports topic search", () => {
    render(<JacobEvidence />);
    expect(screen.getAllByRole("option")).toHaveLength(110);
    expect(screen.queryByText("MET", { exact: true })).toBeNull();
    fireEvent.change(screen.getByRole("searchbox", { name: /Search evidence guidance/ }), { target: { value: "hashing" } });
    expect(screen.getByRole("button", { name: /hash/i })).toBeTruthy();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("opens a FedRAMP deep link and keeps legacy/current references separate", async () => {
    window.history.replaceState(null, "", "/jacob?track=fedramp&topic=fedramp");
    render(<JacobEvidence />);
    await waitFor(() => expect(screen.getByTestId("button-track-fedramp").getAttribute("aria-pressed")).toBe("true"));
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getAllByText("Legacy reference").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Prepare FedRAMP evidence for the right path" })).toBeTruthy();
  });
  it("downloads a source-linked draft request without reading evidence or making a request", async () => {
    let captured: Blob | undefined;
    vi.spyOn(URL, "createObjectURL").mockImplementation(blob => { captured = blob as Blob; return "blob:preparation"; });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<JacobEvidence />);
    fireEvent.click(screen.getAllByRole("option")[0]!);
    fireEvent.click(screen.getByRole("button", { name: /Download preparation checklist/ }));
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsText(captured!);
    });
    expect(text).toContain(CMMC_L2_PRACTICES[0]!.id);
    expect(text).toContain("DRAFT PREPARATION CHECKLIST");
    expect(text).toContain("https://dodcio.defense.gov/");
    expect(text).toContain("not approved evidence");
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
describe("Jacob general question boundary", () => {
  it("requires sign-in and leaves public guidance available", () => {
    mocks.token = null;
    render(<JacobEvidenceQuestion track="cmmc-l2" topicId="scope" />);
    fireEvent.click(screen.getByRole("button", { name: "Sign in to ask Jacob" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect((question() as HTMLTextAreaElement).disabled).toBe(true);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("requires public-only confirmation and sends selected context without private records", async () => {
    mocks.fetch.mockResolvedValue(reply);
    render(<JacobEvidence questionPanel={context => <JacobEvidenceQuestion {...context} />} />);
    fireEvent.click(screen.getAllByRole("option")[0]!);
    fireEvent.change(question(), { target: { value: "How should I gather useful operating evidence?" } });
    expect(ask().disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(ask());
    await screen.findByRole("article", { name: "Jacob preparation answer" });
    const [url, options] = mocks.fetch.mock.calls[0]!;
    expect(url).toBe("/api/evidence/jacob/ask");
    expect(JSON.parse(options.body)).toEqual({ question: "How should I gather useful operating evidence?", track: "cmmc-l2", topicId: "scope", requirementId: CMMC_L2_PRACTICES[0]!.id, publicQuestionConfirmed: true });
    expect(screen.getByText(/Configured local model/)).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-track-fedramp"));
    expect(screen.queryByRole("article", { name: "Jacob preparation answer" })).toBeNull();
    expect((question() as HTMLTextAreaElement).value).toBe("");
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
  });
  it("reports unavailable answers without fabricating success", async () => {
    mocks.fetch.mockRejectedValue({ status: 503 });
    render(<JacobEvidenceQuestion track="cmmc-l1" topicId="scope" />);
    prepare(); fireEvent.click(ask());
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("article")).toBeNull();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
  it("cancels a pending request and clears the question on actor changes", async () => {
    mocks.fetch.mockImplementation(() => new Promise(() => {}));
    const view = render(<JacobEvidenceQuestion track="cmmc-l2" topicId="scope" />);
    prepare(); fireEvent.click(ask());
    const signal = mocks.fetch.mock.calls[0]![1].signal as AbortSignal;
    expect(signal.aborted).toBe(false);
    mocks.scope = "actor-b";
    view.rerender(<JacobEvidenceQuestion track="cmmc-l2" topicId="scope" />);
    expect(signal.aborted).toBe(true);
    expect((question() as HTMLTextAreaElement).value).toBe("");
  });
});
