// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
const spies = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("wouter", () => ({ useLocation: () => ["/jacob", spies.navigate] }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({}) }));
vi.mock("@/lib/aiConfig", () => ({ useAiLoadingMessage: () => ({ loadingMessage: "" }), AI_SLOW_MODEL_NOTICE: "" }));
vi.mock("@/lib/aiFetch", () => ({ safeFetchJson: async () => ({
  typeLabel: "Commercial", riskLevel: "LOW", riskColor: "teal", projectCode: "SYNTHETIC",
  suggestedName: "Synthetic test", boqTrades: [], photoStructure: [], agents: [],
  requiresMARSSIM: false, agentConsensus: { agreementLevel: "Not run", setupConfidence: 0, note: "Suggestions only" },
  onboardingChecklist: [],
}) }));
vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ open, children }: any) => open ? <div>{children}</div> : null,
  DialogContent: ({ children }: any) => <div>{children}</div>,
  DialogHeader: ({ children }: any) => <div>{children}</div>,
  DialogTitle: ({ children }: any) => <h2>{children}</h2>,
}));
import { NewProjectModal } from "../NewProjectModal";
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks(); localStorage.clear(); });
const nameField = () => screen.getByPlaceholderText("e.g. Elk Creek Generating Station Decommission Survey") as HTMLInputElement;
async function wizard(props: { navigateOnCreated?: boolean; onCreated?: (p: any) => void } = {}) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response('{"id":71,"name":"Synthetic test"}')));
  const view = render(<NewProjectModal open onClose={vi.fn()} loadLegacyKnowledgeBank={false} {...props} />);
  fireEvent.change(nameField(), { target: { value: "Synthetic test" } });
  fireEvent.click(screen.getByRole("button", { name: /Next: Project Type/ }));
  fireEvent.click(screen.getByRole("button", { name: /Commercial Construction/ }));
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Run AI Configuration/ })); });
  fireEvent.click(screen.getByRole("button", { name: /Confirm Configuration/ }));
  return view;
}
describe("Project creation workflow ownership", () => {
  it("does not import an unscoped legacy browser draft in Jacob", () => {
    localStorage.setItem("kojie_knowledge_bank", JSON.stringify({ entries: [], consolidated: { suggestedName: "Another workflow's private draft" } }));
    render(<NewProjectModal open onClose={vi.fn()} loadLegacyKnowledgeBank={false} />);
    expect(nameField().value).toBe("");
    expect(screen.getByTestId("notice-explicit-project-inputs")).toBeTruthy();
  });
  it("keeps the legacy tool's existing import behavior", () => {
    localStorage.setItem("kojie_knowledge_bank", JSON.stringify({ entries: [], consolidated: { suggestedName: "Legacy approved draft" } }));
    render(<NewProjectModal open onClose={vi.fn()} />);
    expect(nameField().value).toBe("Legacy approved draft");
  });
  it("leaves Jacob navigation to its creation callback without a delayed override", async () => {
    const created = vi.fn();
    await wizard({ navigateOnCreated: false, onCreated: created });
    expect(screen.getByText("Suggested Agents")).toBeTruthy();
    expect(screen.getByText("0 (not activated)")).toBeTruthy();
    expect(screen.queryByText(/Full Consensus/)).toBeNull();
    vi.useFakeTimers();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Create Project/ })); });
    expect(created).toHaveBeenCalledWith({ id: 71, name: "Synthetic test" });
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(spies.navigate).not.toHaveBeenCalled();
  });
  it("preserves the original tool's default redirect", async () => {
    await wizard();
    vi.useFakeTimers();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Create Project/ })); });
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(spies.navigate).toHaveBeenCalledWith("/projects/71");
  });
  it("cancels a pending redirect when the original modal unmounts", async () => {
    const view = await wizard();
    vi.useFakeTimers();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Create Project/ })); });
    view.unmount();
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(spies.navigate).not.toHaveBeenCalled();
  });
});
