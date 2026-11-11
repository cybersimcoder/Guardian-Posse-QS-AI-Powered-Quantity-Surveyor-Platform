// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";

const api = vi.hoisted(() => ({ get: vi.fn(), issue: vi.fn(), submit: vi.fn() }));
vi.mock("@workspace/api-client-react", () => ({
  getObserverPossession: api.get, issueObserverPossessionChallenge: api.issue, submitObserverPossessionProof: api.submit,
}));
import { ObserverPossessionPanel } from "./ObserverPossessionPanel";

const H = "a".repeat(64);
const req = (o: Record<string, unknown> = {}) => ({
  id: "r1", ownerSubject: "clerk:own", reviewerSubject: "clerk:rev", sourceNodeId: "pi1", expectedSpkiSha256: H, localHostRef: "host",
  custodyPolicySha256: H, policyVersion: "gp-observer-local-possession-v1", canonicalScope: "S", scopeDigest: H,
  status: "APPROVED_PENDING_QUALIFICATION", createdAt: "c", expiresAt: "e", ownerAttestedAt: "t", reviewedAt: "t", withdrawnAt: null,
  admission: "BLOCKED", underlyingReceiptVerification: "NOT_PERFORMED", qualificationGates: [], ...o,
}) as never;
const chal = (o: Record<string, unknown> = {}) => ({
  schema: "gp-observer-possession-challenge-v1", purpose: "local-key-possession-only", id: "c1", bindingRequestId: "r1", bindingScopeDigest: H,
  sourceNodeId: "pi1", expectedSpkiSha256: H, localHostRef: "host", custodyPolicySha256: H, nonce: "n".repeat(43), issuedAt: "i", expiresAt: "x", ...o,
});
const state = (st = "NO_CHALLENGE", attempts: unknown[] = [], o: Record<string, unknown> = {}) => ({
  requestId: "r1", state: st, attempts, admission: "BLOCKED", physicalHostWitness: "NOT_PERFORMED",
  underlyingReceiptVerification: "NOT_PERFORMED", clockBasis: "DATABASE_WALL_CLOCK_NOT_QUALIFIED", ...o,
});
const att = (o: Record<string, unknown> = {}) => ({ challenge: chal(), challengeSha256: "b".repeat(64), keyPossessionVerifiedAt: null, proofDigest: null, ...o });
const proof = (o: Record<string, unknown> = {}) => JSON.stringify({ challengeId: "c1", expectedChallengeSha256: "b".repeat(64), publicKeySpkiDerBase64: "A".repeat(60), signatureBase64url: "s".repeat(86), ...o });
const gt = () => Promise.resolve("tok");
const mount = (r = req(), viewer = "clerk:own", owner = "own", token = gt) =>
  render(<ObserverPossessionPanel request={r} viewerSubject={viewer} ownerSubject={owner} enabled getToken={token} />);
const setProof = (v: string) => fireEvent.change(screen.getByLabelText("Proof JSON"), { target: { value: v } });

beforeEach(() => { cleanup(); vi.resetAllMocks(); });

