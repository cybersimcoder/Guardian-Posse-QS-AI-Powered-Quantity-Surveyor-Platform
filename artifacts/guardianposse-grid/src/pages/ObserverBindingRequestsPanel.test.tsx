// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";

const api = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), attest: vi.fn(), review: vi.fn(), withdraw: vi.fn(), pget: vi.fn(), local: { v: false } }));
vi.mock("@workspace/api-client-react", () => ({
  listObserverBindingRequests: api.list, createObserverBindingRequest: api.create, attestObserverBindingRequest: api.attest,
  reviewObserverBindingRequest: api.review, withdrawObserverBindingRequest: api.withdraw, getObserverPossession: api.pget,
  issueObserverPossessionChallenge: vi.fn(), submitObserverPossessionProof: vi.fn(),
}));
vi.mock("../lib/api", () => ({ get LOCAL_HUB_MODE() { return api.local.v; } }));
import { ObserverBindingRequestsPanel } from "./ObserverBindingRequestsPanel";

const H = "a".repeat(64);
const req = (o: Record<string, unknown> = {}) => ({
  id: "r1", ownerSubject: "clerk:own", reviewerSubject: "clerk:rev", sourceNodeId: "pi1", expectedSpkiSha256: H, localHostRef: "host", custodyPolicySha256: H,
  policyVersion: "gp-observer-human-review-v1", canonicalScope: "SCOPE-STRING", scopeDigest: H, status: "PENDING_REVIEW", createdAt: "c", expiresAt: "e",
  ownerAttestedAt: "t", reviewedAt: null, withdrawnAt: null, admission: "BLOCKED", underlyingReceiptVerification: "NOT_PERFORMED", qualificationGates: ["GATE_X"], ...o,
});
const list = (viewer: string, requests: unknown[] = [], hasMore = false) => ({ viewerSubject: viewer, requests, hasMore });
const getToken = () => Promise.resolve("tok");
const mount = (sub: string | null = "own", gt = getToken) => render(<ObserverBindingRequestsPanel getToken={gt} enabled={!!sub} ownerSubject={sub} />);

beforeEach(() => { cleanup(); vi.resetAllMocks(); api.local.v = false; });

