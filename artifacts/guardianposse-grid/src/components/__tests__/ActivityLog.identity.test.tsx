import React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";

const clerk = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock("@clerk/react", () => ({ useAuth: clerk.useAuth }));
vi.mock("wouter", () => ({
  Link: ({ children, href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => React.createElement("a", { href, ...props }, children),
}));

import { ActivityLog } from "../ActivityLog";
import { ClerkActivityIdentityProvider } from "@/lib/activityIdentity";

const feed = (label: string) => ({
  generatedAt: "2026-12-05T00:00:00.000Z", routineCount24h: 0, limitation: "Read-only.",
  entries: [{ id: `audit:${label}`, occurredAt: "2026-12-04T10:00:00.000Z", actor: "You", sentence: `Record for ${label}.`,
    result: "recorded", approval: "not-shown", record: { label: "Audit event", app: "qs", path: "/audit-evidence" } }],
  sources: [{ id: "account-audit", label: "Your audit events", scope: "Your account only", state: "connected", detail: "", count: 1 }],
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); localStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); clerk.useAuth.mockReset(); });

const authHeader = (call: unknown[]) => ((call[1] as RequestInit).headers as Record<string, string>).Authorization;

describe("ActivityLog with a local Hub account", () => {
  it("sends the local account token and shows that account's records", async () => {
    localStorage.setItem("platform_token", "local-a");
    fetchMock.mockResolvedValueOnce(json(200, feed("a")));
    render(<ActivityLog />);
    expect(await screen.findByText("Record for a.")).toBeTruthy();
    expect(String(fetchMock.mock.calls[0][0])).toContain("command-center/activity");
    expect(authHeader(fetchMock.mock.calls[0])).toBe("Bearer local-a");
  });

  it("asks a signed-out visitor to sign in without calling the server", async () => {
    render(<ActivityLog />);
    expect(await screen.findByTestId("text-activity-signed-out")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explains a refused account instead of showing records", async () => {
    localStorage.setItem("platform_token", "disabled");
    fetchMock.mockResolvedValueOnce(json(403, { error: "platform_account_changed" }));
    render(<ActivityLog />);
    expect(await screen.findByTestId("text-activity-refused")).toBeTruthy();
    expect(screen.queryByTestId("list-activity")).toBeNull();
  });

  it("drops the previous account's records and reloads when the account changes", async () => {
    localStorage.setItem("platform_token", "local-a");
    fetchMock.mockResolvedValueOnce(json(200, feed("a")));
    let resolveB!: (r: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise<Response>(r => { resolveB = r; }));
    render(<ActivityLog />);
    expect(await screen.findByText("Record for a.")).toBeTruthy();
    localStorage.setItem("platform_token", "local-b");
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "platform_token" })); });
    await waitFor(() => expect(screen.queryByText("Record for a.")).toBeNull());
    expect(authHeader(fetchMock.mock.calls[1])).toBe("Bearer local-b");
    await act(async () => { resolveB(json(200, feed("b"))); });
    expect(await screen.findByText("Record for b.")).toBeTruthy();
  });
});

describe("ActivityLog with a hosted Clerk session", () => {
  const signedIn = (userId: string) => ({ isLoaded: true, isSignedIn: true, userId, sessionId: `sess_${userId}`, getToken: vi.fn(async () => `clerk-${userId}`) });

  it("exchanges the Clerk session for an API session, then reads the feed with it", async () => {
    localStorage.setItem("platform_token", "should-not-be-used");
    clerk.useAuth.mockReturnValue(signedIn("user_1"));
    fetchMock.mockResolvedValueOnce(json(200, { token: "api-1" })).mockResolvedValueOnce(json(200, feed("clerk")));
    render(<ClerkActivityIdentityProvider><ActivityLog /></ClerkActivityIdentityProvider>);
    expect(await screen.findByText("Record for clerk.")).toBeTruthy();
    expect(String(fetchMock.mock.calls[0][0])).toContain("auth/clerk-exchange");
    expect(authHeader(fetchMock.mock.calls[0])).toBe("Bearer clerk-user_1");
    expect(authHeader(fetchMock.mock.calls[1])).toBe("Bearer api-1");
  });

  it("shows the refused message when the exchange is rejected", async () => {
    clerk.useAuth.mockReturnValue(signedIn("user_2"));
    fetchMock.mockResolvedValueOnce(json(403, { error: "forbidden" }));
    render(<ClerkActivityIdentityProvider><ActivityLog /></ClerkActivityIdentityProvider>);
    expect(await screen.findByTestId("text-activity-refused")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks a signed-out Clerk visitor to sign in", async () => {
    clerk.useAuth.mockReturnValue({ isLoaded: true, isSignedIn: false, userId: null, sessionId: null, getToken: vi.fn() });
    render(<ClerkActivityIdentityProvider><ActivityLog /></ClerkActivityIdentityProvider>);
    expect(await screen.findByTestId("text-activity-signed-out")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("clears the feed when a different Clerk user signs in", async () => {
    clerk.useAuth.mockReturnValue(signedIn("user_1"));
    fetchMock.mockResolvedValueOnce(json(200, { token: "api-1" })).mockResolvedValueOnce(json(200, feed("one")));
    const view = render(<ClerkActivityIdentityProvider><ActivityLog /></ClerkActivityIdentityProvider>);
    expect(await screen.findByText("Record for one.")).toBeTruthy();
    clerk.useAuth.mockReturnValue(signedIn("user_9"));
    fetchMock.mockResolvedValueOnce(json(200, { token: "api-9" })).mockResolvedValueOnce(json(200, feed("nine")));
    view.rerender(<ClerkActivityIdentityProvider><ActivityLog /></ClerkActivityIdentityProvider>);
    expect(screen.queryByText("Record for one.")).toBeNull();
    expect(await screen.findByText("Record for nine.")).toBeTruthy();
    expect(authHeader(fetchMock.mock.calls[3])).toBe("Bearer api-9");
  });
});