describe("ObserverPossessionPanel", () => {
  it("renders nothing for human-only scopes and makes no calls", () => {
    const { container } = mount(req({ policyVersion: "gp-observer-human-review-v1" }));
    expect(container.textContent).toBe("");
    expect(api.get).not.toHaveBeenCalled();
  });
  it("owner issues with exact digest and fresh token, then reloads", async () => {
    api.get.mockResolvedValue(state()); api.issue.mockResolvedValue(state("AWAITING_PROOF", [att()]));
    mount(); await screen.findByTestId("pos-state");
    expect((screen.getByTestId("pos-issue") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Authorize local key use"));
    fireEvent.click(screen.getByTestId("pos-issue"));
    await waitFor(() => expect(api.issue).toHaveBeenCalledWith("r1", { expectedDigest: H, localKeyUseAttestation: true }, expect.objectContaining({ credentials: "include", signal: expect.anything(), headers: { Authorization: "Bearer tok" } })));
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    expect(api.get.mock.calls[0][1].headers.Authorization).toBe("Bearer tok");
  });
  it("disables controls before approval", async () => {
    api.get.mockResolvedValue(state());
    mount(req({ status: "PENDING_REVIEW" })); await screen.findByTestId("pos-state");
    expect(screen.getByTestId("pos-not-approved")).toBeTruthy();
    expect((screen.getByLabelText("Authorize local key use") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByTestId("pos-issue") as HTMLButtonElement).disabled).toBe(true);
  });
  it("reviewer is read-only", async () => {
    api.get.mockResolvedValue(state("AWAITING_PROOF", [att()]));
    mount(req(), "clerk:rev", "rev"); await screen.findByTestId("pos-reviewer-note");
    expect(screen.queryByTestId("pos-issue")).toBeNull();
    expect(screen.queryByLabelText("Proof JSON")).toBeNull();
  });
  it("shows fixed blocked statuses and separates historical verification", async () => {
    api.get.mockResolvedValue(state("EXPIRED", [att({ keyPossessionVerifiedAt: "V1" })]));
    mount(); await screen.findByTestId("pos-state");
    expect(screen.getByTestId("pos-state").textContent).toBe("EXPIRED");
    expect(screen.getByTestId("pos-verified-0").textContent).toBe("V1");
    expect(screen.getByTestId("pos-admission").textContent).toBe("BLOCKED");
    expect(screen.getByTestId("pos-witness").textContent).toBe("NOT_PERFORMED");
    expect(screen.getByTestId("pos-clock").textContent).toBe("DATABASE_WALL_CLOCK_NOT_QUALIFIED");
  });
  it("submits a valid proof and rejects oversized or private-key proofs without sending", async () => {
    api.get.mockResolvedValue(state("AWAITING_PROOF", [att()])); api.submit.mockResolvedValue(state("KEY_POSSESSION_VERIFIED", [att()]));
    mount(); await screen.findByTestId("pos-state");
    setProof("x".repeat(5000)); fireEvent.click(screen.getByTestId("pos-submit"));
    expect((await screen.findByTestId("pos-error")).textContent).toMatch(/4096/);
    setProof(proof({ privateKeyPem: "x" })); fireEvent.click(screen.getByTestId("pos-submit"));
    expect(screen.getByTestId("pos-error").textContent).toMatch(/private key/);
    // Assemble only a synthetic header; no private-key material is retained.
    setProof(["-----BEGIN", "PRIVATE KEY-----"].join(" ")); fireEvent.click(screen.getByTestId("pos-submit"));
    expect(api.submit).not.toHaveBeenCalled();
    setProof(proof()); fireEvent.click(screen.getByTestId("pos-submit"));
    await waitFor(() => expect(api.submit).toHaveBeenCalledTimes(1));
    expect(api.submit.mock.calls[0][1]).toEqual(JSON.parse(proof()));
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
  });
  it("rejects identity, request and pin mismatches", async () => {
    api.get.mockResolvedValueOnce(state("NO_CHALLENGE", [], { requestId: "other" }));
    mount(); await screen.findByTestId("pos-mismatch"); cleanup();
    api.get.mockResolvedValueOnce(state("AWAITING_PROOF", [att({ challenge: chal({ expectedSpkiSha256: "c".repeat(64) }) })]));
    mount(); await screen.findByTestId("pos-mismatch");
    expect(screen.queryByTestId("pos-challenge-json")).toBeNull();
  });
  it("maps errors and preserves proof input on failure", async () => {
    api.get.mockResolvedValue(state("AWAITING_PROOF", [att()]));
    for (const [status, re] of [[429, /Quota/], [409, /Conflict/], [503, /unavailable/]] as const) {
      cleanup(); api.submit.mockRejectedValueOnce({ status });
      mount(); await screen.findByTestId("pos-state");
      setProof(proof()); fireEvent.click(screen.getByTestId("pos-submit"));
      expect((await screen.findByTestId("pos-error")).textContent).toMatch(re);
      expect((screen.getByLabelText("Proof JSON") as HTMLTextAreaElement).value).toBe(proof());
      expect(screen.queryByTestId("pos-notice")).toBeNull();
    }
    cleanup(); api.get.mockRejectedValueOnce({ status: 403 }); mount(); await screen.findByTestId("pos-denied");
    cleanup(); api.get.mockRejectedValueOnce({ status: 404 }); mount(); await screen.findByTestId("pos-missing");
  });
  it("aborts and ignores late responses after request switch", async () => {
    let release!: (v: unknown) => void;
    api.get.mockReturnValueOnce(new Promise((r) => { release = r; })).mockResolvedValue(state());
    const { rerender } = mount();
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    const signal = api.get.mock.calls[0][1].signal as AbortSignal;
    rerender(<ObserverPossessionPanel request={req({ id: "r2" })} viewerSubject="clerk:own" ownerSubject="own" enabled getToken={gt} />);
    await act(async () => { release(state("AWAITING_PROOF", [att()])); });
    expect(signal.aborted).toBe(true);
    expect(screen.queryByTestId("pos-challenge-json")).toBeNull();
  });
  it("never sends a write after account switch while awaiting token", async () => {
    api.get.mockResolvedValue(state("AWAITING_PROOF", [att()]));
    let release!: (t: string) => void;
    const token = vi.fn().mockResolvedValueOnce("tok").mockImplementationOnce(() => new Promise((r) => { release = r; })).mockResolvedValue("t3");
    const { rerender } = mount(req(), "clerk:own", "own", token); await screen.findByTestId("pos-state");
    setProof(proof()); fireEvent.click(screen.getByTestId("pos-submit"));
    await waitFor(() => expect(token).toHaveBeenCalledTimes(2));
    rerender(<ObserverPossessionPanel request={req()} viewerSubject="clerk:next" ownerSubject="next" enabled getToken={token} />);
    await act(async () => { release("old"); });
    expect(api.submit).not.toHaveBeenCalled();
  });
  it("paused notice after finite polling without clearing typed proof", async () => {
    vi.useFakeTimers();
    try {
      api.get.mockResolvedValue(state("AWAITING_PROOF", [att()]));
      mount(); await act(async () => { await vi.advanceTimersByTimeAsync(0); });
      setProof("typed");
      await act(async () => { await vi.advanceTimersByTimeAsync(30_000 * 11); });
      expect(screen.getByTestId("pos-paused")).toBeTruthy();
      expect((screen.getByLabelText("Proof JSON") as HTMLTextAreaElement).value).toBe("typed");
    } finally { vi.useRealTimers(); }
  });
  it("rejects unexpected root verdicts", async () => {
    for (const o of [{ admission: "ADMITTED" }, { physicalHostWitness: "PERFORMED" }, { underlyingReceiptVerification: "VERIFIED" }, { clockBasis: "NTP" }, { state: "ACTIVE" }]) {
      cleanup(); api.get.mockResolvedValueOnce(state("NO_CHALLENGE", [], o));
      mount(); await screen.findByTestId("pos-mismatch");
      expect(screen.queryByTestId("pos-state")).toBeNull();
    }
  });
  it("hides old state and disables actions in the same render as a scope switch", async () => {
    api.get.mockResolvedValueOnce(state("AWAITING_PROOF", [att()])).mockReturnValue(new Promise(() => undefined));
    const { rerender } = mount(); await screen.findByTestId("pos-state");
    setProof("typed");
    rerender(<ObserverPossessionPanel request={req({ scopeDigest: "d".repeat(64) })} viewerSubject="clerk:own" ownerSubject="own" enabled getToken={gt} />);
    expect(screen.queryByTestId("pos-challenge-json")).toBeNull();
    expect(screen.queryByLabelText("Proof JSON")).toBeNull();
    expect(screen.queryByTestId("pos-state")).toBeNull();
    expect(api.submit).not.toHaveBeenCalled();
    expect(api.issue).not.toHaveBeenCalled();
  });
});