describe("ObserverBindingRequestsPanel", () => {
  it("refuses in local hub mode without calls", () => {
    api.local.v = true; mount();
    expect(screen.getByTestId("obr-local-hub")).toBeTruthy();
    expect(api.list).not.toHaveBeenCalled();
  });
  it("denies on 403 and on viewer mismatch", async () => {
    api.list.mockRejectedValueOnce({ status: 403 }); mount();
    await screen.findByTestId("obr-denied");
    cleanup(); api.list.mockResolvedValueOnce(list("clerk:other", [req()])); mount();
    await screen.findByTestId("obr-mismatch");
    expect(screen.queryByTestId("obr-request-r1")).toBeNull();
  });
  it("shows 503 as unavailable", async () => {
    api.list.mockRejectedValueOnce({ status: 503 }); mount();
    await screen.findByTestId("obr-unavailable");
    expect(screen.queryByTestId("obr-empty")).toBeNull();
  });
  it("can explicitly retry after unavailable storage", async () => {
    api.list.mockRejectedValueOnce({ status: 503 }).mockResolvedValueOnce(list("clerk:own"));
    mount(); await screen.findByTestId("obr-unavailable");
    fireEvent.click(screen.getByText("Refresh"));
    expect((await screen.findByTestId("obr-viewer")).textContent).toBe("clerk:own");
  });
  it("refuses foreign records even when the response viewer matches", async () => {
    api.list.mockResolvedValue(list("clerk:own", [req({ ownerSubject: "clerk:foreign", reviewerSubject: "clerk:other" })]));
    mount(); await screen.findByTestId("obr-mismatch");
    expect(screen.queryByTestId("obr-request-r1")).toBeNull();
  });
  it("validates inputs then creates and reloads", async () => {
    api.list.mockResolvedValue(list("clerk:own")); api.create.mockResolvedValue(req());
    mount(); await screen.findByTestId("obr-viewer");
    fireEvent.click(screen.getByText("Submit review request"));
    expect(api.create).not.toHaveBeenCalled();
    const s = (l: string, v: string) => fireEvent.change(screen.getByLabelText(l), { target: { value: v } });
    s("Source node ID", "pi1"); s("Expected SPKI SHA-256", H); s("Reviewer subject", "clerk:rev");
    s("Local host public label", "host"); s("Custody policy SHA-256", H); s("Expires in seconds", "100");
    fireEvent.click(screen.getByLabelText("Owner attestation"));
    fireEvent.click(screen.getByText("Submit review request"));
    expect(api.create).not.toHaveBeenCalled();
    s("Expires in seconds", "900");
    fireEvent.click(screen.getByText("Submit review request"));
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    expect(api.create.mock.calls[0][0]).toMatchObject({ reviewerSubject: "clerk:rev", expiresInSeconds: 900, ownerAttestation: true });
    expect(api.create.mock.calls[0][1].headers.Authorization).toBe("Bearer tok");
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
    expect((screen.getByLabelText("Source node ID") as HTMLInputElement).value).toBe("");
  });
  it("reviewer approves and rejects with digest; owner withdraws", async () => {
    api.list.mockResolvedValue(list("clerk:rev", [req()])); api.review.mockResolvedValue(req());
    mount("rev"); await screen.findByTestId("obr-request-r1");
    expect(screen.getByTestId("obr-scope-r1").textContent).toBe("SCOPE-STRING");
    expect((screen.getByText("Approve scope") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Independence attestation r1"));
    fireEvent.click(screen.getByText("Approve scope"));
    await waitFor(() => expect(api.review).toHaveBeenCalledWith("r1", { expectedDigest: H, decision: "APPROVE", independenceAttestation: true }, expect.anything()));
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByLabelText("Independence attestation r1"));
    fireEvent.click(screen.getByText("Reject scope"));
    await waitFor(() => expect(api.review.mock.calls[1][1].decision).toBe("REJECT"));
    cleanup(); api.list.mockResolvedValue(list("clerk:own", [req()])); api.withdraw.mockResolvedValue(req());
    mount("own"); await screen.findByText("Withdraw scope");
    expect(screen.queryByText("Approve scope")).toBeNull();
    fireEvent.click(screen.getByText("Withdraw scope"));
    await waitFor(() => expect(api.withdraw).toHaveBeenCalledWith("r1", { expectedDigest: H }, expect.anything()));
  });
  it("409 requires refresh", async () => {
    api.list.mockResolvedValue(list("clerk:rev", [req()])); api.review.mockRejectedValue({ status: 409 });
    mount("rev"); await screen.findByTestId("obr-request-r1");
    fireEvent.click(screen.getByLabelText("Independence attestation r1"));
    fireEvent.click(screen.getByText("Approve scope"));
    expect((await screen.findByTestId("obr-action-error")).textContent).toMatch(/Conflict/);
  });
  it("manual refresh shows other actor decision", async () => {
    api.list.mockResolvedValueOnce(list("clerk:own", [req()])).mockResolvedValueOnce(list("clerk:own", [req({ status: "REJECTED" })]));
    mount(); await screen.findByTestId("obr-request-r1");
    fireEvent.click(screen.getByText("Refresh"));
    await screen.findByText(/^REJECTED/);
  });
  it("binds the approval checkbox to the exact digest, not just the record ID", async () => {
    api.list.mockResolvedValueOnce(list("clerk:rev", [req()]))
      .mockResolvedValueOnce(list("clerk:rev", [req({ scopeDigest: "b".repeat(64), canonicalScope: "NEW-SCOPE" })]));
    mount("rev"); await screen.findByTestId("obr-request-r1");
    fireEvent.click(screen.getByLabelText("Independence attestation r1"));
    expect((screen.getByText("Approve scope") as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByText("Refresh"));
    await screen.findByText("NEW-SCOPE");
    expect((screen.getByLabelText("Independence attestation r1") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByText("Approve scope") as HTMLButtonElement).disabled).toBe(true);
    expect(api.review).not.toHaveBeenCalled();
  });
  it("polls without clearing the form", async () => {
    vi.useFakeTimers();
    try {
      api.list.mockResolvedValue(list("clerk:own"));
      mount(); await act(async () => { await vi.advanceTimersByTimeAsync(0); });
      fireEvent.change(screen.getByLabelText("Source node ID"), { target: { value: "pi1" } });
      await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
      expect(api.list).toHaveBeenCalledTimes(2);
      expect((screen.getByLabelText("Source node ID") as HTMLInputElement).value).toBe("pi1");
    } finally { vi.useRealTimers(); }
  });
  it("suppresses late results after owner change or unmount", async () => {
    let res!: (t: string | null) => void;
    const slow = () => new Promise<string | null>((r) => { res = r; });
    const { rerender, unmount } = render(<ObserverBindingRequestsPanel getToken={slow} enabled ownerSubject="own" />);
    rerender(<ObserverBindingRequestsPanel getToken={getToken} enabled ownerSubject={null} />);
    await act(async () => { res("tok"); });
    expect(api.list).not.toHaveBeenCalled();
    let resolveList!: (v: unknown) => void;
    api.list.mockReturnValueOnce(new Promise((r) => { resolveList = r; }));
    const m = mount("own"); await waitFor(() => expect(api.list).toHaveBeenCalled());
    m.unmount();
    await act(async () => { resolveList(list("clerk:own", [req()])); });
    expect(screen.queryByTestId("obr-request-r1")).toBeNull();
    unmount();
  });
  it("never sends a queued mutation token after an owner switch", async () => {
    const pending = req({ status: "PENDING_OWNER_ATTESTATION", ownerAttestedAt: null });
    let release!: (token: string) => void;
    const token = vi.fn().mockResolvedValueOnce("tok")
      .mockImplementationOnce(() => new Promise(r => { release = r; })).mockResolvedValue("next-token");
    api.list.mockResolvedValueOnce(list("clerk:own", [pending])).mockResolvedValue(list("clerk:next"));
    const { rerender } = mount("own", token);
    await screen.findByTestId("obr-request-r1");
    fireEvent.click(screen.getByLabelText("Exact digest attestation r1"));
    fireEvent.click(screen.getByText("Attest exact digest"));
    await waitFor(() => expect(token).toHaveBeenCalledTimes(2));
    rerender(<ObserverBindingRequestsPanel getToken={token} enabled ownerSubject="next" />);
    await act(async () => { release("old-token"); });
    await waitFor(() => expect(screen.getByTestId("obr-viewer").textContent).toBe("clerk:next"));
    expect(screen.queryByTestId("obr-request-r1")).toBeNull();
    expect(api.attest).not.toHaveBeenCalled();
  });
  it("ignores an already-sent write response after an owner switch", async () => {
    const pending = req({ status: "PENDING_OWNER_ATTESTATION", ownerAttestedAt: null });
    let release!: (value: unknown) => void;
    api.list.mockResolvedValueOnce(list("clerk:own", [pending])).mockResolvedValue(list("clerk:next"));
    api.attest.mockImplementationOnce(() => new Promise(r => { release = r; }));
    const { rerender } = mount("own");
    await screen.findByTestId("obr-request-r1");
    fireEvent.click(screen.getByLabelText("Exact digest attestation r1"));
    fireEvent.click(screen.getByText("Attest exact digest"));
    await waitFor(() => expect(api.attest).toHaveBeenCalledTimes(1));
    const signal = api.attest.mock.calls[0][2].signal as AbortSignal;
    rerender(<ObserverBindingRequestsPanel getToken={getToken} enabled ownerSubject="next" />);
    await act(async () => { release(req()); });
    await waitFor(() => expect(screen.getByTestId("obr-viewer").textContent).toBe("clerk:next"));
    expect(signal.aborted).toBe(true);
    expect(screen.queryByTestId("obr-notice")).toBeNull();
    expect(api.list).toHaveBeenCalledTimes(2);
  });
  it("shows no review controls before owner attests exact digest, then attests", async () => {
    const pend = req({ status: "PENDING_OWNER_ATTESTATION", ownerAttestedAt: null });
    api.list.mockResolvedValue(list("clerk:rev", [pend]));
    mount("rev"); await screen.findByTestId("obr-request-r1");
    expect(screen.queryByText("Approve scope")).toBeNull();
    expect(screen.queryByLabelText("Independence attestation r1")).toBeNull();
    cleanup();
    api.list.mockResolvedValue(list("clerk:own", [pend])); api.attest.mockResolvedValue(req());
    mount("own"); await screen.findByText("Attest exact digest");
    expect(screen.getByText("Withdraw scope")).toBeTruthy();
    expect((screen.getByText("Attest exact digest") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Exact digest attestation r1"));
    fireEvent.click(screen.getByText("Attest exact digest"));
    await waitFor(() => expect(api.attest).toHaveBeenCalledWith("r1", { expectedDigest: H, ownerAttestation: true }, expect.objectContaining({ credentials: "include" })));
  });
  it("sends localPossessionConsent only when checked and offers one possession child", async () => {
    api.list.mockResolvedValue(list("clerk:own", [req({ policyVersion: "gp-observer-local-possession-v1" }), req({ id: "r2", policyVersion: "gp-observer-local-possession-v1" })]));
    api.create.mockResolvedValue(req());
    mount(); await screen.findByTestId("obr-viewer");
    expect((screen.getByLabelText("Local key possession consent") as HTMLInputElement).checked).toBe(false);
    const s = (l: string, v: string) => fireEvent.change(screen.getByLabelText(l), { target: { value: v } });
    const fill = () => { s("Source node ID", "pi1"); s("Expected SPKI SHA-256", H); s("Reviewer subject", "clerk:rev"); s("Local host public label", "host"); s("Custody policy SHA-256", H); };
    fill(); fireEvent.click(screen.getByLabelText("Owner attestation")); fireEvent.click(screen.getByText("Submit review request"));
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    expect("localPossessionConsent" in api.create.mock.calls[0][0]).toBe(false);
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
    fill(); fireEvent.click(screen.getByLabelText("Owner attestation")); fireEvent.click(screen.getByLabelText("Local key possession consent"));
    fireEvent.click(screen.getByText("Submit review request"));
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(2));
    expect(api.create.mock.calls[1][0].localPossessionConsent).toBe(true);
    fireEvent.click(screen.getByTestId("obr-pos-toggle-r1"));
    fireEvent.click(screen.getByTestId("obr-pos-toggle-r2"));
    expect(screen.queryByTestId("pos-panel-r1")).toBeNull();
    expect(screen.getByTestId("pos-panel-r2")).toBeTruthy();
  });
  it("offers no possession stage on human-only rows", async () => {
    api.list.mockResolvedValue(list("clerk:own", [req()]));
    mount(); await screen.findByTestId("obr-request-r1");
    expect(screen.queryByTestId("obr-pos-toggle-r1")).toBeNull();
  });
});
