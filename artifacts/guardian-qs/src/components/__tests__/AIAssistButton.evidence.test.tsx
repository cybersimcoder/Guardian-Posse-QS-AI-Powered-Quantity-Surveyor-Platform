import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AIAssistButton } from "../AIAssistButton";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/aiFetch", () => ({ safeFetchJson: request }));
vi.mock("@/lib/aiConfig", () => ({
  useEscalatingAiLoadingMessage: () => ({ loadingMessage: "Drafting", elapsedSec: 0 }),
}));
afterEach(() => { cleanup(); request.mockReset(); });

const draft = { draft: "A draft for human review.", confidence: "high", dataUsed: [], missingData: [] };
const evidence = {
  configuredProvider: "local", modelIdentity: "UNMEASURED", modelLabelAgreement: "DIFFERENT",
  observationSha256: "a".repeat(64), auditPersistence: "RECORDED",
};
async function generate(value: unknown) {
  request.mockResolvedValueOnce(value);
  const onApply = vi.fn();
  render(<AIAssistButton documentType="psdar" sectionId="phase1" fieldLabel="Activities" onApply={onApply} />);
  fireEvent.click(screen.getByRole("button", { name: "AI Draft" }));
  await screen.findByText(draft.draft);
  return onApply;
}

describe("AI drafting evidence and human authority", () => {
  it("separates model confidence from measured identity and requires explicit application", async () => {
    const onApply = await generate({ ...draft, inferenceEvidence: evidence });
    expect(screen.getByText("high model-reported confidence")).toBeTruthy();
    expect(screen.getByText(/Mathematical correctness and model identity are not verified/)).toBeTruthy();
    expect(screen.getByText(/write confirmed/)).toBeTruthy();
    expect(screen.getByText(/Reported model label differs/)).toBeTruthy();
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Apply to field" }));
    expect(onApply).toHaveBeenCalledWith(draft.draft);
  });
  it.each([
    ["UNAVAILABLE", /unavailable; draft remains usable/],
    ["OUTCOME_UNKNOWN", /write outcome unknown; no automatic retry/],
  ])("keeps an advisory draft usable with audit state %s", async (auditPersistence, message) => {
    await generate({ ...draft, inferenceEvidence: { ...evidence, auditPersistence } });
    expect(screen.getByText(message as RegExp)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Apply to field" }).hasAttribute("disabled")).toBe(false);
  });
  it("does not infer evidence from an older response that omitted it", async () => {
    await generate(draft);
    expect(screen.getByText(/Inference execution evidence is unavailable/)).toBeTruthy();
  });
});
