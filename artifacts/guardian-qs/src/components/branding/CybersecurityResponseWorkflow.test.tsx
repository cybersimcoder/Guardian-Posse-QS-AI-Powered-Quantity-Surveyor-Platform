import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AuthContext } from "@/lib/authContext";
import { CybersecurityResponseWorkflow } from "./CybersecurityResponseWorkflow";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const owner = "owner@example.test", reviewer = "reviewer@example.test";
const now = new Date().toISOString();
const record = { id: "response-id", observationId: "observation-id", ownerEmail: owner,
  reviewerEmail: reviewer, action: "access_revoked", state: "unverified", proposedAt: now,
  assurance: "Independent human attestation" };
const session = (email: string) => ({ userEmail: email, isLoaded: true, isSignedIn: true,
  apiSessionStatus: "ready" as const, signOut: vi.fn(), getApiToken: async () => "test-session" });
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status,
  headers: { "Content-Type": "application/json" } });
function open() {
  fireEvent.click(screen.getByText("Private response approval & review"));
  // jsdom does not consistently implement native details toggling.
  const details = screen.getByText("Private response approval & review").closest("details")!;
  details.open = true;
  fireEvent(details, new Event("toggle"));
}
describe("private cybersecurity response workflow", () => {
  it("makes no private request or form visible to anonymous viewers", () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    render(<CybersecurityResponseWorkflow observationId="observation-id" />);
    expect(screen.queryByText("Private response approval & review")).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("submits publication consent and nomination without a caller-owned identity, then survives remount", async () => {
    let saved = false;
    const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
      expect(new Headers(init.headers).get("Authorization")).toBe("Bearer test-session");
      if (init.method === "POST") { saved = true; return json(record, 201); }
      return json(saved ? [record] : []);
    });
    vi.stubGlobal("fetch", fetcher);
    const view = render(<AuthContext.Provider value={session(owner)}><CybersecurityResponseWorkflow observationId="observation-id" /></AuthContext.Provider>);
    open();
    await waitFor(() => expect(fetcher).toHaveBeenCalled());
    fireEvent.change(screen.getByLabelText("Independent reviewer email"), { target: { value: reviewer } });
    fireEvent.click(screen.getByLabelText(/Publish only approved/));
    fireEvent.submit(screen.getByText("Propose response").closest("form")!);
    expect(await screen.findByText(/Response response-id/)).toBeTruthy();
    const post = fetcher.mock.calls.find(([, init]) => init.method === "POST")!;
    expect(JSON.parse(post[1].body as string)).toEqual({ observationId: "observation-id",
      reviewerEmail: reviewer, action: "access_revoked", publishApprovedMetadata: true });
    view.unmount();
    render(<AuthContext.Provider value={session(owner)}><CybersecurityResponseWorkflow /></AuthContext.Provider>);
    open();
    expect(await screen.findByText(/Response response-id/)).toBeTruthy();
  });
  it("requires explicit reviewer attestation and reflects the approved state after saving", async () => {
    let approved = false;
    const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
      if (init.method === "POST") { approved = true; return json({ ...record, state: "action_approved", approvedAt: now }); }
      return json([{ ...record, ...(approved ? { state: "action_approved", approvedAt: now } : {}) }]);
    });
    vi.stubGlobal("fetch", fetcher);
    render(<AuthContext.Provider value={session(reviewer)}><CybersecurityResponseWorkflow /></AuthContext.Provider>);
    open();
    const approve = await screen.findByText("Approve action metadata") as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/I independently reviewed/));
    fireEvent.click(approve);
    await waitFor(() => expect(screen.getByText("access revoked · action approved")).toBeTruthy());
    const post = fetcher.mock.calls.find(([, init]) => init.method === "POST")!;
    expect(JSON.parse(post[1].body as string)).toEqual({ action: "approve_action", attestation: true });
  });
  it("shows action failures and removes private records when the session changes", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) =>
      init.method === "POST" ? json({ error: "Response evidence store unavailable" }, 503) : json([record])));
    const view = render(<AuthContext.Provider value={session(owner)}><CybersecurityResponseWorkflow /></AuthContext.Provider>);
    open();
    fireEvent.click(await screen.findByText("Revoke response evidence"));
    expect((await screen.findByRole("alert")).textContent).toContain("store unavailable");
    view.rerender(<AuthContext.Provider value={{ ...session(""), isSignedIn: false }}><CybersecurityResponseWorkflow /></AuthContext.Provider>);
    expect(screen.queryByText(/owner@example.test/)).toBeNull();
    expect(screen.queryByText("Revoke response evidence")).toBeNull();
  });
});
