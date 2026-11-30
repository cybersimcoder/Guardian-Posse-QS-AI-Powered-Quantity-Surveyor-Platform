import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const local = vi.hoisted(() => ({ on: true }));
vi.mock("@workspace/api-client-react", () => ({ isLocalOperatorAccessEnabled: () => local.on }));
vi.mock("@/lib/offline-recruiting", () => ({
  listOfflineRecruitingTasks: vi.fn(), createOfflineRecruitingTask: vi.fn(),
  reviewOfflineRecruitingTask: vi.fn(), cancelOfflineRecruitingTask: vi.fn(),
}));
import * as api from "@/lib/offline-recruiting";
import Page, { validateResult } from "@/pages/OfflineRecruiting";

const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);
beforeEach(() => { local.on = true; vi.clearAllMocks(); });

describe("OfflineRecruiting", () => {
  it("does not fetch when not local", () => {
    local.on = false; wrap();
    expect(screen.getByTestId("local-only-notice")).toBeTruthy();
    expect(api.listOfflineRecruitingTasks).not.toHaveBeenCalled();
  });
  it("shows error distinct from empty", async () => {
    (api.listOfflineRecruitingTasks as any).mockRejectedValue(new Error("boom")); wrap();
    expect(await screen.findByTestId("error-list")).toBeTruthy();
    expect(screen.queryByTestId("empty-tasks")).toBeNull();
  });
  it("shows empty", async () => {
    (api.listOfflineRecruitingTasks as any).mockResolvedValue([]); wrap();
    expect(await screen.findByTestId("empty-tasks")).toBeTruthy();
  });
  it("requires job text for match", async () => {
    (api.listOfflineRecruitingTasks as any).mockResolvedValue([]); wrap();
    fireEvent.change(screen.getByTestId("select-kind"), { target: { value: "match" } });
    fireEvent.change(screen.getByTestId("input-label"), { target: { value: "a" } });
    fireEvent.change(screen.getByTestId("input-resume-text"), { target: { value: "r" } });
    fireEvent.click(screen.getByTestId("button-queue"));
    expect((await screen.findByTestId("error-form")).textContent).toMatch(/Job text/);
    expect(api.createOfflineRecruitingTask).not.toHaveBeenCalled();
  });
  it("reloads saved result for review", async () => {
    (api.listOfflineRecruitingTasks as any).mockResolvedValue([{ id: "1", label: "L", kind: "outreach", status: "needs_review", result: { subject: "Hi", body: "B" }, error: null }]);
    wrap();
    fireEvent.click(await screen.findByTestId("button-open-1"));
    expect((screen.getByTestId("editor-result-1") as HTMLTextAreaElement).value).toContain("Hi");
  });
  it("validates schemas", () => {
    expect(validateResult("outreach", { subject: "a" })).toBeTruthy();
    expect(validateResult("match", { matchedSkills: [], missingSkills: [], assessment: "x" })).toBeNull();
  });
});
