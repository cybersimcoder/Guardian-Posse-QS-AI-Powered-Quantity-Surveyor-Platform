// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OperationalLogExplanation } from "./OperationalLogExplanation";
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ Authorization: "Bearer synthetic-session" }) }));
const identity = vi.hoisted(() => ({ userEmail: "operator@example.test", userId: "operator", authSource: "platform", isSignedIn: true, apiSessionStatus: "ready" }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => identity }));
const answer = { eventId: 42, sourceTimestamp: "2026-11-11T12:00:00Z", nodeId: "pi-1", source: "pi-fleet",
  severity: "warn", sourceSha256: "a".repeat(64), generatedAt: "2026-11-11T12:01:00Z", model: "fixture-model",
  localOnly: true, advisoryOnly: true, inputTruncated: false, whatHappened: "The Pi reported a refused connection.",
  possibleCauses: ["The Hub listener may not be running."], suggestedChecks: ["Review the Hub service status."],
  limitation: "AI interpretation, not verified root cause. No repair ran." };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); identity.userEmail = "operator@example.test"; });
describe("plain-English log explanation", () => {
  it("runs only on demand and keeps original evidence separate from advisory output", async () => {
    const request = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(answer)));
    vi.stubGlobal("fetch", request);
    render(<><pre>Original log bytes</pre><OperationalLogExplanation eventId={42} eventVersion="one" /></>);
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Explain this log" }));
    expect(await screen.findByText(answer.whatHappened)).toBeTruthy();
    expect(screen.getByText("Original log bytes")).toBeTruthy();
    expect(screen.getByText("Possible causes — not confirmed")).toBeTruthy();
    expect(screen.getByText(answer.limitation)).toBeTruthy();
    expect(request.mock.calls[0][0]).toBe("/api/log-agg/explain");
    expect(JSON.parse(String((request.mock.calls[0][1] as RequestInit).body))).toEqual({ eventId: 42 });
  });
  it("reports unavailability honestly and allows retry without cloud fallback", async () => {
    const request = vi.fn().mockResolvedValueOnce(new Response("{}", { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(answer)));
    vi.stubGlobal("fetch", request);
    render(<OperationalLogExplanation eventId={42} eventVersion="one" />);
    fireEvent.click(screen.getByRole("button", { name: "Explain this log" }));
    expect((await screen.findByRole("alert")).textContent).toContain("No cloud fallback");
    fireEvent.click(screen.getByRole("button", { name: "Explain this log" }));
    expect(await screen.findByText(answer.whatHappened)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("discards late responses when the selected log changes", async () => {
    let resolve!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(done => { resolve = done; })));
    const view = render(<OperationalLogExplanation eventId={42} eventVersion="one" />);
    fireEvent.click(screen.getByRole("button", { name: "Explain this log" }));
    view.rerender(<OperationalLogExplanation eventId={43} eventVersion="two" />);
    resolve(new Response(JSON.stringify(answer)));
    await waitFor(() => expect((screen.getByRole("button", { name: "Explain this log" }) as HTMLButtonElement).disabled).toBe(false));
    expect(screen.queryByText(answer.whatHappened)).toBeNull();
  });
  it("rejects mismatched source responses and clears output when source bytes change", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...answer, eventId: 99 }))));
    const view = render(<OperationalLogExplanation eventId={42} eventVersion="one" />);
    fireEvent.click(screen.getByRole("button", { name: "Explain this log" }));
    expect((await screen.findByRole("alert")).textContent).toContain("invalid");
    view.rerender(<OperationalLogExplanation eventId={42} eventVersion="changed" />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("clears the explanation after a session identity change", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(answer))));
    const view = render(<OperationalLogExplanation eventId={42} eventVersion="one" />);
    fireEvent.click(screen.getByRole("button", { name: "Explain this log" }));
    expect(await screen.findByText(answer.whatHappened)).toBeTruthy();
    identity.userEmail = "another@example.test";
    view.rerender(<OperationalLogExplanation eventId={42} eventVersion="one" />);
    expect(screen.queryByText(answer.whatHappened)).toBeNull();
  });
});
