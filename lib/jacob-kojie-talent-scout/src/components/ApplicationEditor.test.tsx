// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApplicationEditor } from "./CandidateCareerWorkspace";

vi.mock("@/lib/api", () => ({ uploadMyResume: vi.fn(), uploadScoutResume: vi.fn(), API_BASE: "/api/" }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const app = { id: 5, jobId: null, jobTitle: "RCT", companyName: "Sellafield", resumeKey: "scout:1", resumeFilename: "a.pdf", status: "applied", notes: "n", appliedAt: "2024-02-03T00:00:00Z", updatedAt: "u", source: "operator_recorded" } as any;

describe("ApplicationEditor", () => {
  it("edits stage of a manual job then deletes after confirmation", async () => {
    const calls: { m: string; url: string; body?: string }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => { calls.push({ m: init?.method ?? "GET", url, body: init?.body as string }); return new Response("{}", { status: 200 }); }));
    const done = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><ApplicationEditor app={app} onDone={done} /></QueryClientProvider>);
    expect((screen.getByLabelText("Applied on") as HTMLInputElement).value).toBe("2024-02-03");
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "interview" } });
    fireEvent.click(screen.getByTestId("button-save-app-5"));
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(calls[0].m).toBe("PATCH");
    expect(JSON.parse(calls[0].body!)).toEqual({ status: "interview", notes: "n", appliedAt: "2024-02-03T00:00:00.000Z" });
    fireEvent.click(screen.getByTestId("button-remove-app-5"));
    expect(calls.length).toBe(1);
    fireEvent.click(screen.getByTestId("button-confirm-remove-app-5"));
    await waitFor(() => expect(calls.some((c) => c.m === "DELETE" && c.url.endsWith("applications/5"))).toBe(true));
  });
  it("shows a visible failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ message: "nope" }), { status: 500 })));
    render(<QueryClientProvider client={new QueryClient()}><ApplicationEditor app={app} onDone={() => {}} /></QueryClientProvider>);
    fireEvent.click(screen.getByTestId("button-save-app-5"));
    await waitFor(() => screen.getByRole("alert"));
    expect(screen.getByRole("alert").textContent).toContain("nope");
  });
});
